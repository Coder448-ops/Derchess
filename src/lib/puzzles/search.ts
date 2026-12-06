/**
 * Tactical search: alpha-beta with quiescence over chess.js positions.
 * Used at seed time to discover and validate puzzles (no fabricated solutions).
 */
import { Chess, type Move } from "chess.js";

export const MATE_SCORE = 100000;
const PIECE_VAL: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

export interface SearchOutcome {
  score: number; // centipawns from side-to-move perspective (can be mate score)
  pv: string[]; // UCI moves
  mateIn: number | null; // in plies from root for the side to move (1 = mate in 1)
}

function evaluate(c: Chess): number {
  // material from WHITE's perspective
  let score = 0;
  for (const row of c.board()) {
    for (const sq of row) {
      if (sq) score += (sq.color === "w" ? 1 : -1) * PIECE_VAL[sq.type];
    }
  }
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return [...moves].sort((a, b) => {
    const ca = (b.captured ? PIECE_VAL[b.captured] : 0) - (b.promotion ? 800 : 0);
    const cb = (a.captured ? PIECE_VAL[a.captured] : 0) - (a.promotion ? 800 : 0);
    // prioritize captures/promotions (b first → higher value)
    return ca - cb;
  });
}

interface QResult {
  score: number;
  pv: string[];
}

/** Quiescence: extend captures until position calms (limited). */
function qsearch(c: Chess, alpha: number, beta: number, depth: number, ply: number): QResult {
  const turn = c.turn() === "w" ? 1 : -1;
  const stand = evaluate(c) * turn;
  if (depth <= 0) return { score: stand, pv: [] };
  if (stand >= beta) return { score: beta, pv: [] };
  if (stand > alpha) alpha = stand;

  let bestScore = stand;
  let bestPv: string[] = [];
  const captures = orderMoves(
    c.moves({ verbose: true }).filter((m) => m.captured || m.promotion)
  );
  for (const m of captures) {
    c.move({ from: m.from, to: m.to, promotion: m.promotion ?? "q" });
    const child = qsearch(c, -beta, -alpha, depth - 1, ply + 1);
    c.undo();
    const score = -child.score;
    if (score > bestScore) {
      bestScore = score;
      bestPv = [m.from + m.to + (m.promotion ?? ""), ...child.pv];
    }
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return { score: bestScore, pv: bestPv };
}

interface AbResult {
  score: number;
  pv: string[];
}

function negamax(
  c: Chess,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  allowQ: boolean
): AbResult {
  if (c.isCheckmate()) {
    return { score: -(MATE_SCORE - ply), pv: [] };
  }
  if (c.isDraw() || c.isStalemate() || c.isInsufficientMaterial() || c.isThreefoldRepetition()) {
    return { score: 0, pv: [] };
  }
  if (depth === 0) {
    if (allowQ) {
      const q = qsearch(c, alpha, beta, 2, ply);
      return { score: q.score, pv: q.pv };
    }
    const turn = c.turn() === "w" ? 1 : -1;
    return { score: evaluate(c) * turn, pv: [] };
  }
  let bestScore = -Infinity;
  let bestPv: string[] = [];
  const moves = orderMoves(c.moves({ verbose: true }));
  for (const m of moves) {
    c.move({ from: m.from, to: m.to, promotion: m.promotion ?? "q" });
    const child = negamax(c, depth - 1, -beta, -alpha, ply + 1, allowQ);
    c.undo();
    const score = -child.score;
    if (score > bestScore) {
      bestScore = score;
      bestPv = [m.from + m.to + (m.promotion ?? ""), ...child.pv];
    }
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  if (bestPv.length === 0 && moves.length === 0) {
    return { score: 0, pv: [] };
  }
  return { score: bestScore, pv: bestPv };
}

/** Score every root move (for alternative-solution detection). */
export interface RootMoveScore {
  uci: string;
  san: string;
  score: number;
  pv: string[];
}

export interface FullSearch {
  best: RootMoveScore;
  rootMoves: RootMoveScore[];
  mateIn: number | null;
}

/**
 * Search all root moves. `alphaFloor` raises the initial alpha so clearly
 * quiet positions fail low quickly (scores below the floor are upper bounds).
 */
export function searchPosition(
  fen: string,
  depth: number,
  alphaFloor: number = -Infinity,
  allowQ: boolean = true
): FullSearch | null {
  const c = new Chess(fen);
  if (c.isGameOver()) return null;
  const moves = orderMoves(c.moves({ verbose: true }));
  if (moves.length === 0) return null;

  let alpha = alphaFloor;
  const beta = Infinity;
  const results: RootMoveScore[] = [];
  for (const m of moves) {
    c.move({ from: m.from, to: m.to, promotion: m.promotion ?? "q" });
    const child = negamax(c, depth - 1, -beta, -alpha, 1, allowQ);
    c.undo();
    const score = -child.score;
    const uci = m.from + m.to + (m.promotion ?? "");
    results.push({ uci, san: m.san, score, pv: [uci, ...child.pv] });
    if (score > alpha) alpha = score;
  }
  results.sort((a, b) => b.score - a.score);
  const best = results[0];
  const mateIn =
    best.score >= MATE_SCORE - 1000 ? Math.ceil((MATE_SCORE - best.score)) : null;
  return { best, rootMoves: results, mateIn };
}

/** Cheap mate-in-1 detector (used by the generator for fast filtering). */
export function findMateIn1(fen: string): { uci: string; san: string } | null {
  const c = new Chess(fen);
  const moves = c.moves({ verbose: true });
  for (const m of moves) {
    c.move({ from: m.from, to: m.to, promotion: m.promotion ?? "q" });
    const mate = c.isCheckmate();
    c.undo();
    if (mate) return { uci: m.from + m.to + (m.promotion ?? ""), san: m.san };
  }
  return null;
}

/** Is the position legal & playable (not already over)? */
export function isPlayable(fen: string): boolean {
  try {
    const c = new Chess(fen);
    return !c.isGameOver() && c.moves().length > 0;
  } catch {
    return false;
  }
}
