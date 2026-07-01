# Couchworthy — Project Spec & Roadmap

> A browser-based, cross-platform "what should we watch tonight?" recommender.
> Prompt it in plain language, get a tight set of picks you can actually stream,
> mark what you've seen, rate what you watch, and let it learn your taste over time.

*Name checked against existing GitHub repos, app stores, and products — no direct
collisions found. Before creating the repo, do the two definitive checks yourself:
visit `github.com/couchworthy` directly, and check `couchworthy.com` / `.app` on a
domain registrar.*

---

## 1. The problem & the angle

Streaming "discovery" is broken: endless scrolling, single-platform silos, and
recommendations for things you've already seen or can't even watch. Plenty of
mood-based pickers and rating apps exist, but few combine all of the following in
one open, self-hostable, browser-first tool:

1. **Natural-language prompting** — "something funny but not dumb, under 2 hours."
2. **A small, decisive result set** — top 3 + a bonus 10, deliberately anti-scroll.
3. **A seen-it checklist that auto-blacklists** titles so they stop reappearing.
4. **Cross-platform availability** — every pick shows *where* to watch it.
5. **Subscription filtering** — only recommend from services you actually pay for.
6. **Rating-driven learning** — a profile that sharpens with every watch.

The intended flow is casual: browse on a laptop or phone, pick something, then
open the right app on your smart TV and navigate there yourself. **No deep links
required** — just clear "available on X" labels.

### What's already out there (and the gap)

- **Mood pickers** (Screenpick, Moveme.tv, Taranify, PickAMovieForMe) — good at
  prompt-to-pick, weak on tracking, learning, and subscription filtering.
- **Rating/tracking apps** (Findy, Cue/Reelgood, WatchNow) — learn your taste but
  are closed, commercial, and signup-gated.

No single free, open-source project cleanly does *prompt + blacklist + cross-platform
availability + subscription filter + learning*. That combination is the wedge.

---

## 2. Recommended stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | **React** (Vite) + Tailwind | Fast, huge ecosystem, easy free hosting |
| Backend | **Node** (Express or Fastify) | Thin API proxy + profile store; same language end-to-end |
| Data source | **TMDB API** | Free; metadata, posters, and JustWatch-powered availability |
| AI | **Bring-your-own key** (OpenAI/Anthropic), stored client-side | No host costs, no secrets, open-source friendly |
| Storage (MVP) | Browser `localStorage` / IndexedDB | Zero infra; profile lives on device |
| Storage (later) | SQLite or Postgres via the Node backend | Cross-device sync when you want accounts |
| Hosting | Vercel / Netlify (frontend) + Render/Fly/Railway (backend) | Free tiers cover a personal project |

**Why a backend at all if it's BYO-key?** Two reasons: (1) TMDB calls are cleaner
proxied so you're not exposing your TMDB key in client code, and (2) it gives you a
home for optional account-based sync later. For a pure MVP you *can* go frontend-only
and call TMDB directly, but the proxy is a small, worthwhile early investment.

---

## 3. Architecture

```
┌─────────────┐     prompt + profile      ┌──────────────────┐
│   React UI  │ ────────────────────────► │  LLM (BYO key)   │
│  (browser)  │ ◄──────────────────────── │  parses intent   │
└─────┬───────┘   structured query        └──────────────────┘
      │
      │ search/discover + filters (genre, runtime, providers, region)
      ▼
┌─────────────┐      proxied calls        ┌──────────────────┐
│ Node proxy  │ ────────────────────────► │   TMDB API       │
│ (Express)   │ ◄──────────────────────── │  + watch/provider│
└─────┬───────┘   titles + availability   └──────────────────┘
      │
      ▼
┌─────────────────────────────┐
│ Profile store (localStorage │  watched · blacklist · ratings ·
│ → SQLite/Postgres later)    │  subscriptions · region · taste vector
└─────────────────────────────┘
```

### The recommendation pipeline (per request)

1. **Prompt → intent.** The LLM turns "something funny but not dumb, under 2 hrs"
   into a structured query: `{genres, exclude_genres, max_runtime, tone, era, ...}`.
