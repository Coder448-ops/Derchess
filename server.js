/**
 * Derchess custom server: Next.js request handler + WebSocket realtime hub.
 * Usage: node scripts/build-server.mjs && node server.js
 */
const http = require("http");
const path = require("path");
const fs = require("fs");

const dev = process.env.NODE_ENV !== "production";
const port = parseInt(process.env.PORT || "3000", 10);
const host = process.env.HOST || "0.0.0.0";

const bundle = path.join(__dirname, ".server/realtime.js");
if (!fs.existsSync(bundle)) {
  console.error("Missing .server/realtime.js — run: node scripts/build-server.mjs");
  process.exit(1);
}

async function main() {
  const next = require("next");
  const app = next({ dev, dir: __dirname });
  const handle = app.getRequestHandler();
  await app.prepare();

  const server = http.createServer((req, res) => {
    handle(req, res);
  });

  const { attachRealtime } = require(bundle);
  attachRealtime(server);

  try {
    const { startSeeding } = require(path.join(__dirname, ".server/seed.js"));
    startSeeding();
  } catch (err) {
    console.error("[seed] skipped:", err.message);
  }

  server.listen(port, host, () => {
    console.log(`Derchess → http://${host}:${port} (${dev ? "dev" : "prod"})`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
