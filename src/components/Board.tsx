import type { Color } from "chess.js";
import PieceImage from "./Piece";
import type { Snapshot } from "../lib/chess-utils";

const FILES = "abcdefgh";
const PIECE_NAMES: Record<string, string> = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};

interface BoardProps {
  board: Snapshot["board"];
  orientation?: Color;
  selected?: string | null;
  targets?: { to: string; capture: boolean }[];
  lastMove?: { from: string; to: string } | null;
  checkSquare?: string | null;
  onSquarePress?: (square: string) => void;
  interactive?: boolean;
  showCoordinates?: boolean;
  label?: string;
}

export default function Board({
  board,
  orientation = "w",
  selected = null,
  targets = [],
  lastMove = null,
  checkSquare = null,
  onSquarePress,
  interactive = true,
  showCoordinates = true,
  label = "Chess board",
}: BoardProps) {
  const targetMap = new Map(targets.map((target) => [target.to, target.capture]));
  const squares = [];

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const rankIndex = orientation === "w" ? 7 - row : row;
      const fileIndex = orientation === "w" ? col : 7 - col;
      const square = `${FILES[fileIndex]}${rankIndex + 1}`;
      const piece = board[7 - rankIndex]?.[fileIndex] ?? null;
      const isLight = (fileIndex + rankIndex) % 2 === 1;
      const isLast = lastMove && (lastMove.from === square || lastMove.to === square);
      const isSelected = selected === square;
      const isCheck = checkSquare === square;
      const target = targetMap.get(square);
      const classes = ["sq", isLight ? "sq-light" : "sq-dark"];
      if (isLast) classes.push("sq-last");
      if (isSelected) classes.push("sq-selected");
      if (isCheck) classes.push("sq-check");

      const name = piece
        ? `${piece.color === "w" ? "White" : "Black"} ${PIECE_NAMES[piece.type] ?? piece.type} on ${square}`
        : `Empty square ${square}`;

      squares.push(
        <button
          key={square}
          type="button"
          className={classes.join(" ")}
          onClick={interactive ? () => onSquarePress?.(square) : undefined}
          disabled={!interactive}
          aria-label={name}
          tabIndex={interactive ? 0 : -1}
          data-square={square}
        >
          {showCoordinates && row === 7 && <span className="coord coord-file">{FILES[fileIndex]}</span>}
          {showCoordinates && col === 0 && <span className="coord coord-rank">{rankIndex + 1}</span>}
          {piece && <PieceImage type={piece.type} color={piece.color} />}
          {target !== undefined &&
            (target ? (
              <span className="move-capture" aria-hidden="true" />
            ) : (
              <span className="move-dot" aria-hidden="true" />
            ))}
        </button>,
      );
    }
  }

  return (
    <div className="board" role="grid" aria-label={label}>
      {squares}
    </div>
  );
}
