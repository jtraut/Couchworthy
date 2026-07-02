// Thin client for the Node proxy. All TMDB access goes through /api so the key
// stays server-side.

import type {
  MediaType,
  Era,
  Provider,
  ParsedQuery,
  ProviderInfo,
  TmdbTitle,
  TitleDetails,
  WatchProviders,
} from './types';

async function getJSON<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) {
    const body: any = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

async function postJSON<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const b: any = await res.json().catch(() => ({}));
    throw new Error(b.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export function fetchHealth(): Promise<{ ok: boolean; tmdbConfigured: boolean }> {
  return getJSON('/api/health');
}

export function fetchProviders(region: string, type: MediaType = 'movie'): Promise<{ results: ProviderInfo[] }> {
  return getJSON(`/api/providers?region=${encodeURIComponent(region)}&type=${type}`);
}

export function fetchRegions(): Promise<unknown> {
  return getJSON('/api/regions');
}

export interface DiscoverOpts {
  type: MediaType;
  region: string;
  providers?: number[];
  genres?: number[];
  excludeGenres?: number[];
  maxRuntime?: number | null;
  era?: Era | null;
  showRentBuy?: boolean;
  page?: number;
}

export interface DiscoverResponse {
  results: TmdbTitle[];
  total_results?: number;
  media_type?: MediaType;
}

export function discover(opts: DiscoverOpts): Promise<DiscoverResponse> {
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

export function fetchWatchBatch(
  type: MediaType,
  ids: number[],
  region: string,
): Promise<Record<number, WatchProviders>> {
  return postJSON('/api/watch-batch', { type, ids, region });
}

// Normalized detail — used to snapshot runtime + genres when marking watched.
export function fetchDetails(type: MediaType, id: number): Promise<TitleDetails> {
  return getJSON(`/api/details/${type}/${id}`);
}

// ---- LLM (BYO key, relayed through the proxy) -----------------------------

interface LLMBase {
  provider?: Provider;
  apiKey?: string;
  model?: string;
}

export interface BlurbTitle {
  id: number;
  title: string;
  year?: string;
  overview?: string;
}

export function llmParse(args: LLMBase & { prompt: string }): Promise<ParsedQuery> {
  return postJSON('/api/llm/parse', args);
}

export function llmBlurbs(args: LLMBase & { prompt: string; titles: BlurbTitle[] }): Promise<Record<string, string>> {
  return postJSON('/api/llm/blurbs', args);
}
