// Derchess logo and icon generator.
// Source mark: a knight head whose straight back and flat base form the letter D.
// Run with: npm run icons
// - Always writes the web icons into public/.
// - Also writes Android launcher icons, adaptive icon files and splash screens
//   into android/app/src/main/res when the Android project exists.
import { Resvg } from "@resvg/resvg-js";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BG = "#0C2A1F";
const INK = "#F4F8F2";
const DARK = "#0a0e13";
const MARK =
  "M128 428 L128 162 L186 140 L242 76 L268 126 C336 136 384 192 392 270 L392 280 L372 290 L310 300 L302 324 C326 362 332 398 332 428 Z";
const EYE = `<circle cx="286" cy="200" r="18" fill="${BG}"/>`;

function write(relPath, data) {
  const full = join(ROOT, relPath);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, data);
}

function svgLogo() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Derchess logo">
  <rect width="512" height="512" rx="112" fill="${BG}"/>
  <path fill="${INK}" d="${MARK}"/>
  ${EYE}
</svg>
`;
}

function svgTile(fullBleed, scale) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512"${fullBleed ? "" : ' rx="112"'} fill="${BG}"/>
  <g transform="translate(256 256) scale(${scale}) translate(-260 -252)">
    <path fill="${INK}" d="${MARK}"/>
    ${EYE}
  </g>
</svg>
`;
}

function svgRound() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <circle cx="256" cy="256" r="256" fill="${BG}"/>
  <g transform="translate(256 256) scale(0.9) translate(-260 -252)">
    <path fill="${INK}" d="${MARK}"/>
    ${EYE}
  </g>
</svg>
`;
}

function svgForeground() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <mask id="eye">
      <rect width="512" height="512" fill="#fff"/>
      <circle cx="286" cy="200" r="18" fill="#000"/>
    </mask>
  </defs>
  <g transform="translate(256 256) scale(0.72) translate(-260 -252)">
    <path fill="${INK}" mask="url(#eye)" d="${MARK}"/>
  </g>
</svg>
`;
}

function svgSplash(w, h) {
  const s = (Math.min(w, h) * 0.3) / 512;
  const tx = w / 2 - 256 * s;
  const ty = h / 2 - 256 * s;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="${DARK}"/>
  <g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${s.toFixed(5)})">
    <rect width="512" height="512" rx="112" fill="${BG}"/>
    <path fill="${INK}" d="${MARK}"/>
    ${EYE}
  </g>
</svg>`;
}

function png(svg, size) {
  const resvg = new Resvg(svg, { fitTo: { mode: "width", value: size } });
  return resvg.render().asPng();
}

// ---- Web icons (public/) ----
const logo = svgLogo();
write("public/logo.svg", logo);
write("public/icon.svg", logo);
write("public/favicon-32.png", png(svgTile(false, 1), 32));

const tile = svgTile(false, 1);
write("public/icons/icon-192.png", png(tile, 192));
write("public/icons/icon-512.png", png(tile, 512));

const maskable = svgTile(true, 0.86);
write("public/icons/icon-maskable-192.png", png(maskable, 192));
write("public/icons/icon-maskable-512.png", png(maskable, 512));
write("public/icons/apple-touch-icon.png", png(svgTile(true, 0.86), 180));

// ---- Android resources ----
const RES = "android/app/src/main/res";
if (existsSync(join(ROOT, RES))) {
  const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  const roundSvg = svgRound();
  const fgSvg = svgForeground();
  for (const [density, k] of Object.entries(densities)) {
    write(`${RES}/mipmap-${density}/ic_launcher.png`, png(tile, 48 * k));
    write(`${RES}/mipmap-${density}/ic_launcher_round.png`, png(roundSvg, 48 * k));
    write(`${RES}/mipmap-${density}/ic_launcher_foreground.png`, png(fgSvg, 108 * k));
  }

  const splashes = [
    ["drawable", 480, 320],
    ["drawable-land-mdpi", 480, 320],
    ["drawable-land-hdpi", 800, 480],
    ["drawable-land-xhdpi", 1280, 720],
    ["drawable-land-xxhdpi", 1600, 960],
    ["drawable-land-xxxhdpi", 1920, 1280],
    ["drawable-port-mdpi", 320, 480],
    ["drawable-port-hdpi", 480, 800],
    ["drawable-port-xhdpi", 720, 1280],
    ["drawable-port-xxhdpi", 960, 1600],
    ["drawable-port-xxxhdpi", 1280, 1920],
  ];
  for (const [dir, w, h] of splashes) {
    const resvg = new Resvg(svgSplash(w, h), { fitTo: { mode: "width", value: w } });
    write(`${RES}/${dir}/splash.png`, resvg.render().asPng());
  }

  const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
  write(`${RES}/mipmap-anydpi-v26/ic_launcher.xml`, adaptive);
  write(`${RES}/mipmap-anydpi-v26/ic_launcher_round.xml`, adaptive);
  write(
    `${RES}/values/ic_launcher_background.xml`,
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${BG}</color>
</resources>
`,
  );
  console.log("icons: web icons + Android launcher, adaptive icon and splash written");
} else {
  console.log("icons: web icons written");
}
