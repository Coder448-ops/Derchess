/**
 * Live realtime smoke test: register → WS connect → bot game → moves → bot replies → resign.
 * Run: node scripts/ws-smoke.mjs   (server must be on PORT, default 3100)
 */
import WebSocket from "ws";

const BASE = process.env.BASE || "http://127.0.0.1:3100";
const WS_URL = (process.env.WS || "ws://127.0.0.1:3100") + "/ws";

function fail(msg) {
  console.error("FAIL:", msg);
  process.exit(1);
}

async function main() {
  // 1. register + verify (dev)
  const username = "wstest" + Math.floor(Math.random() * 100000);
  const reg = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      username,
      email: `${username}@example.com`,
      password: "Testpass123!",
      displayName: "WS Test",
    }),
  });
  const regJson = await reg.json();
  if (!regJson.ok) fail(`register: ${JSON.stringify(regJson)}`);
  let cookie = (reg.headers.getSetCookie?.() ?? [reg.headers.get("set-cookie")])
    .filter(Boolean)
    .map((c) => c.split(";")[0])
    .join("; ");
  if (!cookie.includes("dc_session")) fail("no session cookie");

  if (regJson.data.verifyUrl) {
    const v = await fetch(new URL(regJson.data.verifyUrl, BASE));
    if (!v.ok) fail("verify email failed");
    const sc = v.headers.getSetCookie?.() ?? [];
    const session = sc.find((c) => c.startsWith("dc_session="));
    if (session) cookie = session.split(";")[0];
  }

  // 2. WS with immediate listener
  const ws = new WebSocket(WS_URL, { headers: { Cookie: cookie } });
  const messages = [];
  const waiters = [];
  ws.on("message", (raw) => {
    let m;
    try {
      m = JSON.parse(String(raw));
    } catch {
      return;
    }
    messages.push(m);
    const idx = messages.length - 1;
    for (let i = waiters.length - 1; i >= 0; i--) {
      const w = waiters[i];
      if (idx >= w.since && w.pred(m)) {
        clearTimeout(w.timer);
        waiters.splice(i, 1);
        w.resolve(m);
      }
    }
  });
  const mark = () => messages.length;
  const waitForSince = (since, pred, ms, label) =>
    new Promise((resolve, reject) => {
      for (let i = since; i < messages.length; i++) {
        if (pred(messages[i])) return resolve(messages[i]);
      }
      const entry = {
        pred,
        since,
        resolve,
        timer: setTimeout(() => {
          const i = waiters.indexOf(entry);
          if (i >= 0) waiters.splice(i, 1);
          reject(new Error(`timeout waiting: ${label}`));
        }, ms),
      };
      waiters.push(entry);
    });

  await new Promise((res, rej) => {
    ws.once("open", res);
    ws.once("error", rej);
    setTimeout(() => rej(new Error("ws open timeout")), 8000);
  });
  console.log("[smoke] ws connected");

  const hello = await waitForSince(0, (m) => m.t === "hello", 5000, "hello");
  console.log("[smoke] hello online:", hello.online);

  // 3. bot game — play as white, intermediate
  ws.send(JSON.stringify({ t: "botGame", timeControl: "10+0", strength: 8, asColor: "w", rated: false }));
  const started = await waitForSince(0, (m) => m.t === "state" && m.gameId, 15000, "game state");
  const gameId = started.gameId;
  console.log("[smoke] game started:", gameId);

  async function play(from, to) {
    const s = mark();
    ws.send(JSON.stringify({ t: "move", gameId, from, to }));
    const r = await waitForSince(
      s,
      (m) =>
        (m.t === "move" && m.gameId === gameId && m.move.from === from) ||
        (m.t === "error" && m.gameId === gameId),
      8000,
      `move ${from}${to}`
    );
    if (r.t === "error") fail(`move ${from}${to} rejected: ${r.message}`);
    console.log(`[smoke] played ${r.move.san}`);
    const s2 = mark();
    const bot = await waitForSince(s2, (m) => m.t === "move" && m.gameId === gameId, 15000, `bot after ${from}${to}`);
    console.log(`[smoke] bot: ${bot.move.san}`);
    return bot;
  }

  await play("e2", "e4");
  await play("g1", "f3");
  await play("f1", "c4");

  // 4. HTTP view
  const g = await fetch(`${BASE}/api/games/${gameId}`, { headers: { Cookie: cookie } });
  const gj = await g.json();
  if (!gj.ok) fail(`GET game: ${JSON.stringify(gj)}`);
  console.log("[smoke] game http:", gj.data.game.moveCount, "moves,", gj.data.game.timeControl, "fen ok:", Boolean(gj.data.fen));

  // 5. resign → gameover with rating/achievement pipeline
  const s = mark();
  ws.send(JSON.stringify({ t: "resign", gameId }));
  const over = await waitForSince(s, (m) => m.t === "gameover" && m.gameId === gameId, 8000, "gameover");
  console.log("[smoke] gameover:", JSON.stringify(over));

  // 6. profile stats updated
  const me = await fetch(`${BASE}/api/me`, { headers: { Cookie: cookie } });
  const meJson = await me.json();
  const stats = meJson.data?.user?.stats;
  if (!stats || (stats.games ?? 0) < 1) fail(`stats not updated: ${JSON.stringify(stats)}`);
  console.log("[smoke] stats:", JSON.stringify(stats));

  // 7. matchmaking: queue second user, first user queues → match
  const u2 = "wstest" + Math.floor(Math.random() * 100000);
  const reg2 = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: u2, email: `${u2}@example.com`, password: "Testpass123!" }),
  });
  const reg2Json = await reg2.json();
  if (!reg2Json.ok) fail(`register2: ${JSON.stringify(reg2Json)}`);
  let cookie2 = (reg2.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  if (reg2Json.data.verifyUrl) {
    const v = await fetch(new URL(reg2Json.data.verifyUrl, BASE));
    const sc = v.headers.getSetCookie?.() ?? [];
    const sess = sc.find((c) => c.startsWith("dc_session="));
    if (sess) cookie2 = sess.split(";")[0];
  }
  const ws2 = new WebSocket(WS_URL, { headers: { Cookie: cookie2 } });
  const messages2 = [];
  const waiters2 = [];
  ws2.on("message", (raw) => {
    try {
      const m = JSON.parse(String(raw));
      messages2.push(m);
      const idx = messages2.length - 1;
      for (let i = waiters2.length - 1; i >= 0; i--) {
        const w = waiters2[i];
        if (idx >= w.since && w.pred(m)) {
          clearTimeout(w.timer);
          waiters2.splice(i, 1);
          w.resolve(m);
        }
      }
    } catch {
      /* ignore */
    }
  });
  const mark2 = () => messages2.length;
  const wait2 = (since, pred, ms, label) =>
    new Promise((resolve, reject) => {
      for (let i = since; i < messages2.length; i++) if (pred(messages2[i])) return resolve(messages2[i]);
      const entry = {
        pred,
        since,
        resolve,
        timer: setTimeout(() => {
          const i = waiters2.indexOf(entry);
          if (i >= 0) waiters2.splice(i, 1);
          reject(new Error(`timeout waiting: ${label}`));
        }, ms),
      };
      waiters2.push(entry);
    });
  await new Promise((res, rej) => {
    ws2.once("open", res);
    ws2.once("error", rej);
    setTimeout(() => rej(new Error("ws2 open timeout")), 8000);
  });
  await wait2(0, (m) => m.t === "hello", 5000, "hello2");

  const qa = mark();
  const qb = mark2();
  ws.send(JSON.stringify({ t: "queue", timeControl: "5+0", rated: false }));
  ws2.send(JSON.stringify({ t: "queue", timeControl: "5+0", rated: false }));
  const ma = await waitForSince(qa, (m) => m.t === "matched", 15000, "match A");
  const mb = await wait2(qb, (m) => m.t === "matched", 15000, "match B");
  if (ma.gameId !== mb.gameId) fail(`match ids differ: ${ma.gameId} vs ${mb.gameId}`);
  console.log("[smoke] matchmaking ok:", ma.gameId);

  ws.close();
  ws2.close();
  console.log("PASS: ws smoke test");
  process.exit(0);
}

main().catch((e) => {
  console.error("FAIL:", e.message);
  process.exit(1);
});
