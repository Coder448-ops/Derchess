#!/usr/bin/env node
/**
 * Static build for GitHub Pages.
 * API routes and server-only dynamic routes are moved aside for the export
 * build and restored afterwards, so the full server app keeps working.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stash = fs.mkdtempSync(path.join(root, ".pages-stash-"));
const serverOnlyDirs = [
  "src/app/api",
  "src/app/game",
  "src/app/profile",
  "src/app/tournaments/[slug]",
];

const moved = [];
let exitCode = 0;
try {
  for (const rel of serverOnlyDirs) {
    const from = path.join(root, rel);
    if (!fs.existsSync(from)) continue;
    const to = path.join(stash, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(from, to);
    moved.push([from, to]);
  }

  const res = spawnSync("npx", ["next", "build"], {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      STATIC_EXPORT: "1",
      NEXT_PUBLIC_STATIC_MODE: "1",
      NEXT_PUBLIC_BASE_PATH: process.env.NEXT_PUBLIC_BASE_PATH || "/Derchess",
    },
  });
  exitCode = res.status ?? 1;

  if (exitCode === 0) {
    const out = path.join(root, "out");
    if (fs.existsSync(out)) {
      fs.writeFileSync(path.join(out, ".nojekyll"), "");
      console.log("static site ready → out/");
    } else {
      console.error("build finished but out/ is missing");
      exitCode = 1;
    }
  }
} finally {
  for (const [from, to] of moved.reverse()) {
    try {
      fs.mkdirSync(path.dirname(from), { recursive: true });
      fs.renameSync(to, from);
    } catch (err) {
      console.error("failed to restore", from, err);
    }
  }
  fs.rmSync(stash, { recursive: true, force: true });
}
process.exit(exitCode);
