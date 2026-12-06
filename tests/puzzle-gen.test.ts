import { describe, it, expect } from "vitest";
import { generatePuzzles } from "@/lib/puzzles/generator";
import { Chess } from "chess.js";

describe("puzzle generator", () => {
  it("discovers validated tactics within a time budget", () => {
    const t0 = Date.now();
    const puzzles = generatePuzzles({ seed: 42, targetCount: 60, maxCandidates: 400 });
    const ms = Date.now() - t0;
    console.log(`generated ${puzzles.length} puzzles in ${ms}ms`);
    expect(puzzles.length).toBeGreaterThanOrEqual(30);
    expect(ms).toBeLessThan(120_000);

    const themes: Record<string, number> = {};
    for (const p of puzzles) themes[p.theme] = (themes[p.theme] ?? 0) + 1;
    console.log("themes:", themes);

    // every puzzle must be playable and its main line legal
    for (const p of puzzles) {
      const c = new Chess(p.fen);
      expect(c.isGameOver()).toBe(false);
      for (const uci of p.solution) {
        const move = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined });
        expect(move).toBeTruthy();
      }
      // first solution move must be in alternatives
      expect(p.alternatives.some((a) => a.first === p.solution[0])).toBe(true);
      expect(p.alternatives.length).toBeGreaterThanOrEqual(1);
      expect(["beginner", "intermediate", "advanced"]).toContain(p.difficulty);
      expect(p.rating).toBeGreaterThanOrEqual(800);
    }
  });
});
