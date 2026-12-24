import { Chess, type Move } from "chess.js";

export type Difficulty = "easy" | "medium" | "hard";

const VALUE: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const MATE = 100000;

function squareBonus(type: string, color: "w" | "b", file: number, rank: number): number {
  const center = 3.5 - Math.max(Math.abs(file - 3.5), Math.abs(rank - 3.5));
  const relRank = color === "w" ? rank : 7 - rank;
  if (type === "p") return relRank * 7 + center * 2;
  if (type === "n" || type === "b") return center * 8;
  if (type === "q") return center * 2;
  if (type === "r") return center;
  if (type === "k") return relRank > 2 ? -relRank * 4 : 0;
  return 0;
}

/** Static evaluation in centipawns, positive means White is better. */
export function evaluateWhite(chess: Chess): number {
  const board = chess.board();
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = board[r][f];
      if (!piece) continue;
      const rank = 7 - r;
      const value = (VALUE[piece.type] ?? 0) + squareBonus(piece.type, piece.color, f, rank);
      score += piece.color === "w" ? value : -value;
    }
  }
  return score;
}

function moveInput(move: Move) {
  return { from: move.from, to: move.to, promotion: move.promotion };
}

/**
 * Small built-in chess engine (2-ply alpha-beta style search).
 * Used as a guaranteed offline fallback if the WASM engine cannot start.
 */
export function fallbackMove(fen: string, difficulty: Difficulty = "medium"): string {
  const chess = new Chess(fen);
  const side = chess.turn();
  const moves = chess.moves({ verbose: true });
  if (moves.length === 0) return "";

  const sign = side === "w" ? 1 : -1;
  const scored: { uci: string; score: number }[] = [];

  for (const move of moves) {
    chess.move(moveInput(move));
    let score: number;
    if (chess.isCheckmate()) {
      score = MATE;
    } else if (chess.isDraw() || chess.isStalemate()) {
      score = 0;
    } else {
      const replies = chess.moves({ verbose: true });
      let worst = Infinity;
      for (const reply of replies) {
        chess.move(moveInput(reply));
        const value = evaluateWhite(chess) * sign;
        chess.undo();
        if (value < worst) worst = value;
      }
      score = worst === Infinity ? 0 : worst;
    }
    chess.undo();
    scored.push({ uci: `${move.from}${move.to}${move.promotion ?? ""}`, score });
  }

  scored.sort((a, b) => b.score - a.score);

  if (difficulty === "easy") {
    const noisy = scored.map((entry) => ({
      ...entry,
      noisy: entry.score + (Math.random() - 0.5) * 140,
    }));
    noisy.sort((a, b) => b.noisy - a.noisy);
    return noisy[0].uci;
  }
  if (difficulty === "medium" && scored.length > 1 && Math.random() < 0.15) {
    const index = Math.min(scored.length - 1, 1 + Math.floor(Math.random() * 2));
    return scored[index].uci;
  }
  return scored[0].uci;
}
