"use client";

/** Original SVG chess piece sets (drawn from scratch — no third-party assets). */

export type PieceType = "p" | "n" | "b" | "r" | "q" | "k";
export type PieceColor = "w" | "b";

const WHITE_FILL = "#f6f6f3";
const WHITE_STROKE = "#1f2429";
const BLACK_FILL = "#23272b";
const BLACK_STROKE = "#0a0c0e";

function palette(color: PieceColor) {
  return color === "w"
    ? { fill: WHITE_FILL, stroke: WHITE_STROKE }
    : { fill: BLACK_FILL, stroke: BLACK_STROKE };
}

/** Classic set — detailed silhouettes. */
function ClassicPiece({ type, color }: { type: PieceType; color: PieceColor }) {
  const { fill, stroke } = palette(color);
  const common = {
    fill,
    stroke,
    strokeWidth: 1.6,
    strokeLinejoin: "round" as const,
    strokeLinecap: "round" as const,
  };
  return (
    <svg viewBox="0 0 45 45" aria-hidden>
      <g {...common}>
        {type === "p" && (
          <>
            <circle cx="22.5" cy="13.5" r="5.6" />
            <path d="M17.8 33.5 C17.8 26.5 19.6 22 22.5 20.4 C25.4 22 27.2 26.5 27.2 33.5 Z" />
            <rect x="13.8" y="33.4" width="17.4" height="3.6" rx="1.8" />
          </>
        )}
        {type === "r" && (
          <>
            <path d="M12.5 9.5 h4.2 v3.2 h4.1 V9.5 h4.4 v3.2 h4.1 V9.5 h4.2 v7.4 l-3 2.4 v9.4 l3 2.4 v2.6 H12.5 v-2.6 l3-2.4 v-9.4 l-3-2.4 Z" />
            <rect x="11.4" y="33.2" width="22.2" height="3.8" rx="1.6" />
          </>
        )}
        {type === "n" && (
          <>
            <path d="M13.5 34.5 C13.5 29 14.6 25.4 17.6 22.6 C15.4 21.4 14.2 19.8 14 17.6 C16.4 19.2 18.6 19.6 20.6 18.8 C22.4 14.6 25.6 11.6 29.6 10.4 L28.6 6.8 L32.4 8.4 L33.6 5.8 L34.6 12.2 C35.8 17.4 35 23.4 32.2 27.6 C30.8 29.8 30.4 32.2 30.4 34.5 Z" />
            <circle cx="27.8" cy="14.6" r="1.15" fill={stroke} stroke="none" />
            <rect x="12.4" y="34.2" width="20.6" height="3.4" rx="1.6" />
          </>
        )}
        {type === "b" && (
          <>
            <circle cx="22.5" cy="8.6" r="2.6" />
            <path d="M22.5 11 C26.4 15 29 19.4 29 23.6 C29 28 26.2 31 22.5 31 C18.8 31 16 28 16 23.6 C16 19.4 18.6 15 22.5 11 Z" />
            <path d="M22.5 16.5 v8 M19 20.5 h7" strokeWidth="1.3" fill="none" />
            <rect x="13.6" y="33.4" width="17.8" height="3.6" rx="1.7" />
          </>
        )}
        {type === "q" && (
          <>
            <circle cx="9.5" cy="13.5" r="2.2" />
            <circle cx="16.6" cy="9.8" r="2.2" />
            <circle cx="22.5" cy="8.2" r="2.4" />
            <circle cx="28.4" cy="9.8" r="2.2" />
            <circle cx="35.5" cy="13.5" r="2.2" />
            <path d="M9.5 15.6 L12.6 29.4 H32.4 L35.5 15.6 L30.4 21.4 L27.6 11.8 L22.5 20.2 L17.4 11.8 L14.6 21.4 Z" />
            <rect x="12.2" y="30.6" width="20.6" height="3.2" rx="1.4" />
            <rect x="11.4" y="33.6" width="22.2" height="3.4" rx="1.6" />
          </>
        )}
        {type === "k" && (
          <>
            <path d="M22.5 5.5 v9 M18.4 8.6 h8.2" strokeWidth="2.2" fill="none" />
            <path d="M22.5 14.4 C27.8 16.4 32.2 20.6 32.2 26 C32.2 30.2 28.4 32.8 22.5 32.8 C16.6 32.8 12.8 30.2 12.8 26 C12.8 20.6 17.2 16.4 22.5 14.4 Z" />
            <rect x="12" y="33.4" width="21" height="3.6" rx="1.7" />
          </>
        )}
      </g>
    </svg>
  );
}

const LETTERS: Record<PieceType, string> = {
  p: "P",
  n: "N",
  b: "B",
  r: "R",
  q: "Q",
  k: "K",
};

/** Minimal set — flat discs with engraved letters. */
function MinimalPiece({ type, color }: { type: PieceType; color: PieceColor }) {
  const { fill, stroke } = palette(color);
  return (
    <svg viewBox="0 0 45 45" aria-hidden>
      <circle cx="22.5" cy="22.5" r="16.5" fill={fill} stroke={stroke} strokeWidth="1.6" />
      <text
        x="22.5"
        y="22.5"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="19"
        fontFamily="var(--font-display), Georgia, serif"
        fontWeight="700"
        fill={stroke}
      >
        {LETTERS[type]}
      </text>
    </svg>
  );
}

export function PieceSvg({
  type,
  color,
  set = "classic",
}: {
  type: PieceType;
  color: PieceColor;
  set?: string;
}) {
  if (set === "minimal") return <MinimalPiece type={type} color={color} />;
  if (set === "outline") {
    return (
      <svg viewBox="0 0 45 45" aria-hidden>
        <g
          fill="none"
          stroke={color === "w" ? "#f2f4f5" : "#111517"}
          strokeWidth="2.4"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          {type === "p" && (
            <>
              <circle cx="22.5" cy="14.5" r="5.4" />
              <path d="M17.5 33.5 C17.5 26 19.5 21.5 22.5 20 C25.5 21.5 27.5 26 27.5 33.5" />
              <rect x="13.5" y="33.4" width="18" height="3.6" rx="1.8" />
            </>
          )}
          {type !== "p" && (
            <circle cx="22.5" cy="22.5" r="15.5" />
          )}
          {type !== "p" && (
            <text
              x="22.5"
              y="23.2"
              textAnchor="middle"
              dominantBaseline="central"
              fontSize="17"
              fontFamily="var(--font-display), Georgia, serif"
              fontWeight="700"
              fill={color === "w" ? "#f2f4f5" : "#111517"}
              stroke="none"
            >
              {LETTERS[type]}
            </text>
          )}
        </g>
      </svg>
    );
  }
  return <ClassicPiece type={type} color={color} />;
}
