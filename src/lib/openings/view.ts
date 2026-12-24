import { Chess } from "chess.js";
import type { OpeningLine } from "./book";

export interface OpeningView {
  eco: string;
  name: string;
  variation: string | null;
  family: string;
  moves: string[]; // SAN main line
  movesSan: string[];
  movesUci: string[];
  depth: number;
}

/** Explorer view of a book line: SAN + UCI for every move. */
export function openingToView(o: OpeningLine): OpeningView {
  const chess = new Chess();
  const movesUci: string[] = [];
  for (const san of o.moves) {
    try {
      const m = chess.move(san);
      movesUci.push(`${m.from}${m.to}${m.promotion ?? ""}`);
    } catch {
      break;
    }
  }
  return {
    eco: o.eco,
    name: o.name,
    variation: null,
    family: o.family,
    moves: o.moves,
    movesSan: o.moves,
    movesUci,
    depth: o.moves.length,
  };
}
