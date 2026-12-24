#!/usr/bin/env node
/**
 * Bundles the server-side TypeScript (realtime hub + seed) into .server/
 * so plain Node can run them (resolves the `@/` path alias at build time).
 */
import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";

const common = {
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  sourcemap: true,
  logLevel: "silent",
  alias: { "@": path.join(root, "src") },
  external: ["next", "ws", "stockfish", "react", "react-dom", "styled-jsx"],
  banner: {
    js: "// generated — do not edit (npm run build:server)",
  },
};

const jobs = [
  {
    ...common,
    entryPoints: [path.join(root, "src/realtime/main.ts")],
    outfile: path.join(root, ".server/realtime.js"),
  },
  {
    ...common,
    entryPoints: [path.join(root, "src/seed-main.ts")],
    outfile: path.join(root, ".server/seed.js"),
  },
];

try {
  await Promise.all(jobs.map((j) => build(j)));
  console.log("server bundles built → .server/");
} catch (err) {
  console.error(err);
  process.exit(1);
}
