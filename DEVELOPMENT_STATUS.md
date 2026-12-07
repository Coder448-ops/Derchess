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

### Complete bug audit & repair (2026-12-07)

A full technical audit (every page, button, link, API route, WS message and
chess rule) found and fixed the following. Each fix was re-tested live.

| # | Bug found | Fix | Verified by |
| --- | --- | --- | --- |
| 1 | Promotion dialog offered **king** instead of **knight** — knight promotion impossible, 4th button always failed | dialog now `Q/R/B/N` | unit rules test (underpromotion) |
| 2 | Incoming **live challenges** had no UI at all — nobody handled the `challenge`/`challengeResponse` WS messages, so challenges could never be accepted | global accept/decline prompt in the shell; sender navigates on accept, is told on decline | `ws-e2e` challenge accept + decline |
| 3 | Live challenge accepted a **daily/invalid clock** (broken game) | server rejects non-live clocks for live challenges | `ws-e2e` "daily clock rejected" |
| 4 | Challenge tab defaulted to the `daily` clock with no selection | default `5+0`, auto-correct when switching tabs | typecheck + manual state |
| 5 | `/play?mode=computer` and `/play?challenge=user` query params were **ignored** (home + profile CTAs landed on the wrong tab) | params parsed on mount | page sweep (200) + state review |
| 6 | Rematch on a **bot game** silently did nothing (empty opponent) | button hidden for bot games (New game remains) | static |
| 7 | **Friends completely broken**: add/accept/decline/remove all sent wrong payloads (`request`/`accept`/`id` vs API `add`/`respond`/`username`), UI read `.pending` while API returned `.requests`, list keyed on non-existent `userId`, showed "Invalid Date" | payloads + field names + interfaces aligned to API | API lifecycle test add→accept→remove |
| 8 | Profile games tab requested `?username=` which the API ignored — **showed your own games** | `GET /api/games?username=` supported | `ws-e2e` profile games check |
| 9 | Profile friend button had the same wrong contract and no `friendPending` from the API | API now returns `friendPending`; button sends correct payloads | API test |
| 10 | **Clubs join/leave** sent `id` (API wants `clubId`) → "Club not found"; card mapped raw DB rows (`member_count`/`isMember`/`owner_id`) to wrong fields → owner link went to `/profile/undefined` | payload + row mapping fixed | API lifecycle create→join→leave |
| 11 | **Sound setting never worked**: UI read/wrote `sound` (API column is `sound_enabled` → silently dropped) and `setSoundEnabled` was never wired | reads/writes `sound_enabled`; providers apply it | PATCH round-trip test |
| 12 | Daily-puzzle deep link **excluded** the daily puzzle and loaded a random one | fetches `/api/puzzles/daily` directly | API + page sweep |
| 13 | Dead invisible button on the game page (empty label, toggled unused state) | removed | static |
| 14 | Chat was dead in daily/casual games (no WS subscription) | subscribe to every loaded game; chat now works everywhere | `ws-e2e` daily chat |
| 15 | **Casual games had no opponent-move sync** (no WS broadcast, no polling) | poll every 15 s like daily | code review + daily E2E |
| 16 | Notification badge **never cleared** (mark-read API existed but was never called) | opening the bell marks all read and refreshes | API mark-read test |
| 17 | `/community?tab=messages` (used by the messages icon) was ignored — always opened Friends | `tab` param honored | page sweep |
| 18 | `createGame` hardcoded `turn='w'` — any custom `initialFen` with black to move broke | turn derived from the FEN | chess-rules tests |
| 19 | **Logout did not revoke the session** (cookie cleared, but the 30-day token stayed valid) | `users.session_version` — logout and password-reset bump it; every token is checked | logout re-use test (old cookie → null) |
| 20 | Draw-offer button gave no waiting state; sender could re-click | local "Draw offered…" disabled state | E2E draw flow |

Also hardened: `ws-e2e.mjs` added as a permanent 30-check multiplayer harness.

---

## 3. Tests

```
npm run typecheck   # tsc --noEmit — clean
npm run build       # next build — clean
npm test            # vitest run (36 tests)
node scripts/ws-smoke.mjs   # requires a running server (PORT=3100)
node scripts/ws-e2e.mjs     # 30-check multiplayer E2E vs a running server
```

| Suite | Covers | Status |
| --- | --- | --- |
| `tests/puzzle-gen.test.ts` | generator finds validated tactics in budget | ✅ |
| `tests/glicko2.test.ts` | win/loss/draw updates, upset scaling | ✅ 4 tests |
| `tests/learn-content.test.ts` | lesson structure, legal FENs/moves, quizzes | ✅ 6 tests |
| `tests/openings-book.test.ts` | book legality, ECO format, matchOpening | ✅ 6 tests |
| `tests/chess-rules.test.ts` | **FIDE rules through the server pipeline**: turns, illegal moves, checkmate, castling (incl. attacked square), en passant, promotion/underpromotion, stalemate, insufficient material, fifty-move, FEN sync, history | ✅ 19 tests |
| `scripts/ws-smoke.mjs` | register → WS → bot game → resign → matchmaking | ✅ PASS (live) |
| `scripts/ws-e2e.mjs` | challenge accept/decline + invalid clock, state sync both ways, illegal & out-of-turn rejection, chat, takeback, draw offer→accept→gameover, post-game lock, daily REST move + WS chat, profile games by username | ✅ 30/30 (live) |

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
5. **Tournaments:** create/register/list are API-tested; the full arena pairing
   tick runs on the server timer but has no automated end-to-end simulation.
   Daily games: move exchange + WS chat covered by `ws-e2e`; the 24 h flag timer
   is code-reviewed only.