2. **Candidate fetch.** Backend hits TMDB `discover/movie` (and `discover/tv`) with
   those filters **plus** `with_watch_providers`, `watch_region`, and
   `with_watch_monetization_types=flatrate`.
3. **Filter pass.** Remove anything on the **blacklist** (watched / not-interested)
   unless the user explicitly opts to include seen titles.
4. **Personalization rerank.** Score candidates against the user's **taste profile**
   (liked genres, directors, keywords, runtime habits) from past ratings.
5. **Present.** Return **Top 3** (with a one-line "why this fits") + a **Bonus 10**.
6. **Capture feedback.** Marking watched/rated feeds back into the profile.

> Optional: the LLM can also do the final "why this fits" blurb and a light rerank,
> but keep the heavy lifting in deterministic filters so it works without an API key.

---

## 4. TMDB integration notes

TMDB is the backbone. Key endpoints:

- **`/search/movie`, `/search/tv`** — resolve titles the user types.
- **`/discover/movie`, `/discover/tv`** — the workhorse for generating candidates.
  Supports `with_genres`, `without_genres`, `with_runtime.lte`,
  `primary_release_date` ranges, `vote_average.gte`, and crucially the watch filters.
- **`/movie/{id}/watch/providers`, `/tv/{id}/watch/providers`** — where a specific
  title streams, **per country**, split into `flatrate` (subscription), `rent`, `buy`.
- **`/watch/providers/movie`** — the master list of providers per region, to build
  the user's "which services do you have?" picker.

### Availability filtering — how it works

