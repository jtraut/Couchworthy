// Small wrapper around the TMDB REST API. Reads credentials from the environment
// so the key never reaches client code. Supports either a v3 api_key (query param)
// or a v4 access token (Bearer header); the access token wins if both are present.

const BASE_URL = 'https://api.themoviedb.org/3';

function credentials() {
  const accessToken = process.env.TMDB_ACCESS_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();
  return { accessToken, apiKey };
}

export function hasCredentials() {
  const { accessToken, apiKey } = credentials();
  return Boolean(accessToken || apiKey);
}

/**
 * Call a TMDB endpoint.
 * @param {string} path  e.g. "/discover/movie" (leading slash optional)
 * @param {Record<string, string|number|undefined>} params  query params (undefined values are dropped)
 * @returns {Promise<any>} parsed JSON
 */
export async function tmdb(path, params = {}) {
  const { accessToken, apiKey } = credentials();
  if (!accessToken && !apiKey) {
    const err = new Error('TMDB credentials not configured. Set TMDB_API_KEY or TMDB_ACCESS_TOKEN.');
    err.status = 500;
    throw err;
  }

  const url = new URL(`${BASE_URL}/${path.replace(/^\//, '')}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }

  const headers = { accept: 'application/json' };
  if (accessToken) {
    headers.authorization = `Bearer ${accessToken}`;
  } else {
    url.searchParams.set('api_key', apiKey);
  }

  const res = await fetch(url, { headers });
  const body = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = new Error(body?.status_message || `TMDB request failed (${res.status})`);
    err.status = res.status;
    err.tmdb = body;
    throw err;
  }
  return body;
}
