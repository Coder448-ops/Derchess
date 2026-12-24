# Derchess

A clean, mobile-first chess app that works fully offline. Built with React, Vite,
TypeScript, `chess.js`, Stockfish 19 (WASM) and the cburnett piece set.

- **Web app:** https://coder448-ops.github.io/Derchess/
- **Android APK:** https://github.com/Coder448-ops/Derchess/releases/download/apk-latest/Derchess.apk

## Features

- **Play Computer** with White, Black or random color and three levels (Easy,
  Medium, Hard). Stockfish runs in a Web Worker from local files. A small
  built-in JavaScript engine takes over if the WASM engine cannot start, so
  the computer always replies.
- **Two Players** pass-and-play on one phone.
- **Puzzles:** checkmates, tactics and promotion puzzles with hints. Progress
  is saved on the device.
- **Learn:** short lessons with board diagrams, from the board to endgames.
- **Analysis:** move pieces for both sides and see the engine evaluation and
  best move.
- Touch-first board: tap a piece to see legal move dots, tap a target square
  to move. Coordinates, last move, check and legal captures are highlighted.
  Castling, en passant and promotion use full `chess.js` rules.

Everything is bundled: no remote fonts, scripts, images or network calls. The
Android app contains the whole web app and does not load a website.

## Development

```bash
npm install
npm run dev        # local dev server
npm test           # rules, puzzles, lessons, fallback engine, offline checks
npm run typecheck  # TypeScript check
npm run build      # production build to dist/
BASE_PATH=/Derchess npm run build   # GitHub Pages build
```

## Deployments

- `.github/workflows/pages.yml` builds with `BASE_PATH=/Derchess` and deploys
  `dist/` to GitHub Pages on every push to `main`.
- `.github/workflows/android.yml` builds the web app, wraps `dist/` with
  Capacitor, builds a debug APK and publishes it to the `apk-latest` release
  and as the `derchess-apk` workflow artifact.

## Credits

- Chess rules: [chess.js](https://github.com/jhlywa/chess.js) (BSD-2-Clause)
- Engine: [Stockfish.js](https://github.com/nmrugg/stockfish.js) 19 lite single
  (GPLv3)
- Pieces: cburnett set by Colin M. L. Burnett (from lichess-org/lila)
