# Couchworthy

A browser-based "what should we watch tonight?" recommender. Prompt it in plain
language, get a tight **Top 3 + Bonus ~10** set of picks, see **where each title
streams** on the services you actually pay for, and mark titles **seen / not
interested** so they stop coming back.

See [`Couchworthy-spec.md`](./Couchworthy-spec.md) for the full spec and roadmap and
[`CLAUDE.md`](./CLAUDE.md) for current status.

## Tech stack

**TypeScript** (strict) end to end, in an npm-workspaces monorepo.

| Layer | Tech |
|---|---|
| Language | TypeScript (strict), everywhere |
| Frontend | React 18 · Vite 5 · Tailwind CSS 3 (PostCSS + Autoprefixer) |
| Backend | Node 18+ · Express 4 (ESM / NodeNext), thin TMDB proxy |
| Data | [TMDB API](https://www.themoviedb.org/) — metadata, posters, JustWatch-powered availability |
| AI (optional) | Bring-your-own key — Anthropic (`@anthropic-ai/sdk`) or OpenAI (`openai`), user-selectable |
| Storage | Browser `localStorage` (profile, ratings, blacklist, saved list, BYO key) |
| Tooling | npm workspaces + `npm-run-all`; `tsx` (server dev), `tsc` (typecheck/build), Vite (client build) |

**Frontend (`client/`)** — Vite + React SPA (hooks only, no router/state library),
styled with Tailwind. All persistence is `localStorage` via a single `storage.ts`
choke point, so a SQL backend can slot in later without touching components. Shared
domain types live in `src/lib/types.ts`.

**Backend (`server/`)** — Express proxy that keeps the TMDB key server-side and
relays optional LLM calls (prompt → structured filters + "why this fits" blurbs).
The user's LLM key is passed per-request and never stored on the server; a
deterministic keyword parser is the no-key fallback.

**Not yet in the stack (deferred by design):** no database (SQLite/Postgres arrives
with accounts + sync in Phase 4), no auth, no test framework or CI, no hosting wired
up.

### Scripts

- `npm run dev` — proxy (`tsx watch`) + client (`vite`) together; Vite proxies `/api` → `:3001`.
- `npm run typecheck` — `tsc --noEmit` in both workspaces.
- `npm run build` — production build (server `tsc` → `dist/`, client `tsc --noEmit` + `vite build`).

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
