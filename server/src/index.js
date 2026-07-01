import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { tmdb, hasCredentials } from './tmdb.js';
import { parsePromptLLM, writeBlurbsLLM } from './llm.js';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Wrap async route handlers so thrown errors hit the error middleware.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ---- Health ---------------------------------------------------------------

app.get('/api/health', (req, res) => {
  res.json({ ok: true, tmdbConfigured: hasCredentials() });
});

// ---- Genres ---------------------------------------------------------------
// GET /api/genres?type=movie
app.get(
  '/api/genres',
  wrap(async (req, res) => {
    const type = req.query.type === 'tv' ? 'tv' : 'movie';
    const data = await tmdb(`/genre/${type}/list`, { language: req.query.language || 'en-US' });
    res.json(data);
  }),
);

// ---- Providers (for the subscription picker) ------------------------------
// GET /api/providers?type=movie&region=US
app.get(
  '/api/providers',
  wrap(async (req, res) => {
    const type = req.query.type === 'tv' ? 'tv' : 'movie';
    const data = await tmdb(`/watch/providers/${type}`, {
      watch_region: req.query.region || 'US',
      language: req.query.language || 'en-US',
    });
    res.json(data);
  }),
);

// ---- Regions (for the region selector) ------------------------------------
// GET /api/regions
app.get(
  '/api/regions',
  wrap(async (req, res) => {
    const data = await tmdb('/watch/providers/regions', {
      language: req.query.language || 'en-US',
    });
    res.json(data);
  }),
);

// ---- Discover -------------------------------------------------------------
// GET /api/discover — the candidate-generation workhorse.
// Whitelisted query params are forwarded to TMDB /discover/{type}.
const DISCOVER_PASSTHROUGH = [
  'with_genres',
  'without_genres',
  'with_runtime.lte',
  'with_runtime.gte',
  'primary_release_date.gte',
  'primary_release_date.lte',
  'first_air_date.gte',
  'first_air_date.lte',
  'vote_average.gte',
  'vote_count.gte',
  'with_watch_providers',
  'with_watch_monetization_types',
  'sort_by',
  'page',
  'with_original_language',
];

app.get(
  '/api/discover',
  wrap(async (req, res) => {
    const type = req.query.type === 'tv' ? 'tv' : 'movie';
    const region = req.query.watch_region || req.query.region || 'US';

    const params = {
      watch_region: region,
      // TMDB requires watch_region to be paired with providers or monetization types.
      with_watch_monetization_types: req.query.with_watch_monetization_types || 'flatrate',
      language: req.query.language || 'en-US',
      include_adult: 'false',
      sort_by: req.query.sort_by || 'popularity.desc',
      'vote_count.gte': req.query['vote_count.gte'] || 50,
    };

    for (const key of DISCOVER_PASSTHROUGH) {
      if (req.query[key] !== undefined) params[key] = req.query[key];
    }

    const data = await tmdb(`/discover/${type}`, params);
    res.json({ ...data, media_type: type });
  }),
);

// ---- Title details --------------------------------------------------------
// GET /api/details/:type/:id — normalized detail, mainly for the runtime +
// authoritative genres we snapshot onto a title when it's marked watched
// (feeds the future profile-insights dashboard; see Couchworthy-spec.md §7).
app.get(
  '/api/details/:type/:id',
  wrap(async (req, res) => {
    const type = req.params.type === 'tv' ? 'tv' : 'movie';
    const data = await tmdb(`/${type}/${req.params.id}`, { language: req.query.language || 'en-US' });
    const runtime =
      type === 'movie'
        ? (data.runtime ?? null)
        : (Array.isArray(data.episode_run_time) && data.episode_run_time.length
            ? data.episode_run_time[0]
            : null);
    res.json({
      id: data.id,
      runtime,
      genreIds: (data.genres || []).map((g) => g.id),
      title: data.title || data.name || null,
      year: (data.release_date || data.first_air_date || '').slice(0, 4) || null,
    });
  }),
);

// ---- Watch providers for specific titles ----------------------------------
// GET /api/watch/:type/:id?region=US  → flatrate/rent/buy providers for one title
app.get(
  '/api/watch/:type/:id',
  wrap(async (req, res) => {
    const type = req.params.type === 'tv' ? 'tv' : 'movie';
    const region = req.query.region || 'US';
    const data = await tmdb(`/${type}/${req.params.id}/watch/providers`);
    res.json(data?.results?.[region] || {});
  }),
);

// POST /api/watch-batch  { type, ids: [..], region }
// Returns { [id]: { flatrate, rent, buy } } for the requested region — one call
// per card would be a lot of round-trips, so the client batches them here.
app.post(
  '/api/watch-batch',
  wrap(async (req, res) => {
    const type = req.body.type === 'tv' ? 'tv' : 'movie';
    const region = req.body.region || 'US';
    const ids = Array.isArray(req.body.ids) ? req.body.ids.slice(0, 30) : [];

    const entries = await Promise.all(
      ids.map(async (id) => {
        try {
          const data = await tmdb(`/${type}/${id}/watch/providers`);
          return [id, data?.results?.[region] || {}];
        } catch {
          return [id, {}];
        }
      }),
    );

    res.json(Object.fromEntries(entries));
  }),
);

// ---- LLM relay (BYO key) --------------------------------------------------
// The API key rides in the request body from the client and is used only to make
// this one provider call — nothing is stored server-side (Couchworthy-spec.md §2).

// POST /api/llm/parse  { provider, apiKey, model, prompt } → structured filters
app.post(
  '/api/llm/parse',
  wrap(async (req, res) => {
    const { provider, apiKey, model, prompt } = req.body || {};
    const query = await parsePromptLLM({ provider, apiKey, model, prompt: prompt || '' });
    res.json(query);
  }),
);

// POST /api/llm/blurbs  { provider, apiKey, model, prompt, titles } → { [id]: reason }
app.post(
  '/api/llm/blurbs',
  wrap(async (req, res) => {
    const { provider, apiKey, model, prompt, titles } = req.body || {};
    const blurbs = await writeBlurbsLLM({ provider, apiKey, model, prompt: prompt || '', titles: titles || [] });
    res.json(blurbs);
  }),
);

// ---- Error handling -------------------------------------------------------

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error('[couchworthy]', err);
  res.status(status).json({ error: err.message || 'Server error' });
});

app.listen(PORT, () => {
  console.log(`Couchworthy proxy listening on http://localhost:${PORT}`);
  if (!hasCredentials()) {
    console.warn('⚠  No TMDB credentials found. Copy server/.env.example to server/.env and add a key.');
  }
});