- `watch_region` is an ISO‑3166‑1 country code (e.g. `US`, `GB`, `CA`).
- `with_watch_providers` takes provider IDs (Netflix, Max, Prime, etc.).
- `with_watch_monetization_types=flatrate` restricts to subscription streaming
  (use `rent,buy` for a clearly-separated secondary tier when nothing's on a sub).
- **Constraint:** `watch_region` only works *alongside* `with_watch_providers` or
  `with_watch_monetization_types` — never on its own.

### Gotchas to design around

- **Region is everything.** Availability differs by country (Netflix US ≠ Netflix UK).
  Default region from the browser locale, but make it user-overridable.
- **TMDB links out to JustWatch**, not into the streaming apps. Fine here — you only
  need the "available on X" label, not a play button.
- **Provider data shifts.** Cache provider lists, but refresh availability per request
  since catalogs change frequently.
- **Attribution.** TMDB's terms require crediting them and JustWatch as the data source.
- **TV vs. movie** are separate endpoints — query both and merge if the user wants either.

---

## 5. Data model

All of this can live in `localStorage`/IndexedDB for the MVP, then migrate to SQL.

```jsonc
// User profile
{
  "region": "US",
  "subscriptions": [8, 9, 1899],          // TMDB provider IDs (Netflix, Prime, Max)
  "settings": {
    "includeWatched": false,              // global blacklist toggle
    "contentTypes": ["movie", "tv"],
    "showRentBuy": false
  },
  "tasteVector": {                         // derived from ratings, used for rerank
    "genres":   { "35": 0.8, "27": -0.4 }, // comedy liked, horror disliked
    "keywords": { "heist": 0.6 },
    "people":   { "director:525": 0.7 },   // Christopher Nolan
    "runtimePref": { "mean": 110, "tolerance": 30 }
  }
}
```

```jsonc
// Per-title interaction records
{
  "titleId": 27205,            // TMDB id
  "mediaType": "movie",
  "status": "watched",         // "watched" | "not_interested" | "watchlist"
  "rating": 4,                 // 1–5 (or thumbs); null until rated
  "ratedAt": "2026-06-28T20:14:00Z",
  "source": "recommended"      // how it entered the system
}
```

### Blacklist logic

- A title is **blacklisted** from results if its interaction `status` is `watched`
  or `not_interested`, **unless** `settings.includeWatched` is on or the user
  explicitly searches for it.
- "Watchlist" status does *not* blacklist — those can still surface (optionally
  boosted), since the user already flagged interest.

### Learning logic (keep it simple first)

- Each rating nudges the relevant `tasteVector` weights (genres, keywords, people,
  runtime) up or down. A 5★ heist film raises comedy/heist/those-actors weights;
  a 1★ raises the negative side.
- Rerank candidates by a weighted dot-product of their attributes against the vector.
- This is explainable, debuggable, and needs no ML pipeline. You can layer in
  embeddings or a real recommender later if you want.

---

## 6. UX sketch

- **One prompt box**, front and center: "What are you in the mood for?"
- **Result layout:** three large "Top Pick" cards, then a "Bonus picks" grid of ~10.
  Each card shows poster, title, year, runtime, a one-line *why*, and **availability
  badges** ("On Netflix, Prime").
- **Card actions:** ✓ Seen it (blacklist) · 👎 Not interested (blacklist) ·
  ➕ Watchlist · ⭐ Rate (appears after "Seen it").
- **Settings drawer:** region selector, subscription picker (toggle the services you
  have), content type (movies/TV/both), "include things I've seen" switch.
- **First-run:** pick region → tick your subscriptions → optionally rate a handful of
  films you love/hate to warm-start the profile.
- **Empty/secondary state:** if nothing's on your subscriptions, offer a clearly
  separated "available to rent/buy" row instead of silently returning nothing.

---

## 7. Phased roadmap

### Phase 0 — Foundations (weekend)
- Repo scaffold (Vite + React + Tailwind, Node proxy).
- TMDB key wired through the proxy; render search results with posters.
- Region selector + provider list fetch.

### Phase 1 — MVP: prompt → picks you can watch
- Subscription picker (store provider IDs).
- `discover` calls filtered by genre/runtime + `with_watch_providers` + region.
- Availability badges on each card.
- Top 3 + Bonus 10 layout.
- "Seen it" / "Not interested" → blacklist, stored in `localStorage`.
- **This is the genuinely useful core. Ship it here.**

### Phase 2 — Natural language + ratings
- BYO-key LLM panel; prompt → structured query.
- "Why this fits" one-liners.
- ⭐ ratings + watchlist status.
- Basic taste vector built from ratings; simple rerank.

### Phase 3 — Smarter learning & polish
- Refine taste vector (keywords, people, runtime habits).
- First-run warm-start flow.
- Rent/buy fallback tier; "surprise me" mode; share a pick.
- TV + movie merged results.
- **Profile insights dashboard** — surface the learned signal back to the user:
  top genre watched, hours spent, favorite era, most-used service, rating
  distribution, runtime habits ("you tend to bail on anything over 2h").
  *Enabling work is cheap and should happen earlier:* when a title is marked
  **watched**, snapshot its `genre_ids` (already in the discover result) and
  `runtime` (needs the detail endpoint) onto the interaction record. The current
  record only stores id/status/rating/timestamps, so if this metadata isn't
  captured at mark-time it's lost, and the dashboard would have to back-fill by
  re-fetching every watched title.

### Phase 4 — Optional accounts & sync
- Node + SQLite/Postgres backend for profiles.
- Login, cross-device sync.
- Aggregate (anonymized) signal to improve cold-start defaults.

---

## 8. Open decisions to revisit

- **Movies only at launch, or movies + TV?** TV adds episode/season nuance.
- **1–5 stars vs. thumbs up/down?** Thumbs are simpler and arguably better signal.
- **How aggressive is the blacklist?** Permanent, or "snooze for N months"?
- **Group mode?** A "two profiles, find the overlap" feature is a strong v2 hook for
  the actual "Netflix and chill" two-person use case.

---

## 9. Quick-start checklist

1. Get a free **TMDB API key** (themoviedb.org → Settings → API).
2. Scaffold: `npm create vite@latest` (React) + a small Express proxy.
3. Build the provider picker from `/watch/providers/movie?watch_region=US`.
4. Wire `/discover/movie` with `with_watch_providers` + `watch_region` + `with_watch_monetization_types=flatrate`.
5. Add `localStorage` for watched/blacklist/ratings.
6. Layer the LLM prompt parser once the deterministic core works.

*Attribution reminder: credit TMDB and JustWatch per TMDB's API terms.*
