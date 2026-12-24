import { describe, it, expect, beforeAll } from "vitest";
import puzzles from "../data/puzzles.cache.json";
import { installStaticApi } from "@/lib/static-mode";

/**
 * The GitHub Pages static edition emulates REST endpoints in the browser.
 * These checks run the same handlers through the patched window.fetch.
 */
const store = new Map<string, string>();
let apiFetch: (path: string, init?: RequestInit) => Promise<Record<string, unknown>>;

beforeAll(() => {
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
    },
    location: { href: "https://coder448-ops.github.io/Derchess/" },
    fetch: async () => new Response("original"),
  };
  installStaticApi();
  apiFetch = async (path, init) => {
    const res = await (globalThis as unknown as { window: { fetch: typeof fetch } }).window.fetch(
      path,
      init
    );
    return (await res.json()) as Record<string, unknown>;
  };
});

describe("static edition API shim", () => {
  it("returns a local guest user", async () => {
    const me = await apiFetch("/api/me");
    expect(me.ok).toBe(true);
    const user = (me.data as { user: { username: string } }).user;
    expect(user.username).toBe("guest");
  });

  it("serves puzzles and validates a solution locally", async () => {
    const next = await apiFetch("/api/puzzles/next");
    expect(next.ok).toBe(true);
    const puzzle = next.data as { id: string; fen: string };
    expect(puzzle.id).toMatch(/^pz_/);
    const raw = puzzles.find((p) => p.fen === puzzle.fen)!;
    const attempt = await apiFetch("/api/puzzles/attempt", {
      method: "POST",
      body: JSON.stringify({ puzzleId: puzzle.id, moves: raw.solution, hintsUsed: 0 }),
    });
    expect(attempt.ok).toBe(true);
    const d = attempt.data as { status: string; solved: boolean; rating: number };
    expect(d.status).toBe("solved");
    expect(d.solved).toBe(true);
    expect(d.rating).toBeGreaterThan(0);
    const stats = await apiFetch("/api/puzzles/stats");
    expect((stats.data as { solved: number }).solved).toBeGreaterThanOrEqual(1);
  });

  it("serves lessons and saves local progress", async () => {
    const list = await apiFetch("/api/lessons");
    const lessons = (list.data as { lessons: Array<{ slug: string }> }).lessons;
    expect(lessons.length).toBeGreaterThan(10);
    const detail = await apiFetch("/api/lessons/meet-the-board");
    expect((detail.data as { lesson: { content: unknown[] } }).lesson.content.length).toBeGreaterThan(0);
    const saved = await apiFetch("/api/lessons", {
      method: "POST",
      body: JSON.stringify({ slug: "meet-the-board", stepIndex: 99, completed: true }),
    });
    expect(saved.ok).toBe(true);
    const again = await apiFetch("/api/lessons/meet-the-board");
    expect((again.data as { progress: { completed: number } }).progress.completed).toBe(1);
  });

  it("searches openings with UCI moves", async () => {
    const res = await apiFetch("/api/openings?q=ruy");
    const openings = (res.data as { openings: Array<{ name: string; movesUci: string[] }> }).openings;
    expect(openings.length).toBeGreaterThan(0);
    expect(openings.every((o) => o.movesUci.length > 0)).toBe(true);
    const detail = await apiFetch("/api/openings/C60");
    expect((detail.data as { opening: { movesUci: string[] } }).opening.movesUci.length).toBe(5);
  });

  it("runs the rule-based coach on analysis payloads", async () => {
    const res = await apiFetch("/api/coach", {
      method: "POST",
      body: JSON.stringify({
        plies: [
          { san: "e4", fen: "start", cpBefore: 20, cpAfter: 0, bestUci: "e2e4", bestSan: "e4", cpLoss: 20 },
          { san: "Qh4", fen: "x", cpBefore: 0, cpAfter: 400, bestUci: "e7e5", bestSan: "e5", cpLoss: 400 },
        ],
        playerColor: "b",
      }),
    });
    expect(res.ok).toBe(true);
    const d = res.data as { summary: string; weaknesses: string[] };
    expect(d.summary).toMatch(/accuracy/);
    expect(d.summary).not.toMatch(/NaN/);
    expect(d.weaknesses.length).toBeGreaterThan(0);
  });
});
