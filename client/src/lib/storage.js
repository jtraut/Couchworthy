// Profile + interaction persistence for the MVP. Everything lives in localStorage;
// this module is the single choke point so migrating to a backend later means
// swapping only this file. Shapes mirror the data model in Couchworthy-spec.md §5.

const PROFILE_KEY = 'couchworthy:profile';
const INTERACTIONS_KEY = 'couchworthy:interactions';

const DEFAULT_PROFILE = {
  region: 'US',
  subscriptions: [], // TMDB provider IDs
  settings: {
    includeWatched: false,
    contentTypes: ['movie'],
    showRentBuy: false,
  },
  tasteVector: {
    genres: {},
    keywords: {},
    people: {},
    runtimePref: null,
  },
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable (private mode) — fail quietly for the MVP.
  }
}

// ---- Profile --------------------------------------------------------------

export function loadProfile() {
  const stored = read(PROFILE_KEY, null);
  if (!stored) return structuredClone(DEFAULT_PROFILE);
  // Merge so new default fields appear for existing users.
  return {
    ...structuredClone(DEFAULT_PROFILE),
    ...stored,
    settings: { ...DEFAULT_PROFILE.settings, ...(stored.settings || {}) },
    tasteVector: { ...DEFAULT_PROFILE.tasteVector, ...(stored.tasteVector || {}) },
  };
}

export function saveProfile(profile) {
  write(PROFILE_KEY, profile);
  return profile;
}

// ---- Interactions ---------------------------------------------------------
// Keyed by `${mediaType}:${titleId}` so a movie and a TV show with the same id
// don't collide.

const interactionKey = (mediaType, titleId) => `${mediaType}:${titleId}`;

export function loadInteractions() {
  return read(INTERACTIONS_KEY, {});
}

// Merges into any existing record so a follow-up call (e.g. saving runtime once
// the detail fetch resolves) doesn't wipe fields set by the first call. Only
// keys explicitly passed are overwritten; everything else is preserved.
// genreIds/runtime/title are snapshotted here so the future insights dashboard
// has the data without re-fetching every watched title (Couchworthy-spec.md §7).
export function saveInteraction({ titleId, mediaType, status, rating, source, genreIds, runtime, title }) {
  const all = loadInteractions();
  const key = interactionKey(mediaType, titleId);
  const prev = all[key] || {};

  const next = {
    ...prev,
    titleId,
    mediaType,
    status: status ?? prev.status,
    source: source ?? prev.source ?? 'recommended',
    updatedAt: new Date().toISOString(),
  };

  if (rating !== undefined) {
    next.rating = rating;
    next.ratedAt = rating != null ? new Date().toISOString() : (prev.ratedAt ?? null);
  } else {
    next.rating = prev.rating ?? null;
    next.ratedAt = prev.ratedAt ?? null;
  }

  if (genreIds !== undefined) next.genreIds = genreIds;
  if (runtime !== undefined) next.runtime = runtime;
  if (title !== undefined) next.title = title;

  all[key] = next;
  write(INTERACTIONS_KEY, all);
  return all;
}

export function removeInteraction(mediaType, titleId) {
  const all = loadInteractions();
  delete all[interactionKey(mediaType, titleId)];
  write(INTERACTIONS_KEY, all);
  return all;
}

// A Set of "mediaType:id" keys that should be hidden from results.
export function blacklistKeys(interactions, includeWatched) {
  const keys = new Set();
  if (includeWatched) return keys;
  for (const [key, rec] of Object.entries(interactions)) {
    if (rec.status === 'watched' || rec.status === 'not_interested') keys.add(key);
  }
  return keys;
}

export { interactionKey };
