/**
 * WS E2E: challenges, draw, takeback, chat, illegal moves, daily chat.
 * Run against a live server:  NODE_ENV=production PORT=3100 node server.js
 * Usage: node scripts/ws-e2e.mjs [BASE_URL]
 */
import WebSocket from "ws";

const BASE = process.env.BASE || process.argv[2] || "http://127.0.0.1:3100";
const WS_BASE = BASE.replace(/^http/, "ws");
const stamp = Date.now().toString(36);

let failures = 0;
function check(name, cond, extra = "") {
  if (cond) console.log(`  ✓ ${name}`);
  else {
    failures++;
    console.log(`  ✗ ${name} ${extra}`);
  }
}

async function api(path, opts = {}, cookie) {
  const res = await fetch(BASE + path, {
    ...opts,
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
      ...(opts.headers || {}),
    },
  });
  const setCookie = res.headers.getSetCookie?.() ?? [];
  const sc = setCookie.map((c) => c.split(";")[0]).join("; ");
  const json = await res.json().catch(() => null);
  return { status: res.status, json, cookie: sc || cookie };
}

function connect(username, password) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_BASE}/ws`);
    const handlers = new Set();
    const inbox = [];
    ws.on("message", (raw) => {
      let msg;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      inbox.push(msg);
      for (const fn of [...handlers]) fn(msg);
    });
    ws.on("open", () => resolve({ ws, inbox, handlers, username }));
    ws.on("error", reject);
    void username;
    void password;
  });
}

function waitFor(client, pred, ms = 8000, label = "message") {
  return new Promise((resolve, reject) => {
    const found = client.inbox.find(pred);
    if (found) return resolve(found);
    const timer = setTimeout(() => {
      off();
      reject(new Error(`timeout waiting for ${label}`));
    }, ms);
    const off = () => clearTimeout(timer);
    const fn = (m) => {
      if (pred(m)) {
        off();
        client.handlers.delete(fn);
        resolve(m);
      }
    };
    client.handlers.add(fn);
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log(`[e2e] base=${BASE}`);
  const A = `e2ea${stamp}`;
  const B = `e2eb${stamp}`;

  // ---- register two players ----
  let r = await api("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email: `${A}@t.dev`, username: A, password: "Passw0rd!x" }),
  });
  check("register A", r.json?.ok, JSON.stringify(r.json));
  const cookieA = r.cookie;
  r = await api("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email: `${B}@t.dev`, username: B, password: "Passw0rd!x" }),
  });
  check("register B", r.json?.ok, JSON.stringify(r.json));
  const cookieB = r.cookie;

  // ---- open sockets (auth via cookie) ----
  const openWithCookie = (cookie) =>
    new Promise((resolve, reject) => {
      const ws = new WebSocket(`${WS_BASE}/ws`, { headers: { cookie } });
      const handlers = new Set();
      const inbox = [];
      ws.on("message", (raw) => {
        let msg;
        try {
          msg = JSON.parse(String(raw));
        } catch {
          return;
        }
        inbox.push(msg);
        for (const fn of [...handlers]) fn(msg);
      });
      ws.on("open", () => resolve({ ws, inbox, handlers }));
      ws.on("error", reject);
      setTimeout(() => reject(new Error("ws open timeout")), 8000);
    });
  const wsA = await openWithCookie(cookieA);
  const wsB = await openWithCookie(cookieB);
  check("ws A connected", true);
  check("ws B connected", true);

  // ---- invalid live challenge (daily clock) is rejected ----
  wsA.ws.send(JSON.stringify({ t: "challenge", toUsername: B, timeControl: "daily", rated: false, type: "live" }));
  const bad = await waitFor(wsA, (m) => m.t === "error" && /time control/i.test(m.message), 5000, "tc error");
  check("daily clock rejected for live challenge", Boolean(bad));

  // ---- real challenge: A -> B -> accept -> game ----
  wsA.ws.send(JSON.stringify({ t: "challenge", toUsername: B, timeControl: "5+0", rated: false, type: "live" }));
  const ch = await waitFor(wsB, (m) => m.t === "challenge", 8000, "challenge for B");
  check("B receives challenge prompt", ch?.from === A, JSON.stringify(ch));
  wsB.ws.send(JSON.stringify({ t: "respondChallenge", challengeId: ch.id, accept: true }));
  const respA = await waitFor(wsA, (m) => m.t === "challengeResponse" && m.accepted === true, 8000, "response for A");
  const respB = await waitFor(wsB, (m) => m.t === "challengeResponse" && m.accepted, 8000, "response for B");
  check("A told challenge accepted", respA.accepted === true && Boolean(respA.gameId), JSON.stringify(respA));
  check("B told challenge accepted", respB.accepted === true, JSON.stringify(respB));
  const gameId = respA.gameId || respB.gameId;
  check("same game id both sides", Boolean(gameId) && respA.gameId === respB.gameId);

  // ---- decline path (new challenge) ----
  wsA.ws.send(JSON.stringify({ t: "challenge", toUsername: B, timeControl: "3+0", rated: false, type: "live" }));
  const ch2 = await waitFor(wsB, (m) => m.t === "challenge" && m.timeControl === "3+0", 8000, "2nd challenge");
  wsB.ws.send(JSON.stringify({ t: "respondChallenge", challengeId: ch2.id, accept: false }));
  const dec = await waitFor(wsA, (m) => m.t === "challengeResponse" && m.accepted === false, 8000, "decline");
  check("A told challenge declined", Boolean(dec));

  // ---- both subscribe to the game ----
  wsA.ws.send(JSON.stringify({ t: "subscribe", gameId }));
  wsB.ws.send(JSON.stringify({ t: "subscribe", gameId }));
  const stA = await waitFor(wsA, (m) => m.t === "state" && m.gameId === gameId, 8000, "state A");
  const stB = await waitFor(wsB, (m) => m.t === "state" && m.gameId === gameId, 8000, "state B");
  check("A got initial state", stA.fen?.startsWith("rnbqkbnr"));
  check("B got initial state", stB.fen?.startsWith("rnbqkbnr"));
  check("A is white (creator)", stA.youPlay === "w", `youPlay=${stA.youPlay}`);
  check("B is black", stB.youPlay === "b", `youPlay=${stB.youPlay}`);

  // ---- moves: both sides see the same state ----
  wsA.ws.send(JSON.stringify({ t: "move", gameId, from: "e2", to: "e4" }));
  const mvB = await waitFor(wsB, (m) => m.t === "move" && m.gameId === gameId, 8000, "move to B");
  check("B sees A's move", mvB.move?.san === "e4", JSON.stringify(mvB.move));
  wsB.ws.send(JSON.stringify({ t: "move", gameId, from: "e7", to: "e5" }));
  const mvA = await waitFor(wsA, (m) => m.t === "move" && m.move?.san === "e5", 8000, "move to A");
  check("A sees B's move", Boolean(mvA));

  // ---- illegal move rejected with code=illegal ----
  wsA.ws.send(JSON.stringify({ t: "move", gameId, from: "e1", to: "e5" }));
  const ill = await waitFor(wsA, (m) => m.t === "error" && m.code === "illegal", 8000, "illegal");
  check("illegal move rejected", Boolean(ill), JSON.stringify(ill));

  // ---- out-of-turn move rejected (white to move, black tries) ----
  wsB.ws.send(JSON.stringify({ t: "move", gameId, from: "d7", to: "d5" }));
  const oot = await waitFor(wsB, (m) => m.t === "error" && /turn/i.test(m.message || ""), 8000, "turn");
  check("out-of-turn rejected", Boolean(oot), JSON.stringify(oot));

  // ---- chat ----
  wsA.ws.send(JSON.stringify({ t: "chat", gameId, body: "glhf" }));
  const chatB = await waitFor(wsB, (m) => m.t === "chat" && m.gameId === gameId, 8000, "chat");
  check("B receives chat", chatB.body === "glhf" && chatB.from === A, JSON.stringify(chatB));

  // ---- takeback ----
  wsA.ws.send(JSON.stringify({ t: "takeback", gameId }));
  const tb = await waitFor(wsA, (m) => m.t === "state" && m.gameId === gameId && m.moves.length === 0, 8000, "takeback");
  check("takeback rolled the position back to the start", tb.moves.length === 0, `moves=${tb.moves?.length}`);
  // replay one move so the game has history again
  wsA.ws.send(JSON.stringify({ t: "move", gameId, from: "e2", to: "e4" }));
  await waitFor(wsA, (m) => m.t === "move" && m.move?.san === "e4", 8000, "replay");
  await sleep(300);

  // ---- draw offer + accept ----
  wsA.ws.send(JSON.stringify({ t: "draw", gameId, action: "offer" }));
  const dOff = await waitFor(wsB, (m) => m.t === "drawOffered" && m.gameId === gameId, 8000, "draw offered");
  check("B notified of draw offer", Boolean(dOff));
  wsB.ws.send(JSON.stringify({ t: "draw", gameId, action: "accept" }));
  const over = await waitFor(wsA, (m) => m.t === "gameover" && m.gameId === gameId, 8000, "gameover");
  const overB = await waitFor(wsB, (m) => m.t === "gameover" && m.gameId === gameId, 8000, "gameover B");
  check("game ends in draw by agreement", over.result === "1/2-1/2" && over.reason === "agreement", JSON.stringify(over));
  check("both sides receive gameover", Boolean(overB));

  // ---- game over: further moves rejected ----
  wsA.ws.send(JSON.stringify({ t: "move", gameId, from: "d2", to: "d4" }));
  const done = await waitFor(wsA, (m) => m.t === "error" && /over/i.test(m.message || ""), 8000, "over");
  check("moves rejected after game over", Boolean(done));

  // ---- daily game: REST move + WS chat subscription ----
  r = await api(
    "/api/games",
    { method: "POST", body: JSON.stringify({ type: "daily", opponent: B }) },
    cookieA
  );
  check("daily game created", r.json?.ok, JSON.stringify(r.json));
  const dailyId = r.json?.data?.gameId;
  wsA.ws.send(JSON.stringify({ t: "subscribe", gameId: dailyId }));
  wsB.ws.send(JSON.stringify({ t: "subscribe", gameId: dailyId }));
  await waitFor(wsA, (m) => m.t === "state" && m.gameId === dailyId, 8000, "daily state A");
  await waitFor(wsB, (m) => m.t === "state" && m.gameId === dailyId, 8000, "daily state B");
  r = await api(
    `/api/games/${dailyId}/move`,
    { method: "POST", body: JSON.stringify({ from: "d2", to: "d4" }) },
    cookieA
  );
  check("daily REST move accepted", r.json?.ok, JSON.stringify(r.json));
  const dailyGet = await api(`/api/games/${dailyId}`, {}, cookieB);
  check("opponent sees the move via GET", dailyGet.json?.data?.moves?.length === 1, `moves=${dailyGet.json?.data?.moves?.length}`);
  wsB.ws.send(JSON.stringify({ t: "chat", gameId: dailyId, body: "daily hello" }));
  const dChat = await waitFor(wsA, (m) => m.t === "chat" && m.gameId === dailyId, 8000, "daily chat");
  check("daily chat works over WS", dChat.body === "daily hello", JSON.stringify(dChat));

  // ---- profile games list by username ----
  const gamesA = await api(`/api/games?username=${A}&limit=5`, {}, cookieB);
  const listA = gamesA.json?.data?.games ?? [];
  check(
    "profile games by username returns A's games",
    gamesA.json?.ok && listA.length >= 2 && listA.some((g) => g.white.username === A),
    `n=${listA.length}`
  );

  wsA.ws.close();
  wsB.ws.close();
  console.log(failures === 0 ? "\nPASS: ws e2e" : `\nFAIL: ${failures} check(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error("E2E fatal:", err.message);
  process.exit(1);
});