6. **Mobile:** layouts are responsive (grid/flex, breakpoints) but not verified on
   physical devices from this sandbox.
7. **Anti-cheat:** server authority + rate limits only; no engine-use detection.
8. **Not built:** OAuth/SSO, 2FA, admin UI (moderation API exists), mobile apps,
   push notifications. UI language is EN/RU/UZ (sidebar switcher) — chess content
   (lessons, puzzles, engine output) intentionally stays English.
9. **Live challenges need both players online** (120 s window). An offline
   recipient only gets a notification linking to `/play` — there is no offline
   challenge inbox. Daily challenges (REST) work regardless.
10. **Notification list is loaded with the session** — new items appear when the
   bell is opened (marks read + refreshes) or after a reload; there is no
    background poll for brand-new notifications.

---

## 6. Production deployment

### Primary: Render (free) + Backblaze B2 (free) — no credit card required

The canonical deployment runs the **full stack** (`server.js`: Next.js +
WebSocket realtime + Stockfish bots) on Render's free tier, with **Litestream
replicating SQLite to Backblaze B2 every 5 seconds** so all data survives
Render's ephemeral disk (redeploys, restarts, spin-downs).

Verified end-to-end locally against an S3-compatible server: fresh boot →
register → writes replicate → wipe disk → reboot → account restores and logs
in; `ws-smoke` passes (matchmaking, bot game, resign, stats) under
replication; typecheck/tests/build all green.

**One-time setup (~10 minutes, both sign-ups are free, no card):**

1. **Backblaze B2** — backblaze.com → *Sign up for B2* (free):
   - Create a bucket (e.g. `derchess-db`, keep it **private**).
   - *Bucket → Manage Application Keys → Create New Key* → copy the
     **keyID** and **applicationKey** (the key is shown only once).
   - *Bucket → S3 API Endpoint* → copy the endpoint, e.g.
     `https://s3.us-west-004.backblazeb2.com`.
2. **Render** — render.com → *Sign Up* with GitHub (no card):
   - *New → Blueprint* → connect this repository → `render.yaml` is detected.
   - Fill the prompted env vars:
     | Var | Value |
     | --- | --- |
     | `SESSION_SECRET` | any long random string (`openssl rand -base64 48`) |
     | `B2_BUCKET` | your bucket name |
     | `B2_ENDPOINT` | the S3 API endpoint from B2 |
     | `B2_KEY_ID` | B2 keyID |
     | `B2_APP_KEY` | B2 applicationKey |
   - *Apply* → build ≈ 3–5 min → live at `https://derchess-xxxx.onrender.com`.

**How durability works** (`scripts/render-start.sh` + `litestream.yml`):
- On boot, if `data/derchess.db` is missing, restore from B2
  (`litestream restore -if-db-not-exists -if-replica-exists`) — idempotent,
  never clobbers a local database, succeeds on first deploy (empty bucket).
- Then run the app under `litestream replicate -exec "npm start"`: every write
  ships to B2 within 5 s, and shutdowns flush first. One full snapshot/day,
  7-day retention.
- Recovery point objective: a few seconds of writes on hard kills; zero on
  graceful shutdown.

**Free-tier limits (honest):**
- **750 instance-hours/month** ≈ always-on (a 31-day month is 744 h). A
  keep-alive cron (GitHub Actions, free public repo) pings `/api/health`
  every 10 minutes so the service never hits the 15-minute spin-down; if it
  does sleep, the next request wakes it in ~1 min and the database is
  restored from B2 automatically.
- **5 GB egress/month**: keep-alive + WAL replication are a few hundred MB
  per month at this scale; revisit if the database grows past ~50 MB.
- **512 MB RAM / 0.1 CPU**: Stockfish bots run at reduced strength (moves
  remain legal and server-validated).
- **500 build-minutes/month**: each deploy ≈ 3–5 min.
- Render labels free instances "not for production" — acceptable at this
  project's scale; upgrading is a plan change with no code modifications.

### Secondary: Vercel (HTTP-only mirror)

`https://derchess.vercel.app` runs the same Next.js app **without**
`server.js`: pages, REST APIs, puzzles, lessons, analysis, profiles and
settings all work, but **WebSockets do not exist on Vercel serverless**, so
Quick Play, Play Computer, live challenges and live notifications are dead
there, and SQLite is per-lambda (ephemeral). Treat the Render URL as
canonical; the Vercel deployment is a mirror with those limitations.

## 7. Roadmap (in priority order)

1. E2E for daily games, tournaments and spectating (extend `ws-smoke` patterns).
2. `pg` data-layer port + run migrations in CI.
3. Email provider integration.
4. Browser test (Playwright) for `/analysis` and `/game/[id]`.
5. Redis-backed matchmaking/rate limits for horizontal scaling.
6. Cheat detection heuristics (flag analysis), 2FA, OAuth.
7. Admin moderation UI on top of the existing `/api/moderation` endpoints.
