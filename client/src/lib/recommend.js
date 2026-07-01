import { parsePrompt } from './parsePrompt.js';
import { discover, fetchWatchBatch } from './api.js';
import { blacklistKeys, interactionKey } from './storage.js';

// Orchestrates one recommendation request end to end:
//   prompt → filters → TMDB discover → blacklist filter → Top 3 + Bonus 10 → availability.
// Phase 2 will slot an LLM in front of parsePrompt and a taste-vector rerank
// between the blacklist filter and the split; the seams are intentional.

const TOP_COUNT = 3;
const BONUS_COUNT = 10;

/**
 * @param {object} args
 * @param {string} args.prompt
 * @param {object} args.profile
 * @param {Record<string, any>} args.interactions
 * @returns {Promise<{ query:object, top:any[], bonus:any[], availability:Record<number,any> }>}
 */
export async function recommend({ prompt, profile, interactions }) {
  const query = parsePrompt(prompt);
  const type = profile.settings.contentTypes.includes('movie') ? 'movie' : 'tv';

  // Pull two pages so there's enough to survive the blacklist filter and still
  // fill Top 3 + Bonus 10.
  const pages = await Promise.all(
    [1, 2].map((page) =>
      discover({
        type,
        region: profile.region,
        providers: profile.subscriptions,
        genres: query.genres,
        excludeGenres: query.excludeGenres,
        maxRuntime: query.maxRuntime,
        era: query.era,
        showRentBuy: profile.settings.showRentBuy,
        page,
      }).catch(() => ({ results: [] })),
    ),
  );

  const seen = new Set();
  const candidates = [];
  for (const page of pages) {
    for (const r of page.results || []) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      candidates.push({ ...r, media_type: type });
    }
  }

  // Drop blacklisted (watched / not-interested) titles.
  const blocked = blacklistKeys(interactions, profile.settings.includeWatched);
  const visible = candidates.filter((c) => !blocked.has(interactionKey(type, c.id)));

  const top = visible.slice(0, TOP_COUNT);
  const bonus = visible.slice(TOP_COUNT, TOP_COUNT + BONUS_COUNT);

  // Fetch availability badges only for what we'll actually render.
  const ids = [...top, ...bonus].map((t) => t.id);
  let availability = {};
  if (ids.length) {
    availability = await fetchWatchBatch(type, ids, profile.region).catch(() => ({}));
  }

  return { query, top, bonus, availability, mediaType: type };
}
