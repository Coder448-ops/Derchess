import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import { LESSONS } from "@/lib/learn/content";

describe("lesson content", () => {
  it("has lessons across difficulty levels", () => {
    const levels = new Set(LESSONS.map((l) => l.level));
    expect(levels.has("beginner")).toBe(true);
    expect(levels.has("intermediate")).toBe(true);
    expect(levels.has("advanced")).toBe(true);
  });

  it("every lesson has at least 3 steps", () => {
    for (const l of LESSONS) {
      expect(l.steps.length, l.slug).toBeGreaterThanOrEqual(3);
    }
  });

  it("every quiz has a valid correct index and options", () => {
    for (const l of LESSONS) {
      for (const [i, s] of l.steps.entries()) {
        if (s.type === "quiz") {
          expect(s.options.length, `${l.slug}#${i}`).toBeGreaterThanOrEqual(2);
          expect(s.correct, `${l.slug}#${i}`).toBeGreaterThanOrEqual(0);
          expect(s.correct, `${l.slug}#${i}`).toBeLessThan(s.options.length);
          expect(s.explain.length, `${l.slug}#${i}`).toBeGreaterThan(5);
        }
      }
    }
  });

  it("every play step has a valid FEN and legal expected moves", () => {
    for (const l of LESSONS) {
      for (const [i, s] of l.steps.entries()) {
        if (s.type === "play") {
          const ctx = `${l.slug}#${i}`;
          expect(s.expected.length, ctx).toBeGreaterThanOrEqual(1);
          const c = new Chess(s.fen);
          for (const u of s.expected) {
            const m = c.move({
              from: u.slice(0, 2),
              to: u.slice(2, 4),
              promotion: u.slice(4) || undefined,
            });
            expect(m, `${ctx} move ${u}`).toBeTruthy();
          }
        }
      }
    }
  });

  it("every explain step has text", () => {
    for (const l of LESSONS) {
      for (const [i, s] of l.steps.entries()) {
        if (s.type === "explain") {
          expect(s.text.length, `${l.slug}#${i}`).toBeGreaterThan(20);
        }
      }
    }
  });

  it("slugs are unique", () => {
    const slugs = LESSONS.map((l) => l.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});
