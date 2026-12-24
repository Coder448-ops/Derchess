import { Chess, type Color, type Square } from "chess.js";

export interface Snapshot {
  fen: string;
  turn: Color;
  board: ReturnType<Chess["board"]>;
  inCheck: boolean;
  result: GameResult | null;
  history: { from: string; to: string; san: string; color: Color }[];
  lastMove: { from: string; to: string } | null;
  checkSquare: string | null;
}

export interface GameResult {
  winner: Color | "draw";
  reason: "checkmate" | "stalemate" | "insufficient" | "repetition" | "fifty" | "resign";
}

export interface MoveInput {
  from: string;
  to: string;
  promotion?: string;
}

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export function findKing(board: ReturnType<Chess["board"]>, color: Color): string | null {
  for (const row of board) {
    for (const piece of row) {
      if (piece && piece.type === "k" && piece.color === color) return piece.square;
    }
  }
  return null;
}

export function getResult(chess: Chess): GameResult | null {
  if (chess.isCheckmate()) {
    return { winner: chess.turn() === "w" ? "b" : "w", reason: "checkmate" };
  }
  if (chess.isStalemate()) return { winner: "draw", reason: "stalemate" };
  if (chess.isInsufficientMaterial()) return { winner: "draw", reason: "insufficient" };
  if (chess.isThreefoldRepetition()) return { winner: "draw", reason: "repetition" };
  if (chess.isDraw()) return { winner: "draw", reason: "fifty" };
  return null;
}

export function snapshot(chess: Chess): Snapshot {
  const board = chess.board();
  const turn = chess.turn();
  const history = chess.history({ verbose: true }).map((m) => ({
    from: m.from,
    to: m.to,
    san: m.san,
    color: m.color,
  }));
  const last = history.length ? history[history.length - 1] : null;
  const inCheck = chess.inCheck();
  return {
    fen: chess.fen(),
    turn,
    board,
    inCheck,
    result: getResult(chess),
    history,
    lastMove: last ? { from: last.from, to: last.to } : null,
    checkSquare: inCheck ? findKing(board, turn) : null,
  };
}

export function uciOf(move: MoveInput): string {
  return `${move.from}${move.to}${move.promotion ?? ""}`;
}

export function parseUci(uci: string): MoveInput {
  return {
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci.length > 4 ? uci[4] : undefined,
  };
}

/** Legal destinations for a piece, with duplicates (promotions) removed. */
export function legalTargets(chess: Chess, square: string): { to: string; capture: boolean }[] {
  let moves;
  try {
    moves = chess.moves({ square: square as Square, verbose: true });
  } catch {
    return [];
  }
  const seen = new Map<string, boolean>();
  for (const m of moves) {
    const capture = Boolean(m.captured) || m.flags.includes("e");
    seen.set(m.to, (seen.get(m.to) ?? false) || capture);
  }
  return Array.from(seen.entries()).map(([to, capture]) => ({ to, capture }));
}

/** Apply a UCI move to a FEN. Returns SAN, or null when the move is illegal. */
export function moveToSan(fen: string, uci: string): string | null {
  try {
    const chess = new Chess(fen);
    const move = chess.move(parseUci(uci));
    return move ? move.san : null;
  } catch {
    return null;
  }
}

export function materialFor(board: ReturnType<Chess["board"]>, color: Color): number {
  const values: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  let total = 0;
  for (const row of board) {
    for (const piece of row) {
      if (piece && piece.color === color) total += values[piece.type] ?? 0;
    }
  }
  return total;
}
