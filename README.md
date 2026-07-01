# Couchworthy

A browser-based "what should we watch tonight?" recommender. Prompt it in plain
language, get a tight **Top 3 + Bonus ~10** set of picks, see **where each title
streams** on the services you actually pay for, and mark titles **seen / not
interested** so they stop coming back.

See [`Couchworthy-spec.md`](./Couchworthy-spec.md) for the full spec and roadmap and
[`CLAUDE.md`](./CLAUDE.md) for current status.

## Stack

- **client/** — Vite + React + Tailwind frontend.
- **server/** — Node + Express thin proxy for the TMDB API (keeps the TMDB key
  server-side).
- **Storage** — browser `localStorage` (profile, blacklist, settings). No account
  needed for the MVP.

## Prerequisites

- **Node.js 18+** (uses the built-in `fetch` and `--watch`).
- A **free TMDB API key** — themoviedb.org → Settings → API.

## Setup

```bash
# 1. Install dependencies (npm workspaces — installs client + server)
npm install

# 2. Configure the TMDB key
cp server/.env.example server/.env
#   then edit server/.env and set TMDB_API_KEY (or TMDB_ACCESS_TOKEN)

# 3. Run the proxy + frontend together
npm run dev
```

- Frontend: http://localhost:5173
- Proxy:    http://localhost:3001 (the frontend proxies `/api` here)

You can also run them separately with `npm run dev:server` and `npm run dev:client`.

## First run

1. Open the app and click **⚙ Settings**.
2. Pick your **region** and toggle the **streaming services** you have.
3. Describe a mood ("something funny but not dumb, under 2 hours") and hit **Find picks**.
4. Use **✓ Seen it** / **👎 Not for me** to blacklist titles from future results.

## What's implemented (Phase 1)

- [x] Vite + React + Tailwind client, Node/Express TMDB proxy.
- [x] Region selector + provider list fetch; subscription picker (stores provider IDs).
- [x] `discover` filtered by genre/runtime/era + `with_watch_providers` + `watch_region`
      + `flatrate` monetization (with optional rent/buy tier).
- [x] Deterministic prompt parser (no API key needed) → genre/runtime/era filters.
- [x] Availability badges per card (subscription vs. rent/buy).
- [x] Top 3 + Bonus 10 layout.
- [x] "Seen it" / "Not interested" → blacklist persisted in `localStorage`.

Phase 2+ (LLM prompt parsing, ratings + taste vector, TV, accounts/sync) is outlined
in the spec.

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming
availability is powered by TMDB and JustWatch.
