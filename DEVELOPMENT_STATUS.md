# Derchess — Development Status

_Last updated: 2026-12-06. This file tracks what is **actually working**, what is
partial, and what is not implemented. Nothing is marked complete unless it has
been verified by tests or a live run._

---

## 1. Stack & architecture

| Layer | Choice | Status |
| --- | --- | --- |
| Framework | Next.js 15 (App Router) + React 19 + TypeScript (strict) | ✅ builds clean |
| Styling | Tailwind CSS 3 + custom design tokens (charcoal / emerald / gold) | ✅ |
| Motion / icons | Framer Motion, lucide-react | ✅ installed, used sparingly |
| Rules engine | chess.js 1.4 (server-authoritative validation) | ✅ unit-tested via puzzles/lessons |
| Engine | Stockfish 19 lite WASM — **server bots** (Node) + **browser analysis** (Web Worker) | ✅ server side verified live; browser side verified by build + type contract (see §7) |
| Realtime | `ws` WebSocket server attached to the Node HTTP server at `/ws` | ✅ live smoke-tested |
| Database | **Local/dev:** Node 22 built-in `node:sqlite`. **Production schema:** `supabase/migrations/0001_init.sql` (PostgreSQL/Supabase, RLS deny-by-default) | ⚠️ see §6 |
| Sessions | Custom HMAC-signed cookie (`dc_session`, 30 days), scrypt password hashing (N=16384) | ✅ |
| Ratings | Glicko-2, computed **only** on the server after finished games | ✅ unit-tested |
| Tests | Vitest + `scripts/ws-smoke.mjs` live WebSocket test | ✅ see §5 |
| Hosting target | Vercel **Hobby (free plan)** + GitHub | ✅ live at https://derchess.vercel.app |

**Server authority:** every move, clock tick, draw/resign/takeback, rating change
and tournament result is computed in `src/lib/chess/*`, `src/realtime/hub.ts` and
`src/lib/rating/*`. The browser only submits intents (`{from,to,promotion}`) and
renders state pushed by the server.

### Zero paid services — no API keys required

The platform runs completely on free resources. **No paid API key is needed for
any feature**, and none is configured in production:

| Need | Free solution used |
| --- | --- |
| Chess engine (bots + analysis) | Stockfish 19 WASM, bundled locally in `public/engine/` (open source) |
| Puzzle data | Generated locally by `src/lib/puzzles/generator.ts`, committed as `data/puzzles.cache.json` — no third-party puzzle API |
| Openings / statistics | Openings book in `src/lib/openings/book.ts`; stats computed from games played on this site |
| AI coach prose | Rule-based by default. Optional self-hosted/free LLM via `LLM_API_URL`/`LLM_API_KEY` — if unset (as in production), the coach still works and only uses local rules; the LLM never supplies chess evaluations |
| Database | `node:sqlite` (built into Node) locally; Supabase/Postgres is an optional free-tier port, not required |
| Sessions & auth | Custom HMAC cookie + scrypt — no auth SaaS |
| Hosting | Vercel Hobby (free plan), GitHub (free) |
| Fonts / icons / assets | Self-hosted or open-source (Lucide, local styles) — no CDN billing |

Production env vars: only `SESSION_SECRET` (a random secret generated locally,
not a third-party key). There are no chess.com, Lichess, OpenAI, Anthropic or
similar API calls anywhere in the codebase.

---

## 2. What works (verified)

### Authentication & accounts
- Register / login / logout / session restore / email verification / forgot & reset password.
- Verified live: `POST /api/auth/register` returns session + dev-only `verifyUrl`;
  verification issues a fresh session; `/api/me` reflects the user.
- Rate limits on auth endpoints; passwords never logged; no account enumeration on forgot-password.
- **Email delivery is dev-only**: in non-production the verify/reset links are returned
  in the JSON response (`verifyUrl`/`resetUrl`). Production requires an SMTP/provider
  integration (env-driven) — **not implemented yet** (§6).

