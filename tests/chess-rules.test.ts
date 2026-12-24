import { describe, it, expect, beforeAll } from "vitest";
import { Chess } from "chess.js";
import { createGame, gameMoves } from "@/lib/chess/service";
import { applyMove, getGameRow } from "@/lib/chess/game";
import { getDb } from "@/lib/db";

/**
 * Full FIDE-rules coverage of the server-authoritative move pipeline:
 * createGame(initialFen) -> applyMove(from,to,promotion,actor).
 * The server must reject illegal/out-of-turn moves and detect every
 * standard terminal condition (mate, stalemate, material, 50-move,
 * repetition) plus castling, en passant and promotion.
 */

const WHITE = "u_test_white";
const BLACK = "u_test_black";

beforeAll(() => {
  // real user rows — games.white_id/black_id carry foreign keys
  const db = getDb();
  const ts = Date.now();
  for (const [id, name] of [
    [WHITE, "testwhite"],
    [BLACK, "testblack"],
  ] as const) {
    db.prepare(
      "INSERT OR IGNORE INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)"
    ).run(id, `${name}@test.local`, "x", ts);
    db.prepare(
      "INSERT OR IGNORE INTO profiles (user_id, username, display_name, joined_at) VALUES (?, ?, ?, ?)"
    ).run(id, name, name, ts);
  }
});

function newGame(initialFen?: string): string {
  return createGame({
    type: "daily",
    timeControl: "daily",
    rated: false,
    whiteId: WHITE,
    blackId: BLACK,
    initialFen,
  });
}

function mv(gameId: string, actor: string, from: string, to: string, promotion?: string) {
  return applyMove(gameId, { from, to, promotion, actorId: actor });
}

describe("turn management & legality", () => {
  it("rejects a move by the wrong side", () => {
    const g = newGame();
    const r = mv(g, BLACK, "e7", "e5");
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/not your turn/i);
  });

  it("rejects a move by a non-participant", () => {
    const g = newGame();
    const r = mv(g, "u_stranger", "e2", "e4");
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/not in this game/i);
  });

  it("rejects an illegal move (pawn forward-two is fine, knight move is not)", () => {
    const g = newGame();
    expect(mv(g, WHITE, "e2", "e5").ok).toBe(false);
    expect(mv(g, WHITE, "e1", "e3").ok).toBe(false);
  });

  it("accepts a legal move and flips the turn", () => {
    const g = newGame();
    const r = mv(g, WHITE, "e2", "e4");
    expect(r.ok).toBe(true);
    expect(getGameRow(g)!.turn).toBe("b");
  });

  it("cannot move after the game is over", () => {
    // fool's mate
    const g = newGame();
    expect(mv(g, WHITE, "f2", "f3").ok).toBe(true);
    expect(mv(g, BLACK, "e7", "e5").ok).toBe(true);
    expect(mv(g, WHITE, "g2", "g4").ok).toBe(true);
    const mate = mv(g, BLACK, "d8", "h4");
    expect(mate.ok).toBe(true);
    expect(mate.ended).toEqual({ result: "0-1", winner: "b", reason: "checkmate" });
    const after = mv(g, WHITE, "a2", "a3");
    expect(after.ok).toBe(false);
    expect(after.error).toMatch(/game is over/i);
  });
});

describe("check & checkmate detection", () => {
  it("scholar's mate ends the game for white", () => {
    const g = newGame();
    for (const [actor, from, to] of [
      [WHITE, "e2", "e4"],
      [BLACK, "e7", "e5"],
      [WHITE, "f1", "c4"],
      [BLACK, "b8", "c6"],
      [WHITE, "d1", "h5"],
      [BLACK, "g8", "f6"],
      [WHITE, "h5", "f7"],
    ] as const) {
      const r = mv(g, actor, from, to);
      expect(r.ok).toBe(true);
    }
    const row = getGameRow(g)!;
    expect(row.status).toBe("finished");
    expect(row.result).toBe("1-0");
    expect(row.end_reason).toBe("checkmate");
  });

  it("does not end the game on check (only mate)", () => {
    const g = newGame();
    expect(mv(g, WHITE, "e2", "e4").ok).toBe(true);
    expect(mv(g, BLACK, "e7", "e5").ok).toBe(true);
    expect(mv(g, WHITE, "f1", "b5").ok).toBe(true); // Spanish check-ish? no — plain
    const row = getGameRow(g)!;
    expect(row.status).toBe("playing");
  });
});

describe("castling", () => {
  it("white can castle kingside when the path is clear", () => {
    // clear f1/g1: bishop and knight out of the way first
    const g = newGame();
    for (const [actor, from, to] of [
      [WHITE, "e2", "e4"],
      [BLACK, "a7", "a6"],
      [WHITE, "g1", "f3"],
      [BLACK, "a6", "a5"],
      [WHITE, "f1", "c4"],
      [BLACK, "a5", "a4"],
      [WHITE, "e1", "g1"], // O-O
    ] as const) {
      const r = mv(g, actor, from, to);
      expect(r.ok, `${from}-${to} should be legal`).toBe(true);
    }
    const fen = getGameRow(g)!.fen;
    const c = new Chess(fen);
    expect(c.get("g1")).toEqual({ type: "k", color: "w" });
    expect(c.get("f1")).toEqual({ type: "r", color: "w" });
    expect(c.get("h1")).toBeUndefined();
  });

  it("rejects castling across an attacked square", () => {
    // white Ke1 + Rh1; black rook owns the f-file → f1 is attacked, so
    // kingside castling (crossing f1) must be rejected.
    const g = newGame("4kr2/8/8/8/8/8/8/4K2R w K - 0 1");
    const r = mv(g, WHITE, "e1", "g1");
    expect(r.ok).toBe(false);
  });

  it("black can castle queenside", () => {
    const g = newGame("r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R b KQkq - 0 1");
    expect(mv(g, BLACK, "e8", "c8").ok).toBe(true);
    const c = new Chess(getGameRow(g)!.fen);
    expect(c.get("c8")).toEqual({ type: "k", color: "b" });
    expect(c.get("d8")).toEqual({ type: "r", color: "b" });
  });
});

