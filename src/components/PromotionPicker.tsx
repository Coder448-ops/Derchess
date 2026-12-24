import type { Color } from "chess.js";
import PieceImage from "./Piece";

interface PromotionPickerProps {
  color: Color;
  onPick: (piece: "q" | "r" | "b" | "n") => void;
  onCancel: () => void;
}

const OPTIONS: { piece: "q" | "r" | "b" | "n"; label: string }[] = [
  { piece: "q", label: "Queen" },
  { piece: "r", label: "Rook" },
  { piece: "b", label: "Bishop" },
  { piece: "n", label: "Knight" },
];

export default function PromotionPicker({ color, onPick, onCancel }: PromotionPickerProps) {
  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="promo-card"
        role="dialog"
        aria-modal="true"
        aria-label="Choose a piece to promote to"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="promo-title">Promote pawn to</div>
        <div className="promo-options">
          {OPTIONS.map((option) => (
            <button
              key={option.piece}
              type="button"
              className="promo-option"
              onClick={() => onPick(option.piece)}
              aria-label={option.label}
            >
              <PieceImage type={option.piece} color={color} />
              <span>{option.label}</span>
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