### Real-time multiplayer (verified end-to-end)
`scripts/ws-smoke.mjs` (runs against a live server) proves:
- WS connect + `hello` with authenticated user id.
- **Play vs computer:** `botGame` creates a seated game, user moves are validated,
  **Stockfish replies with legal moves** (observed: `g6`, `Na6`, `Nh6`, `c5`),
  `botThinking` indicators, clocks broadcast.
- Resign → `gameover` broadcast → stats/rating pipeline runs (`stats.games` incremented).
- **Matchmaking:** two users queue the same time control → both receive `matched`
  with the same `gameId`.
- HTTP `GET /api/games/{id}` returns full state (moves, FEN, clocks, participants).

### Game page (`/game/[id]`)
- Board, move list, clocks with countdown, draw offer/accept, takebacks, resign,
  chat, game-over modal with rating deltas, rematch, analyze link, spectate badge.
- Daily/casual games use the REST move endpoint with polling; live/computer/tournament
  games use the WebSocket. (REST daily path is code-complete; see §7 for test gaps.)

### Puzzles
- Generator validated by test: discovers real tactics (mate/fork/skewer/back-rank…),
  caches to `data/puzzles.cache.json`; **180 puzzles seeded**.
- `/api/puzzles/next` withholds the solution; `/attempt` validates the **exact full
  line** stepwise (`wrong | incomplete | solved`), auto-reveals the solution on
  failure, updates Glicko-2 puzzle rating and streaks.
- Trainer UI: hints, skip, streak/rating display, daily puzzle deep link, filters.

### Lessons (Chess Academy)
- 17 lessons (beginner → advanced) with `explain` / `play` / `quiz` steps —
  content tested: every FEN loads, every expected move sequence is legal, every
  quiz index is valid.
- Interactive player: board sequences with move validation + hints, quizzes with
  explanations, progress saving (`step_index`, `completed`), completion achievements.

### Analysis (Stockfish in the browser)
- Import PGN or pick one of your games; play through with transport controls.
- Runs real Stockfish in a Web Worker (`public/engine/stockfish-19-lite-single.*`),
  evaluates every position at depth 10/12/14, classifies blunders/mistakes/
  inaccuracies from centipawn loss, computes per-side accuracy.
- Eval graph (click to seek), blunder review list, move table with quality markers,
  coach summary via `/api/coach` (rule-based; optional LLM prose via env vars).

### Openings
- Authored ECO book (50+ lines, legal SAN verified by test), explorer with board
  stepping, book-match badges.
- Statistics come **only** from finished games on this server (no invented numbers);
  empty until real games exist — the UI says so honestly.

### Tournaments
- Create (arena / swiss / round-robin / knockout), register/withdraw, live standings,
  my-games list, automatic pairings & ticks in the scheduler (`src/lib/tournaments`).
- Type-checked and build-clean; **no live tournament E2E run yet** (§7).

### Social & profiles
- Friends (request/accept/decline/remove, online presence), 1-on-1 messages with
  unread counts, clubs (create/join/leave), leaderboard (all/month/week × categories).
- Profiles: ratings across categories, W/D/L, recent games with result chips,
  achievements, clubs, country, member-since. All numbers come from the DB.

### Settings
- Display name, country, board theme (4), piece set (3), sounds, coordinates —
  persisted server-side via `PUT /api/profile`.

### Security
- Server-side validation of every move (chess.js), clocks computed server-side from
  `last_move_at`, results only from server logic.
- scrypt hashing, HMAC cookies, per-IP/auth rate limits, chat length caps,
  draw-offer rate limiting, no secrets in client code, RLS deny-by-default in the
  Postgres migration.
- **Not implemented:** advanced cheat detection (engine-play detection),
  2FA, OAuth providers.

---

## 3. Tests

```
npm run typecheck   # tsc --noEmit — clean
npm run build       # next build — clean
npm test            # vitest run
node scripts/ws-smoke.mjs   # requires a running server (PORT=3100)
```

