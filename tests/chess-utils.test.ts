import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import {
  START_FEN,
  getResult,
  legalTargets,
  moveToSan,
  parseUci,
  snapshot,
  uciOf,
} from "../src/lib/chess-utils";

describe("chess utils", () => {
  it("reports checkmate and the winner", () => {
    const chess = new Chess("r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4");
    chess.move("Qxf7#");
    expect(getResult(chess)).toEqual({ winner: "w", reason: "checkmate" });
  });

  it("reports stalemate as a draw", () => {
    const chess = new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
    expect(getResult(chess)).toEqual({ winner: "draw", reason: "stalemate" });
  });

  it("detects check and finds the king square", () => {
    const chess = new Chess("4k3/8/8/8/8/8/4R3/4K3 b - - 0 1");
    const state = snapshot(chess);
    expect(state.inCheck).toBe(true);
    expect(state.checkSquare).toBe("e8");
  });

  it("supports castling, en passant and promotion through chess.js", () => {
    const castle = new Chess("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
    castle.move("O-O");
    expect(castle.get("g1")?.type).toBe("k");
    expect(castle.get("f1")?.type).toBe("r");

    const ep = new Chess("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1");
    ep.move("exd6");
    expect(ep.get("d6")?.type).toBe("p");

    const promo = new Chess("8/P7/8/8/8/8/8/4K2k w - - 0 1");
    promo.move("a8=Q");
    expect(promo.get("a8")?.type).toBe("q");
  });

  it("lists legal targets without duplicate promotion entries", () => {
    const chess = new Chess("8/P7/8/8/8/8/8/4K2k w - - 0 1");
    const targets = legalTargets(chess, "a7");
    expect(targets).toEqual([{ to: "a8", capture: false }]);
  });

  it("parses and formats UCI moves", () => {
    expect(uciOf({ from: "e2", to: "e4" })).toBe("e2e4");
    expect(uciOf({ from: "a7", to: "a8", promotion: "q" })).toBe("a7a8q");
    expect(parseUci("a7a8q")).toEqual({ from: "a7", to: "a8", promotion: "q" });
    expect(parseUci("e2e4")).toEqual({ from: "e2", to: "e4", promotion: undefined });
  });

  it("converts an engine move to SAN", () => {
    expect(moveToSan(START_FEN, "e2e4")).toBe("e4");
    expect(moveToSan(START_FEN, "e2e5")).toBeNull();
  });

  it("keeps the starting position stable", () => {
    const state = snapshot(new Chess(START_FEN));
    expect(state.turn).toBe("w");
    expect(state.result).toBeNull();
    expect(state.history.length).toBe(0);
  });
});
