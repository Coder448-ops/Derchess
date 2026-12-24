# Derchess

A complete online chess platform built with Next.js 15, React 19, TypeScript,
`chess.js`, Stockfish 19 WASM and a WebSocket realtime hub.

- **Web (static edition):** https://coder448-ops.github.io/Derchess/
  Puzzles, lessons, Stockfish analysis, openings and settings work fully in the
  browser. Online accounts, live play and social features need the full Node
  server described in [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md).
- **Android APK:** see the `apk-latest` GitHub Release on the repository
  Releases page (built by `.github/workflows/android.yml` with Capacitor).

## Local development

```bash
npm ci
npm run dev        # builds .server (WS hub + seeder), runs Next + WS on :3000
npm run seed       # re-seed achievements/lessons/tournaments/puzzles
npm test           # vitest
npm run typecheck  # tsc --noEmit
npm run build      # production Next build
npm run build:pages # static export to out/ for GitHub Pages
```

Environment (`.env.local`, never commit secrets):

```
SESSION_SECRET=<random 32+ bytes>
# optional LLM coach prose:
LLM_API_URL= LLM_API_KEY= LLM_MODEL=
```

## Deployments

- GitHub Pages deploys `out/` from `main` via `.github/workflows/pages.yml`.
- The APK workflow wraps the Pages URL with Capacitor and publishes
  `Derchess.apk` as a workflow artifact and on the `apk-latest` release.
- Full-stack hosting (Next.js + WebSocket + SQLite) uses `render.yaml`.