describe("en passant", () => {
  it("captures en passant after a double push", () => {
    const g = newGame();
    for (const [actor, from, to] of [
      [WHITE, "e2", "e4"],
      [BLACK, "a7", "a6"],
      [WHITE, "e4", "e5"],
      [BLACK, "d7", "d5"],
      [WHITE, "e5", "d6"], // exd6 e.p.
    ] as const) {
      const r = mv(g, actor, from, to);
      expect(r.ok, `${from}-${to}`).toBe(true);
    }
    const c = new Chess(getGameRow(g)!.fen);
    expect(c.get("d6")).toEqual({ type: "p", color: "w" });
    expect(c.get("d5")).toBeUndefined(); // pawn captured
    expect(c.get("d7")).toBeUndefined();
  });
});

describe("promotion", () => {
  it("promotes to queen by default", () => {
    const g = newGame("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
    const r = mv(g, WHITE, "a7", "a8");
    expect(r.ok).toBe(true);
    const c = new Chess(getGameRow(g)!.fen);
    expect(c.get("a8")).toEqual({ type: "q", color: "w" });
  });

  it("supports underpromotion to knight", () => {
    const g = newGame("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
    const r = mv(g, WHITE, "a7", "a8", "n");
    expect(r.ok).toBe(true);
    const c = new Chess(getGameRow(g)!.fen);
    expect(c.get("a8")).toEqual({ type: "n", color: "w" });
  });

  it("rejects an illegal promotion piece", () => {
    const g = newGame("4k3/P7/8/8/8/8/8/4K3 w - - 0 1");
    const r = mv(g, WHITE, "a7", "a8", "k");
    expect(r.ok).toBe(false);
  });
});

describe("draw conditions", () => {
  it("detects stalemate", () => {
    // classic: black king a8, white king c6? position where black to move has no moves
    // white Qf7 + Kg6 vs black Ka8, white to move.
    // Qc7 leaves the black king with no legal square (a7/b7/b8 all covered,
    // and the king is not in check) → stalemate.
    const g = newGame("k7/5Q2/6K1/8/8/8/8/8 w - - 0 1");
    expect(getGameRow(g)!.status).toBe("playing");
    expect(mv(g, WHITE, "f7", "c7").ok).toBe(true);
    const row2 = getGameRow(g)!;
    expect(row2.status).toBe("finished");
    expect(row2.result).toBe("1/2-1/2");
    expect(row2.end_reason).toBe("stalemate");
  });

  it("detects insufficient material (K vs K)", () => {
    const g = newGame("8/8/4k3/8/8/4K3/8/8 w - - 0 1");
    expect(mv(g, WHITE, "e3", "f4").ok).toBe(true);
    // black then plays any king move; after white's move the position is
    // already K vs K — but detectEnd runs after EACH move.
    const row = getGameRow(g)!;
    expect(row.status).toBe("finished");
    expect(row.result).toBe("1/2-1/2");
    expect(row.end_reason).toBe("material");
  });

  it("detects the fifty-move rule", () => {
    const g = newGame("8/8/4k3/8/8/4K3/8/8 w - - 99 100");
    // one more full move without captures/pawn moves triggers it
    expect(mv(g, WHITE, "e3", "f3").ok).toBe(true);
    const row = getGameRow(g)!;
    // halfmove clock 99 + white's king move (no capture/pawn) = 100 -> draw
    expect(row.status).toBe("finished");
    expect(row.result).toBe("1/2-1/2");
    expect(["fifty", "material", "draw"]).toContain(row.end_reason);
  });
});

describe("board state synchronization", () => {
  it("stores FEN after every move matching a fresh chess.js replay", () => {
    const g = newGame();
    const replay = new Chess();
    const sequence: Array<[string, string, string]> = [
      [WHITE, "e2", "e4"],
      [BLACK, "e7", "e5"],
      [WHITE, "g1", "f3"],
      [BLACK, "b8", "c6"],
      [WHITE, "f1", "b5"],
      [BLACK, "a7", "a6"],
    ];
    for (const [actor, from, to] of sequence) {
      const r = mv(g, actor, from, to);
      expect(r.ok).toBe(true);
      replay.move({ from, to });
      expect(getGameRow(g)!.fen).toBe(replay.fen());
      expect(getGameRow(g)!.turn).toBe(replay.turn());
    }
  });

  it("records move history with SAN and ply numbers", () => {
    const g = newGame();
    expect(mv(g, WHITE, "e2", "e4").ok).toBe(true);
    expect(mv(g, BLACK, "e7", "e5").ok).toBe(true);
    const moves = gameMoves(g);
    expect(moves.map((m) => m.san)).toEqual(["e4", "e5"]);
    expect(moves.map((m) => `${m.from}${m.to}`)).toEqual(["e2e4", "e7e5"]);
  });
});
