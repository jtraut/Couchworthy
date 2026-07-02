# Couchworthy — Project Context

> Handoff notes for Claude Code. Read `Couchworthy-spec.md` in this repo for the
> full spec, architecture, data model, and phased roadmap. This file is the quick
> orientation + current status.

## What it is

A browser-based, cross-platform "what should we watch tonight?" recommender. The
user prompts it in plain language ("something funny but not dumb, under 2 hrs"),
gets a **Top 3 + a bonus ~10** picks, sees **where each title streams**, can mark
titles **seen / not-interested** (which blacklists them from future results), and
**rates** what they watch so the profile sharpens over time.

Core anti-scroll goal: replace endless streaming-menu scrolling with a fast, small,
decisive set of picks the user can actually watch on the services they pay for.

Intended use: browse on laptop/phone, then open the right app on the smart TV and
navigate there manually. **No deep links needed** — just clear "available on X" labels.

## Decisions already made

- **Name:** Couchworthy (checked against GitHub/app stores/products — no direct
  collisions). Repo: `github.com/jtraut/Couchworthy`.
- **Frontend:** React (Vite) + Tailwind, **TypeScript** (strict).
- **Backend:** Node (Express) in **TypeScript** (strict; `tsx` for dev, `tsc` build)
  — thin proxy for TMDB + home for optional account sync later. A pure-frontend MVP
  is possible but the proxy keeps the TMDB key out of client code.
- **Data source:** TMDB API (free; metadata, posters, and JustWatch-powered
  streaming availability via watch-providers).
- **AI:** Bring-your-own API key (OpenAI/Anthropic), stored client-side. No host
  costs, no server secrets. Keep heavy recommendation logic deterministic so the app
  works even without a key; LLM is a layer for parsing the natural-language prompt +
  writing the "why this fits" blurbs.
- **Storage (MVP):** browser localStorage / IndexedDB. Migrate to SQLite/Postgres
  only when adding accounts + cross-device sync.

## Key technical notes

- TMDB `discover/movie` (and `discover/tv`) supports `with_watch_providers`,
  `watch_region` (ISO-3166-1, e.g. `US`), and `with_watch_monetization_types`
  (`flatrate` = subscription; `rent`,`buy` for a separated secondary tier).
- **Constraint:** `watch_region` only works alongside `with_watch_providers` or
  `with_watch_monetization_types`, never on its own.
- **Region matters** — availability differs by country. Default from browser locale,
  make it user-overridable.
- Build the "which services do you have?" picker from `/watch/providers/movie`.
- TMDB links out to JustWatch, not into the apps — that's fine for this project.
- **Attribution:** TMDB API terms require crediting TMDB and JustWatch.

## Recommendation pipeline (per request)

1. Prompt → structured query (LLM: genres, exclude_genres, max_runtime, tone, era…).
2. Candidate fetch via TMDB `discover` + provider/region/monetization filters.
3. Filter out blacklisted titles (watched / not-interested) unless user opts in.
4. Rerank candidates against the user's taste vector (from past ratings).
5. Present Top 3 (+ one-line "why") and Bonus ~10.
6. Capture seen/rate feedback → update taste vector.

## Current status

- [x] Concept, name, and full spec finalized (`Couchworthy-spec.md`).
- [x] Repo created and cloned.
- [x] **Phase 1 scaffold built** — see `README.md` for run instructions. Needs a
      TMDB key in `server/.env` and `npm install` (Node 18+) to run.

### Layout

Whole codebase is **TypeScript (strict)**. Scripts: `npm run dev` (both), and per
workspace `typecheck` (`tsc --noEmit`) and `build`. Server dev uses `tsx watch`;
server build is `tsc` → `dist/`. Client relative imports are extensionless; server
imports keep `.js` extensions (NodeNext). Domain types live in each workspace's
`types.ts`.

- `server/` — Express TMDB proxy. `src/tmdb.ts` (credentialed fetch wrapper, v3 key
  or v4 token), `src/llm.ts` (Anthropic/OpenAI relay for prompt parse + blurbs),
  `src/types.ts`, `src/index.ts` (routes: `/api/health`, `/api/genres`,
  `/api/providers`, `/api/regions`, `/api/discover`, `/api/details/:type/:id`,
  `/api/watch/:type/:id`, `/api/watch-batch`, `/api/llm/parse`, `/api/llm/blurbs`).
- `client/` — Vite + React + Tailwind. Key files:
  - `src/lib/types.ts` — shared domain types (Profile, Interaction, TMDB shapes…).
  - `src/lib/storage.ts` — localStorage profile + interactions + blacklist + saved
    list (single migration choke point for future SQL backend).
  - `src/lib/parsePrompt.ts` — deterministic keyword parser (no-key fallback).
  - `src/lib/api.ts` — client for the proxy (incl. LLM relay calls).
  - `src/lib/recommend.ts` — the pipeline: prompt → (LLM or deterministic) parse →
    discover → blacklist filter → Top 3 + Bonus 10 → availability + blurbs. The
    taste-vector rerank seam is marked.
  - `src/components/` — `PromptBar`, `Results`, `ResultCard`, `AvailabilityBadges`,
    `SettingsDrawer` (region + provider picker + AI/BYO-key + toggles), `SavedDrawer`.

### Status: Phase 1 done, Phase 2 in progress

- **Phase 1** (scaffold, provider picker, filtered discover, availability badges,
  Top 3 + Bonus 10, seen/not-interested blacklist) — done.
- **Also shipped:** Save-for-later (watchlist) + Saved drawer; snapshot of
  `genre_ids`/`runtime`/poster on interactions (for the future insights dashboard).
- **Phase 2 so far:** BYO-key LLM prompt parser + "why this fits" blurbs
  (Anthropic/OpenAI, relayed through the proxy; deterministic parser is the
  fallback). **Next in Phase 2:** 👍/👎 thumb ratings + taste-vector rerank (seam in
  `recommend.ts`).

Phases 2–4 (LLM prompting, ratings/learning, polish, accounts/sync) are detailed in
the spec.

## Open decisions to revisit

- Movies only at launch, or movies + TV?
- Ratings: 1–5 stars vs. thumbs up/down (thumbs are simpler, arguably better signal).
- Blacklist: permanent, or "snooze for N months"?
- Group/overlap mode ("two profiles, find the common pick") — strong v2 hook for the
  actual two-person "movie night" use case.
