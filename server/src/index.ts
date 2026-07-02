import 'dotenv/config';
import express, { type Request, type Response, type NextFunction, type RequestHandler } from 'express';
import cors from 'cors';
import { tmdb, hasCredentials, type TmdbParams } from './tmdb.js';
import { parsePromptLLM, writeBlurbsLLM } from './llm.js';
import type { AppError, Provider, BlurbTitle } from './types.js';

const app = express();
const PORT = Number(process.env.PORT) || 3001;

app.use(cors());
app.use(express.json());

// Wrap async route handlers so thrown errors hit the error middleware.
const wrap =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

// Query values arrive as string | string[] | ParsedQs | undefined — coerce to a
// plain string (or undefined) for the TMDB param builder.
const q = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

const mediaType = (value: unknown): 'movie' | 'tv' => (value === 'tv' ? 'tv' : 'movie');

// ---- Health ---------------------------------------------------------------

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, tmdbConfigured: hasCredentials() });
});

// ---- Genres ---------------------------------------------------------------
// GET /api/genres?type=movie
app.get(
  '/api/genres',
  wrap(async (req, res) => {
    const type = mediaType(req.query.type);
    const data = await tmdb(`/genre/${type}/list`, { language: q(req.query.language) ?? 'en-US' });
    res.json(data);
  }),
);

// ---- Providers (for the subscription picker) ------------------------------
// GET /api/providers?type=movie&region=US
app.get(
  '/api/providers',
  wrap(async (req, res) => {
    const type = mediaType(req.query.type);
    const data = await tmdb(`/watch/providers/${type}`, {
      watch_region: q(req.query.region) ?? 'US',
      language: q(req.query.language) ?? 'en-US',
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
      language: q(req.query.language) ?? 'en-US',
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
] as const;

app.get(
  '/api/discover',
  wrap(async (req, res) => {
    const type = mediaType(req.query.type);
    const region = q(req.query.watch_region) ?? q(req.query.region) ?? 'US';

    const params: TmdbParams = {
      watch_region: region,
      // TMDB requires watch_region to be paired with providers or monetization types.
      with_watch_monetization_types: q(req.query.with_watch_monetization_types) ?? 'flatrate',
      language: q(req.query.language) ?? 'en-US',
      include_adult: 'false',
      sort_by: q(req.query.sort_by) ?? 'popularity.desc',
      'vote_count.gte': q(req.query['vote_count.gte']) ?? 50,
    };

    for (const key of DISCOVER_PASSTHROUGH) {
      const value = q(req.query[key]);
      if (value !== undefined) params[key] = value;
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
    const type = mediaType(req.params.type);
    const data = await tmdb(`/${type}/${req.params.id}`, { language: q(req.query.language) ?? 'en-US' });
    const runtime =
      type === 'movie'
        ? (data.runtime ?? null)
        : Array.isArray(data.episode_run_time) && data.episode_run_time.length
          ? data.episode_run_time[0]
          : null;
    res.json({
      id: data.id,
      runtime,
      genreIds: (data.genres || []).map((g: { id: number }) => g.id),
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
    const type = mediaType(req.params.type);
    const region = q(req.query.region) ?? 'US';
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
    const type = mediaType(req.body?.type);
    const region: string = typeof req.body?.region === 'string' ? req.body.region : 'US';
    const ids: unknown[] = Array.isArray(req.body?.ids) ? req.body.ids.slice(0, 30) : [];

    const entries = await Promise.all(
      ids.map(async (id): Promise<[unknown, unknown]> => {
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

interface LLMBody {
  provider?: Provider;
  apiKey?: string;
  model?: string;
  prompt?: string;
  titles?: BlurbTitle[];
}

// POST /api/llm/parse  { provider, apiKey, model, prompt } → structured filters
app.post(
  '/api/llm/parse',
  wrap(async (req, res) => {
    const { provider, apiKey, model, prompt } = (req.body || {}) as LLMBody;
    const query = await parsePromptLLM({ provider, apiKey, model, prompt: prompt || '' });
    res.json(query);
  }),
);

// POST /api/llm/blurbs  { provider, apiKey, model, prompt, titles } → { [id]: reason }
app.post(
  '/api/llm/blurbs',
  wrap(async (req, res) => {
    const { provider, apiKey, model, prompt, titles } = (req.body || {}) as LLMBody;
    const blurbs = await writeBlurbsLLM({ provider, apiKey, model, prompt: prompt || '', titles: titles || [] });
    res.json(blurbs);
  }),
);

// ---- Error handling -------------------------------------------------------

app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err: AppError, _req: Request, res: Response, _next: NextFunction) => {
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
