import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { fallbackMove } from "../src/lib/fallback-engine";

function isLegal(fen: string, uci: string): boolean {
  if (!uci) return false;
  const chess = new Chess(fen);
  try {
    chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4] as "q" | "r" | "b" | "n" | undefined,
    });
    return true;
  } catch {
    return false;
  }
}

describe("built-in fallback engine", () => {
  it("returns a legal move from the starting position", () => {
    const fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    const move = fallbackMove(fen, "hard");
    expect(isLegal(fen, move)).toBe(true);
  });

  it("takes a free queen", () => {
    const fen = "4k3/8/8/3q4/8/8/3Q4/4K3 w - - 0 1";
    expect(fallbackMove(fen, "hard")).toBe("d2d5");
  });

  it("finds a mate in one", () => {
    const fen = "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1";
    expect(fallbackMove(fen, "hard")).toBe("a1a8");
  });

  it("returns an empty string when there are no legal moves", () => {
    const fen = "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1";
    expect(fallbackMove(fen, "medium")).toBe("");
  });

  it("always returns a legal move at every difficulty", () => {
    const fen = "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";
    for (const level of ["easy", "medium", "hard"] as const) {
      for (let i = 0; i < 5; i++) {
        expect(isLegal(fen, fallbackMove(fen, level))).toBe(true);
      }
    }
  });
});
