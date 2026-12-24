import { fallbackMove, type Difficulty } from "./fallback-engine";

export type { Difficulty };

export const DIFFICULTIES: Record<
  Difficulty,
  { label: string; blurb: string; skill: number; movetime: number }
> = {
  easy: { label: "Easy", blurb: "Casual", skill: 1, movetime: 250 },
  medium: { label: "Medium", blurb: "Balanced", skill: 8, movetime: 650 },
  hard: { label: "Hard", blurb: "Strong", skill: 16, movetime: 1300 },
};

export interface EngineLine {
  move: string;
  score?: number;
  mate?: number;
  pv?: string[];
  source: "engine" | "fallback";
}

interface ActiveRequest {
  timer: number;
  resolve: (reply: EngineLine) => void;
  reject: (err: Error) => void;
  best?: string;
  score?: number;
  mate?: number | undefined;
  pv?: string[];
}

function engineBase(): string {
  const env = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
  const raw = env?.BASE_URL ?? "/";
  return raw.endsWith("/") ? raw : `${raw}/`;
}

function extractText(data: unknown): string {
  if (typeof data === "string") return data;
  if (data && typeof data === "object" && "data" in data) {
    const inner = (data as { data?: unknown }).data;
    if (typeof inner === "string") return inner;
  }
  return "";
}

class StockfishEngine {
  private worker: Worker | null = null;
  private startPromise: Promise<void> | null = null;
  private ready = false;
  private broken = false;
  private active: ActiveRequest | null = null;
  private skipNextBestmove = false;

  private handleLine(line: string): void {
    if (line.startsWith("bestmove")) {
      if (this.skipNextBestmove) {
        this.skipNextBestmove = false;
        return;
      }
      const request = this.active;
      if (!request) return;
      const match = line.match(/^bestmove\s+(\S+)/);
      const best = match?.[1];
      const reply: EngineLine = {
        move: best && best !== "(none)" ? best : "",
        score: request.score,
        mate: request.mate,
        pv: request.pv,
        source: "engine",
      };
      this.finish(reply);
      return;
    }
    const request = this.active;
    if (!request || !line.startsWith("info ")) return;
    const scoreMatch = line.match(/\bscore (cp|mate) (-?\d+)\b/);
    if (scoreMatch) {
      if (scoreMatch[1] === "cp") {
        request.score = Number(scoreMatch[2]);
        request.mate = undefined;
      } else {
        request.mate = Number(scoreMatch[2]);
        request.score = undefined;
      }
    }
    const pvMatch = line.match(/\bpv (.+)$/);
    if (pvMatch) request.pv = pvMatch[1].trim().split(/\s+/);
  }

  private finish(reply: EngineLine): void {
    const request = this.active;
    if (!request) return;
    window.clearTimeout(request.timer);
    this.active = null;
    request.resolve(reply);
  }

  private failActive(error: Error): void {
    const request = this.active;
    if (!request) return;
    window.clearTimeout(request.timer);
    this.active = null;
    request.reject(error);
  }

  private destroy(permanent = false): void {
    try {
      this.worker?.terminate();
    } catch {
      // ignore
    }
    this.worker = null;
    this.ready = false;
    this.startPromise = null;
    this.skipNextBestmove = false;
    if (permanent) this.broken = true;
    this.failActive(new Error("Engine stopped"));
  }

  private ensureStarted(): Promise<void> {
    if (this.broken) return Promise.reject(new Error("Engine unavailable"));
    if (this.ready && this.worker) return Promise.resolve();
    if (this.startPromise) return this.startPromise;

    const promise = new Promise<void>((resolve, reject) => {
      let worker: Worker;
      try {
        worker = new Worker(`${engineBase()}engine/stockfish-19-lite-single.js`);
      } catch (error) {
        reject(error instanceof Error ? error : new Error("Worker failed"));
        return;
      }
      this.worker = worker;

      let settled = false;
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        this.destroy(true);
        reject(new Error("Engine start timed out"));
      }, 15000);

      worker.onerror = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        this.destroy(true);
        reject(new Error("Engine failed to load"));
      };

      worker.onmessage = (event: MessageEvent) => {
        const raw = extractText(event.data);
        for (const chunk of raw.split("\n")) {
          const line = chunk.trim();
          if (!line) continue;
          if (line === "uciok") {
            if (settled) continue;
            settled = true;
            window.clearTimeout(timer);
            this.ready = true;
            resolve();
            continue;
          }
          if (line.startsWith("readyok")) continue;
          this.handleLine(line);
        }
      };

      try {
        worker.postMessage("uci");
      } catch {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          this.destroy(true);
          reject(new Error("Engine could not start"));
        }
      }
    });

    this.startPromise = promise;
    promise.catch(() => {
      if (this.startPromise === promise) this.startPromise = null;
    });
    return promise;
  }

  private cancelActive(): void {
    const request = this.active;
    if (!request) return;
    window.clearTimeout(request.timer);
    this.active = null;
    this.skipNextBestmove = true;
    request.reject(new Error("cancelled"));
    try {
      this.worker?.postMessage("stop");
    } catch {
      // ignore
    }
  }

  async warmup(): Promise<boolean> {
    try {
      await this.ensureStarted();
      return true;
    } catch {
      this.broken = true;
      return false;
    }
  }

  async search(
    fen: string,
    options: { skill: number; movetime: number; timeoutMs?: number },
  ): Promise<EngineLine> {
    await this.ensureStarted();
    this.cancelActive();
    const worker = this.worker;
    if (!worker) throw new Error("Engine not ready");

    return new Promise<EngineLine>((resolve, reject) => {
      const timer = window.setTimeout(
        () => {
          if (this.active?.timer !== timer) return;
          this.destroy();
          reject(new Error("Engine timed out"));
        },
        options.movetime + (options.timeoutMs ?? 12000),
      );
      this.active = { timer, resolve, reject };
      try {
        worker.postMessage(`setoption name Skill Level value ${options.skill}`);
        worker.postMessage(`position fen ${fen}`);
        worker.postMessage(`go movetime ${options.movetime}`);
      } catch {
        this.failActive(new Error("Engine send failed"));
      }
    });
  }

  stop(): void {
    this.cancelActive();
  }
}

const engine = new StockfishEngine();

/** Prepare the engine in the background. Returns false when it cannot start. */
export function warmupEngine(): Promise<boolean> {
  return engine.warmup();
}

export function stopEngine(): void {
  engine.stop();
}

/** Ask the engine for a move. Falls back to the built-in JS engine when needed. */
export async function bestMove(fen: string, difficulty: Difficulty): Promise<EngineLine> {
  const settings = DIFFICULTIES[difficulty];
  try {
    const reply = await engine.search(fen, {
      skill: settings.skill,
      movetime: settings.movetime,
    });
    if (reply.move) return reply;
    throw new Error("No move");
  } catch {
    return { move: fallbackMove(fen, difficulty), source: "fallback" };
  }
}

/** Evaluate a position for the analysis board. Returns null if the engine is unavailable. */
export async function analysePosition(fen: string): Promise<EngineLine | null> {
  try {
    const reply = await engine.search(fen, {
      skill: 20,
      movetime: 700,
      timeoutMs: 9000,
    });
    return reply.move ? reply : null;
  } catch {
    return null;
  }
}