| Suite | Covers | Status |
| --- | --- | --- |
| `tests/puzzle-gen.test.ts` | generator finds validated tactics in budget | ✅ |
| `tests/glicko2.test.ts` | win/loss/draw updates, upset scaling | ✅ 4 tests |
| `tests/learn-content.test.ts` | lesson structure, legal FENs/moves, quizzes | ✅ 6 tests |
| `tests/openings-book.test.ts` | book legality, ECO format, matchOpening | ✅ 6 tests |
| `scripts/ws-smoke.mjs` | register → WS → bot game → resign → matchmaking | ✅ PASS (live) |

---

## 4. Running locally

```bash
npm install
npm run dev        # builds .server (WS hub + seeder) then starts Next + WS on :3000
npm run seed       # re-seed achievements/lessons/tournaments/puzzles (idempotent)
npm test
```

Environment (`.env.local` — never commit secrets):

```
SESSION_SECRET= <random 32+ bytes>     # cookie HMAC
# optional LLM coach prose (numbers are NEVER taken from the LLM):
LLM_API_URL=  LLM_API_KEY=  LLM_MODEL=
```

---

## 5. Honest limitations & known gaps

1. **Database:** runtime is SQLite (`node:sqlite`) for zero-dependency local dev.
   `supabase/migrations/0001_init.sql` provides the full Postgres schema + RLS, but
   **the data layer has not been ported to a Postgres driver** — deploying on
   Supabase today requires either a persistent-disk Node host using SQLite, or the
   `pg` port (mechanical: placeholder conversion + `getDb()` swap).
2. **Email:** verification/reset links are dev-only JSON. Production needs an email
   provider wired into `src/lib/auth/*`.
3. **Redis:** matchmaking, rate limits and draw keys are in-process. Fine for a
   single Node process; a multi-instance deployment needs Redis (or sticky sessions).
4. **Browser Stockfish:** the worker client is built and type-safe, and the same
   engine binary is proven in Node — but no automated browser test runs the graph
   UI end-to-end. Manual check: open `/analysis`, paste a PGN, press Analyze.
5. **Tournaments / daily games / spectate delay:** implemented and type-checked;
   not yet exercised by an automated end-to-end run.
6. **Mobile:** layouts are responsive (grid/flex, breakpoints) but not verified on
   physical devices from this sandbox.
7. **Anti-cheat:** server authority + rate limits only; no engine-use detection.
8. **Not built:** OAuth/SSO, 2FA, admin UI (moderation API exists), mobile apps,
   i18n beyond the settings field, push notifications.

---

## 6. Production deployment guide

### Option A — single Node host (simplest, matches this codebase)
1. `npm ci && npm run build && npm run start` (start rebuilds `.server/` and serves
   Next + WebSocket on one port).
2. Set env: `SESSION_SECRET`, `NODE_ENV=production`, `DATABASE_PATH` on a persistent volume.
3. Put a TLS proxy (Caddy/nginx/Cloudflare) in front; WebSocket upgrade must be enabled
   on `/ws`.
4. Run `npm run seed` once (idempotent).

### Option B — Vercel (Next) + managed services
- Next routes (`src/app/api/**`) deploy to Vercel as-is.
- **The WebSocket hub and bot engine need a long-lived Node process** — deploy
  `server.js` (or `src/realtime`) to a separate Node service (Railway/Fly/Render)
  and point the client at it (extend `src/lib/realtime/client.ts` with
  `NEXT_PUBLIC_WS_URL`).
- Point the API at Postgres by completing the `pg` data-layer port (§5.1) and apply
  `supabase/migrations/0001_init.sql`.
- Configure an email provider for verification/reset.

### Option C — Supabase-managed Postgres + Node service
- Apply the migration (RLS is deny-by-default; only the service key touches data).
- Same Node service as Option A with `DATABASE_URL` + `pg` (after the port).

---

## 7. Roadmap (in priority order)

1. E2E for daily games, tournaments and spectating (extend `ws-smoke` patterns).
2. `pg` data-layer port + run migrations in CI.
3. Email provider integration.
4. Browser test (Playwright) for `/analysis` and `/game/[id]`.
5. Redis-backed matchmaking/rate limits for horizontal scaling.
6. Cheat detection heuristics (flag analysis), 2FA, OAuth.
7. Admin moderation UI on top of the existing `/api/moderation` endpoints.
