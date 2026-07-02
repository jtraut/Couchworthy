import { parsePrompt } from './parsePrompt';
import { discover, fetchWatchBatch, llmParse, llmBlurbs } from './api';
import { blacklistKeys, interactionKey } from './storage';
import { titleOf, yearOf } from './format';
import type {
  Profile,
  Interactions,
  ParsedQuery,
  RecommendResult,
  TmdbTitle,
  WatchProviders,
} from './types';

// Orchestrates one recommendation request end to end:
//   prompt → filters → TMDB discover → blacklist filter → Top 3 + Bonus 10 → availability.
// Phase 2: when a BYO LLM key is configured, the prompt is parsed by the LLM and
// the Top picks get "why this fits" blurbs. The deterministic parser is the
// fallback whenever there's no key or a call fails. A taste-vector rerank still
// slots in between the blacklist filter and the split (seam marked below).

const TOP_COUNT = 3;
const BONUS_COUNT = 10;

export interface RecommendArgs {
  prompt: string;
  profile: Profile;
  interactions: Interactions;
}

export async function recommend({ prompt, profile, interactions }: RecommendArgs): Promise<RecommendResult> {
  const llm = profile.llm;
  const useLLM = Boolean(llm.apiKey);

  // Prompt → filters: LLM when a key is configured, else the deterministic parser.
  let query: ParsedQuery;
  if (useLLM) {
    try {
      query = await llmParse({ provider: llm.provider, apiKey: llm.apiKey, model: llm.model, prompt });
    } catch {
      query = parsePrompt(prompt); // graceful fallback — the app still works
    }
  } else {
    query = parsePrompt(prompt);
  }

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
      }).catch(() => ({ results: [] as TmdbTitle[] })),
    ),
  );

  const seen = new Set<number>();
  const candidates: TmdbTitle[] = [];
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

  // Fetch availability badges + "why this fits" blurbs in parallel — availability
  // for everything rendered, blurbs only for the Top picks (and only with a key).
  const ids = [...top, ...bonus].map((t) => t.id);

  const [availability, blurbs] = await Promise.all([
    ids.length
      ? fetchWatchBatch(type, ids, profile.region).catch(() => ({}) as Record<number, WatchProviders>)
      : ({} as Record<number, WatchProviders>),
    useLLM && top.length
      ? llmBlurbs({
          provider: llm.provider,
          apiKey: llm.apiKey,
          model: llm.model,
          prompt,
          titles: top.map((t) => ({
            id: t.id,
            title: titleOf(t),
            year: yearOf(t),
            overview: t.overview,
          })),
        }).catch(() => ({}) as Record<string, string>)
      : ({} as Record<string, string>),
  ]);

  return { query, top, bonus, availability, blurbs, mediaType: type };
}
