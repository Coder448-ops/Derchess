"use client";

/**
 * Browser Stockfish client (Web Worker + UCI).
 * All evaluations come from the real engine — nothing is fabricated.
 */

export interface EngineLine {
  depth: number;
  seldepth?: number;
  score: "cp" | "mate";
  value: number;
  pv: string[];
}

export interface AnalysisResult {
  fen: string;
  bestmove: string | null;
  ponder?: string;
  lines: EngineLine[];
  mate: boolean;
}

type Pending = {
  resolve: (line: string) => void;
  predicate: (line: string) => boolean;
};

let worker: Worker | null = null;
let readyPromise: Promise<Worker> | null = null;
const waiters: Pending[] = [];
let latestLines = new Map<number, EngineLine>();
let currentBest = "";
let currentPonder = "";
let startedAt = 0;

const ENGINE_BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

function ensureWorker(): Promise<Worker> {
  if (readyPromise) return readyPromise;
  readyPromise = new Promise((resolve, reject) => {
    try {
      const w = new Worker(`${ENGINE_BASE}/engine/stockfish-19-lite-single.js`);
      worker = w;
      w.onmessage = (ev: MessageEvent) => {
        const line = String(ev.data ?? "");
        handleLine(line);
      };
      w.onerror = (err) => {
        console.error("[engine] worker error", err);
        worker = null;
        readyPromise = null;
        waiters.length = 0;
        reject(new Error("Engine failed to start"));
      };
      // boot sequence
      const boot: string[] = ["uci"];
      let i = 0;
      const sendNext = () => {
        if (i >= boot.length) {
          resolve(w);
          return;
        }
        w.postMessage(boot[i++]);
      };
      const onBoot = (line: string) => {
        if (line.includes("uciok")) {
          w.postMessage("isready");
        }
        if (line.includes("readyok")) {
          w.removeEventListener("message", onBoot as never);
          resolve(w);
        }
      };
      w.addEventListener("message", onBoot as never);
      sendNext();
      // safety timeout
      setTimeout(() => resolve(w), 8000);
    } catch (err) {
      reject(err);
    }
  });
  return readyPromise;
}

function handleLine(line: string): void {
  // wake waiters whose predicate matches
  for (let i = waiters.length - 1; i >= 0; i--) {
    if (waiters[i].predicate(line)) {
      const w = waiters[i];
      waiters.splice(i, 1);
      w.resolve(line);
    }
  }
  if (line.startsWith("info ") && /\bdepth \d+/.test(line)) {
    const depth = parseInt(/depth (\d+)/.exec(line)?.[1] ?? "0", 10);
    const scoreM = /score (cp|mate) (-?\d+)/.exec(line);
    const pvM = / pv (.+)$/.exec(line);
    if (scoreM) {
      const entry: EngineLine = {
        depth,
        score: scoreM[1] as "cp" | "mate",
        value: parseInt(scoreM[2], 10),
        pv: pvM ? pvM[1].trim().split(/\s+/) : [],
      };
      const multipvM = / multipv (\d+)/.exec(line);
      const key = multipvM ? parseInt(multipvM[1], 10) : 1;
      const prev = latestLines.get(key);
      if (!prev || prev.depth <= depth) latestLines.set(key, entry);
    }
  }
  if (line.startsWith("bestmove")) {
    const m = /bestmove (\S+)/.exec(line);
    currentBest = m?.[1] ?? "";
    const p = /ponder (\S+)/.exec(line);
    currentPonder = p?.[1] ?? "";
  }
}

function waitFor(predicate: (line: string) => boolean, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let wrapped: (line: string) => void;
    const timer = setTimeout(() => {
      const idx = waiters.findIndex((w) => w.resolve === wrapped);
      if (idx >= 0) waiters.splice(idx, 1);
      reject(new Error("Engine timeout"));
    }, timeoutMs);
    wrapped = (line: string) => {
      clearTimeout(timer);
      resolve(line);
    };
    waiters.push({ predicate, resolve: wrapped });
  });
}

export interface AnalyzeOptions {
  fen: string;
  depth?: number;
  movetime?: number;
  multiPv?: number;
}

/** Run a search and return structured results. */
export async function analyze(opts: AnalyzeOptions): Promise<AnalysisResult> {
  const w = await ensureWorker();
  latestLines = new Map();
  currentBest = "";
  currentPonder = "";
  startedAt = Date.now();
  w.postMessage(`setoption name MultiPV value ${Math.max(1, Math.min(5, opts.multiPv ?? 1))}`);
  w.postMessage("ucinewgame");
  w.postMessage("isready");
  await waitFor((l) => l.includes("readyok"), 5000);
  w.postMessage(`position fen ${opts.fen}`);
  const go =
    opts.movetime != null
      ? `go movetime ${opts.movetime}`
      : `go depth ${opts.depth ?? 14}`;
  w.postMessage(go);
  const timeout = (opts.movetime ?? 0) + (opts.depth ?? 14) * 400 + 8000;
  await waitFor((l) => l.startsWith("bestmove"), Math.max(10_000, timeout));
  const lines = [...latestLines.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  return {
    fen: opts.fen,
    bestmove: currentBest || null,
    ponder: currentPonder || undefined,
    lines,
    mate: lines.some((l) => l.score === "mate"),
  };
}

/** Get a quick best move (used for local computer play fallbacks). */
export async function bestMove(fen: string, movetime = 400): Promise<string | null> {
  const res = await analyze({ fen, movetime, multiPv: 1 });
  return res.bestmove;
}

export async function stopEngine(): Promise<void> {
  if (worker) {
    try {
      worker.postMessage("quit");
      worker.terminate();
    } catch {
      /* ignore */
    }
    worker = null;
    readyPromise = null;
  }
  waiters.length = 0;
}

void worker;
void startedAt;
