import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");

function walk(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else files.push(full);
  }
  return files;
}

describe("offline guarantees", () => {
  it("the app code and HTML load no remote resources", () => {
    const files = [
      path.join(root, "index.html"),
      ...walk(path.join(root, "src")),
    ].filter((file) => /\.(html|ts|tsx|css)$/.test(file));

    for (const file of files) {
      const text = fs.readFileSync(file, "utf8");
      const remote = text.match(/https?:\/\/[^\s"'`)]+/g) ?? [];
      const allowed = remote.filter((url) => url.startsWith("http://www.w3.org/"));
      expect(allowed, `remote URL in ${path.relative(root, file)}`).toEqual(remote);
    }
  });

  it("the APK config bundles local files instead of loading a website", () => {
    const config = JSON.parse(
      fs.readFileSync(path.join(root, "capacitor.config.json"), "utf8"),
    ) as { webDir?: string; server?: { url?: string } };
    expect(config.webDir).toBe("dist");
    expect(config.server?.url).toBeUndefined();
  });

  it("ships the chess engine, WASM and all 12 piece images", () => {
    for (const file of [
      "public/engine/stockfish-19-lite-single.js",
      "public/engine/stockfish-19-lite-single.wasm",
      "public/icon.svg",
      "public/logo.svg",
      "public/icons/icon-192.png",
      "public/icons/icon-512.png",
      "public/icons/icon-maskable-192.png",
      "public/icons/icon-maskable-512.png",
      "public/icons/apple-touch-icon.png",
      "public/manifest.webmanifest",
      "scripts/icons.mjs",
    ]) {
      expect(fs.existsSync(path.join(root, file)), file).toBe(true);
    }
    for (const color of ["w", "b"]) {
      for (const type of ["K", "Q", "R", "B", "N", "P"]) {
        expect(
          fs.existsSync(path.join(root, `public/pieces/cburnett/${color}${type}.svg`)),
          `${color}${type}`,
        ).toBe(true);
      }
    }
  });
});
