import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { PUZZLES, getNextPuzzleId } from "../src/lib/puzzles";
import { materialFor } from "../src/lib/chess-utils";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

function sideNotToMoveInCheck(fen: string): boolean {
  const parts = fen.split(" ");
  parts[1] = parts[1] === "w" ? "b" : "w";
  return new Chess(parts.join(" ")).inCheck();
}

describe("puzzles", () => {
  it("has unique ids and a valid next pointer", () => {
    const ids = PUZZLES.map((puzzle) => puzzle.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(ids).toContain(getNextPuzzleId(id));
    }
  });

  for (const puzzle of PUZZLES) {
    it(`"${puzzle.id}" starts from a legal position`, () => {
      const chess = new Chess(puzzle.fen);
      expect(sideNotToMoveInCheck(puzzle.fen)).toBe(false);
      expect(chess.moves().length).toBeGreaterThan(0);
      expect(puzzle.orientation).toBe(chess.turn());
      expect(puzzle.line.length).toBeGreaterThan(0);
    });

    it(`"${puzzle.id}" has a legal solution line`, () => {
      const chess = new Chess(puzzle.fen);
      for (const san of puzzle.line) {
        expect(() => chess.move(san)).not.toThrow();
      }

      if (puzzle.kind === "mate") {
        expect(chess.isCheckmate()).toBe(true);
        // Mate puzzles end with the player's move.
        expect(puzzle.line.length % 2).toBe(1);
      } else {
        // Tactic puzzles must win material or promote.
        const before = new Chess(puzzle.fen);
        const beforeDiff = materialFor(before.board(), "w") - materialFor(before.board(), "b");
        const afterDiff = materialFor(chess.board(), "w") - materialFor(chess.board(), "b");
        expect(afterDiff - beforeDiff).toBeGreaterThanOrEqual(3);
      }
    });
  }

  it("every puzzle has a hint and a goal", () => {
    for (const puzzle of PUZZLES) {
      expect(puzzle.hint.length).toBeGreaterThan(10);
      expect(puzzle.goal.length).toBeGreaterThan(3);
      expect(START).toBeTruthy();
    }
  });
});
