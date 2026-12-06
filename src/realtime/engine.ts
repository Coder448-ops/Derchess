/**
 * Server-side Stockfish (stockfish.js WASM) wrapper for computer opponents.
 * One engine instance shared across bot games; commands are serialized.
 */
import path from "node:path";

interface EngineHandle {
  processCommand(cmd: string): void;
  listener?: (line: string) => void;
  terminate?: () => void;
}

type Job = {
  cmd: string;
  resolve: () => void;
};

let enginePromise: Promise<EngineHandle> | null = null;
const queue: Job[] = [];
let pumping = false;
const listeners: Array<(line: string) => void> = [];

async function createEngine(): Promise<EngineHandle> {
  // stockfish package: single-threaded lite build with embedded net (no COOP/COEP needed).
  const pkgPath = require.resolve("stockfish/package.json");
  const enginePath = path.join(
    path.dirname(pkgPath),
    "bin",
    `stockfish-${require(pkgPath).buildVersion}-lite-single.js`
  );
  const factory = require(enginePath) as () => EngineHandle;
  const engine = factory();
  engine.listener = (line: string) => {
    // snapshot: listeners may splice themselves (or others) while iterating
    for (const fn of [...listeners]) {
      try {
        fn(line);
      } catch (err) {
        console.error("[engine] listener error:", err);
      }
    }
    pump();
  };
  // wait until ready — send isready exactly once (glued output must not re-trigger it)
  await new Promise<void>((resolve) => {
    let settled = false;
    let askedReady = false;
    const finishBoot = () => {
      if (settled) return;
      settled = true;
      const i = listeners.indexOf(onLine);
      if (i >= 0) listeners.splice(i, 1);
      resolve();
    };
    const onLine = (line: string) => {
      if (settled) return;
      if (!askedReady && /uciok/.test(line)) {
        askedReady = true;
        engine.processCommand("isready");
      }
      if (/readyok/.test(line)) finishBoot();
    };
    listeners.push(onLine);
    engine.processCommand("uci");
    setTimeout(finishBoot, 10000);
  });
  return engine;
}

function pump(): void {
  if (pumping || !current) return;
  const job = queue.shift();
  if (!job) return;
  pumping = true;

  const finish = (remove?: (line: string) => void) => {
    if (remove) {
      const i = listeners.indexOf(remove);
      if (i >= 0) listeners.splice(i, 1);
    }
    pumping = false;
    try {
      job.resolve();
    } catch (err) {
      console.error("[engine] job resolve error:", err);
    }
    pump();
  };

  if (/^go\b/.test(job.cmd)) {
    const onLine = (line: string) => {
      if (/(^|\s)bestmove\s/.test(line)) finish(onLine);
    };
    listeners.push(onLine);
    current.processCommand(job.cmd);
  } else {
    current.processCommand(job.cmd);
    setImmediate(() => finish());
  }
}

let current: EngineHandle | null = null;

async function getEngine(): Promise<EngineHandle> {
  if (!enginePromise) {
    enginePromise = createEngine().then((e) => {
      current = e;
      return e;
    });
  }
  return enginePromise;
}

/** Send a UCI command; resolves when the engine has consumed it. */
export async function uci(cmd: string): Promise<void> {
  const e = await getEngine();
  return new Promise<void>((resolve) => {
    queue.push({ cmd, resolve });
    if (!pumping) pump();
    void e;
  });
}

/** Run a full `go ...` search and return the bestmove line. */
export async function search(goCmd: string, timeoutMs = 15000): Promise<string> {
  const e = await getEngine();
  return new Promise<string>((resolve, reject) => {
    let best = "";
    const onLine = (line: string) => {
      if (/(^|\s)bestmove\s/.test(line)) {
        cleanup();
        // extract just the bestmove portion if the chunk is glued
        const m = /bestmove\s+(\S+)(?:\s+ponder\s+(\S+))?/.exec(line);
        resolve(m ? `bestmove ${m[1]}${m[2] ? ` ponder ${m[2]}` : ""}` : line);
      } else if (/info .*score (cp|mate)/.test(line)) {
        best = line;
      }
    };
    const timer = setTimeout(() => {
      cleanup();
      e.processCommand("stop");
      resolve("bestmove (stopped)");
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      const i = listeners.indexOf(onLine);
      if (i >= 0) listeners.splice(i, 1);
    };
    listeners.push(onLine);
    queue.push({
      cmd: goCmd,
      resolve: () => {
        /* go dispatched; bestmove listener handles completion */
      },
    });
    if (!pumping) pump();
  });
}

export interface BotLevel {
  level: number;
  skill: number;
  movetime: number;
  label: string;
}

export const BOT_LEVELS: BotLevel[] = [
  { level: 1, skill: 0, movetime: 250, label: "Beginner" },
  { level: 2, skill: 5, movetime: 350, label: "Casual" },
  { level: 3, skill: 9, movetime: 450, label: "Intermediate" },
  { level: 4, skill: 13, movetime: 600, label: "Advanced" },
  { level: 5, skill: 16, movetime: 800, label: "Expert" },
  { level: 6, skill: 20, movetime: 1100, label: "Master" },
];

/** Pick a bot move for the given FEN. Returns UCI move string like "e2e4" or "e7e8q". */
export async function chooseBotMove(
  fen: string,
  level: number,
  opts: { randomOpening?: boolean } = {}
): Promise<string | null> {
  const lv = BOT_LEVELS.find((l) => l.level === level) ?? BOT_LEVELS[2];
  await getEngine();
  await uci(`setoption name Skill Level value ${lv.skill}`);
  await uci(`position fen ${fen}`);
  if (opts.randomOpening) {
    // Low levels occasionally deviate with a random legal move early on.
    const shouldRandom = Math.random() < (lv.level <= 2 ? 0.35 : lv.level <= 4 ? 0.15 : 0.05);
    if (shouldRandom) {
      const { Chess } = await import("chess.js");
      const c = new Chess(fen);
      const moves = c.moves({ verbose: true });
      if (moves.length > 0) {
        const m = moves[Math.floor(Math.random() * moves.length)];
        return `${m.from}${m.to}${m.promotion ?? ""}`;
      }
    }
  }
  const line = await search(`go movetime ${lv.movetime}`, lv.movetime + 8000);
  const m = line.match(/bestmove\s+(\S+)/);
  if (!m) return null;
  const mv = m[1];
  if (mv === "(none)" || mv === "0000" || mv === "(stopped)" || mv === "(null)") return null;
  return mv;
}

export async function shutdownEngine(): Promise<void> {
  if (current) {
    try {
      current.processCommand("quit");
      current.terminate?.();
    } catch {
      /* ignore */
    }
    current = null;
    enginePromise = null;
  }
}
