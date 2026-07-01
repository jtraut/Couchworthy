// Thin client for the Node proxy. All TMDB access goes through /api so the key
// stays server-side.

async function getJSON(path) {
  const res = await fetch(path);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json();
}

async function postJSON(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const b = await res.json().catch(() => ({}));
    throw new Error(b.error || `Request failed (${res.status})`);
  }
  return res.json();
}

export function fetchHealth() {
  return getJSON('/api/health');
}

export function fetchProviders(region, type = 'movie') {
  return getJSON(`/api/providers?region=${encodeURIComponent(region)}&type=${type}`);
}

export function fetchRegions() {
  return getJSON('/api/regions');
}

/**
 * @param {object} opts
 * @param {'movie'|'tv'} opts.type
 * @param {string} opts.region
 * @param {number[]} opts.providers  TMDB provider ids
 * @param {number[]} [opts.genres]
 * @param {number[]} [opts.excludeGenres]
 * @param {number|null} [opts.maxRuntime]
 * @param {{gte?:string,lte?:string}|null} [opts.era]
 * @param {boolean} [opts.showRentBuy]
 * @param {number} [opts.page]
 */
export function discover(opts) {
  const p = new URLSearchParams();
  p.set('type', opts.type);
  p.set('watch_region', opts.region);
  if (opts.providers?.length) p.set('with_watch_providers', opts.providers.join('|'));
  p.set('with_watch_monetization_types', opts.showRentBuy ? 'flatrate|rent|buy' : 'flatrate');
  if (opts.genres?.length) p.set('with_genres', opts.genres.join(','));
  if (opts.excludeGenres?.length) p.set('without_genres', opts.excludeGenres.join(','));
  if (opts.maxRuntime) p.set('with_runtime.lte', String(opts.maxRuntime));
  if (opts.era?.gte) p.set(opts.type === 'tv' ? 'first_air_date.gte' : 'primary_release_date.gte', opts.era.gte);
  if (opts.era?.lte) p.set(opts.type === 'tv' ? 'first_air_date.lte' : 'primary_release_date.lte', opts.era.lte);
  if (opts.page) p.set('page', String(opts.page));
  return getJSON(`/api/discover?${p.toString()}`);
}

export function fetchWatchBatch(type, ids, region) {
  return postJSON('/api/watch-batch', { type, ids, region });
}

// Normalized detail — used to snapshot runtime + genres when marking watched.
export function fetchDetails(type, id) {
  return getJSON(`/api/details/${type}/${id}`);
}

// ---- LLM (BYO key, relayed through the proxy) -----------------------------

export function llmParse({ provider, apiKey, model, prompt }) {
  return postJSON('/api/llm/parse', { provider, apiKey, model, prompt });
}

export function llmBlurbs({ provider, apiKey, model, prompt, titles }) {
  return postJSON('/api/llm/blurbs', { provider, apiKey, model, prompt, titles });
}
