// Small wrapper around the TMDB REST API. Reads credentials from the environment
// so the key never reaches client code. Supports either a v3 api_key (query param)
// or a v4 access token (Bearer header); the access token wins if both are present.

import type { AppError } from './types.js';

const BASE_URL = 'https://api.themoviedb.org/3';

interface Credentials {
  accessToken?: string;
  apiKey?: string;
}

function credentials(): Credentials {
  return {
    accessToken: process.env.TMDB_ACCESS_TOKEN?.trim(),
    apiKey: process.env.TMDB_API_KEY?.trim(),
  };
}

export function hasCredentials(): boolean {
  const { accessToken, apiKey } = credentials();
  return Boolean(accessToken || apiKey);
}

export type TmdbParams = Record<string, string | number | undefined>;

/**
 * Call a TMDB endpoint.
 * @param path   e.g. "/discover/movie" (leading slash optional)
 * @param params query params (undefined/empty values are dropped)
 */
export async function tmdb(path: string, params: TmdbParams = {}): Promise<any> {
  const { accessToken, apiKey } = credentials();
  if (!accessToken && !apiKey) {
    const err = new Error(
      'TMDB credentials not configured. Set TMDB_API_KEY or TMDB_ACCESS_TOKEN.',
    ) as AppError;
    err.status = 500;
    throw err;
  }

  const url = new URL(`${BASE_URL}/${path.replace(/^\//, '')}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }

  const headers: Record<string, string> = { accept: 'application/json' };
  if (accessToken) {
    headers.authorization = `Bearer ${accessToken}`;
  } else if (apiKey) {
    url.searchParams.set('api_key', apiKey);
  }

  const res = await fetch(url, { headers });
  const body: any = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = new Error(
      body?.status_message || `TMDB request failed (${res.status})`,
    ) as AppError;
    err.status = res.status;
    err.tmdb = body;
    throw err;
  }
  return body;
}
