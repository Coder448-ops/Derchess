"use client";

/**
 * Interactive chessboard: drag & drop, click-to-move, legal-move hints,
 * last-move / check highlighting, coordinates, piece animations, sounds,
 * promotion dialog, board flipping, and multiple themes/piece sets.
 * Move legality is validated by chess.js against the provided FEN.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { PieceSvg, type PieceColor, type PieceType } from "./pieces";
import { playSound } from "./sounds";

type SquareName = string;

interface BoardPiece {
  id: number;
  color: PieceColor;
  type: PieceType;
  square: SquareName;
}

export interface ChessBoardProps {
  fen: string;
  orientation?: PieceColor;
  /** Attempt a move. Return false to reject (board snaps back). */
  onMove?: (from: string, to: string, promotion?: string) => boolean | void;
  interactive?: boolean;
  lastMove?: { from: string; to: string } | null;
  /** Square currently in check (king square), if any. */
  checkSquare?: string | null;
  boardTheme?: string;
  pieceSet?: string;
  showCoordinates?: boolean;
  allowFlip?: boolean;
  className?: string;
  /** Move sound override (default plays move/capture automatically). */
  onMovedSound?: "move" | "capture" | null;
}

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

function squareToXY(square: string, flipped: boolean): { col: number; row: number } {
  const file = square.charCodeAt(0) - 97;
  const rank = parseInt(square[1], 10); // 1..8
  const col = flipped ? 7 - file : file;
  const row = flipped ? rank - 1 : 8 - rank;
  return { col, row };
}

function parseFenPlacement(fen: string): Array<{ square: string; type: PieceType; color: PieceColor }> {
  const out: Array<{ square: string; type: PieceType; color: PieceColor }> = [];
  const placement = fen.split(" ")[0] ?? "";
  let rank = 8;
  let file = 0;
  for (const ch of placement) {
    if (ch === "/") {
      rank--;
      file = 0;
    } else if (ch >= "1" && ch <= "8") {
      file += parseInt(ch, 10);
    } else {
      const color: PieceColor = ch === ch.toUpperCase() ? "w" : "b";
      const type = ch.toLowerCase() as PieceType;
      out.push({ square: `${FILES[file]}${rank}`, type, color });
      file++;
    }
  }
  return out;
}

let nextPieceId = 1;

function reconcile(
  prev: BoardPiece[],
  fen: string
): BoardPiece[] {
  const placement = parseFenPlacement(fen);
  const next: BoardPiece[] = [];
  const groups = new Map<string, { prev: BoardPiece[]; place: typeof placement }>();
  for (const p of prev) {
    const key = `${p.color}${p.type}`;
    const g = groups.get(key) ?? { prev: [], place: [] };
    g.prev.push(p);
    groups.set(key, g);
  }
  for (const p of placement) {
    const key = `${p.color}${p.type}`;
    const g = groups.get(key) ?? { prev: [], place: [] };
    g.place.push(p);
    groups.set(key, g);
  }
  const consumed = new Set<number>();
  for (const [, g] of groups) {
    const sortedPrev = [...g.prev].sort((a, b) => a.square.localeCompare(b.square));
    const sortedPlace = [...g.place].sort((a, b) => a.square.localeCompare(b.square));
    const n = Math.min(sortedPrev.length, sortedPlace.length);
    for (let i = 0; i < n; i++) {
      // pair survivors with same-color/type arrivals
      const p = sortedPrev[i];
      const place = sortedPlace[i];
      next.push({ id: p.id, color: p.color, type: p.type, square: place.square });
      consumed.add(p.id);
    }
    for (let i = n; i < sortedPlace.length; i++) {
      const place = sortedPlace[i];
      next.push({ id: nextPieceId++, color: place.color, type: place.type, square: place.square });
    }
  }
  void consumed;
  return next;
}

export function ChessBoard({
  fen,
  orientation = "w",
  onMove,
  interactive = false,
  lastMove,
  checkSquare,
  boardTheme = "emerald",
  pieceSet = "classic",
  showCoordinates = true,
  allowFlip = false,
  className = "",
  onMovedSound,
}: ChessBoardProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  const [flipped, setFlipped] = useState(orientation === "b");
  const [pieces, setPieces] = useState<BoardPiece[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<{
    id: number;
    from: string;
    x: number; // px within board
    y: number;
    offsetX: number;
    offsetY: number;
    started: boolean;
  } | null>(null);
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null);
  const prevFenRef = useRef<string>("");
  const captureRef = useRef(false);

  // orientation follows prop unless user manually flipped
  useEffect(() => {
    setFlipped(orientation === "b");
  }, [orientation]);

  // piece reconciliation on fen change
  useEffect(() => {
    if (prevFenRef.current === fen) return;
    const prevFen = prevFenRef.current;
    prevFenRef.current = fen;
    if (prevFen) {
      const prevCount = parseFenPlacement(prevFen).length;
      const newCount = parseFenPlacement(fen).length;
      captureRef.current = prevCount > newCount;
    }
    setPieces((prev) => (prev.length === 0 ? reconcile([], fen) : reconcile(prev, fen)));
    setSelected(null);
  }, [fen]);

  const chess = useMemo(() => {
    try {
      const c = new Chess(fen);
      return c;
    } catch {
      return null;
    }
  }, [fen]);

  const legalTargets = useMemo(() => {
    if (!chess || !selected) return new Map<string, boolean>(); // square -> isCapture
    const moves = chess.moves({ square: selected as never, verbose: true });
    const map = new Map<string, boolean>();
    for (const m of moves) map.set(m.to, Boolean(m.captured));
    return map;
  }, [chess, selected]);

  const turn = chess?.turn() ?? "w";

  const squareAt = useCallback(
    (clientX: number, clientY: number): string | null => {
      const el = boardRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const relX = clientX - rect.left;
      const relY = clientY - rect.top;
      if (relX < 0 || relY < 0 || relX > rect.width || relY > rect.height) return null;
      const col = Math.min(7, Math.floor((relX / rect.width) * 8));
      const row = Math.min(7, Math.floor((relY / rect.height) * 8));
      const file = flipped ? 7 - col : col;
      const rank = flipped ? row + 1 : 8 - row;
      return `${FILES[file]}${rank}`;
    },
    [flipped]
  );

  const tryMove = useCallback(
    (from: string, to: string): boolean => {
      if (!chess || !onMove) return false;
      // promotion?
      try {
        const moves = chess.moves({ square: from as never, verbose: true });
        const match = moves.find((m) => m.to === to);
        if (!match) {
          playSound("illegal");
          return false;
        }
        if (match.promotion) {
          setPromotion({ from, to });
          return true;
        }
        const ok = onMove(from, to);
        if (ok === false) {
          playSound("illegal");
          return false;
        }
        return true;
      } catch {
        playSound("illegal");
        return false;
      }
    },
    [chess, onMove]
  );

  const canMovePiece = useCallback(
    (square: string): boolean => {
      if (!interactive || !chess) return false;
      try {
        const piece = chess.get(square as never);
        if (!piece || piece.color !== turn) return false;
        return chess.moves({ square: square as never }).length > 0;
      } catch {
        return false;
      }
    },
    [interactive, chess, turn]
  );

  // ---------- pointer handling ----------
  const onPointerDown = (e: React.PointerEvent) => {
    if (!interactive || promotion) return;
    const square = squareAt(e.clientX, e.clientY);
    if (!square) return;

    if (selected && legalTargets.has(square)) {
      // click-to-move target
      if (tryMove(selected, square)) {
        setSelected(null);
        return;
      }
    }

    if (!canMovePiece(square)) {
      if (selected) setSelected(null);
      return;
    }

    const el = boardRef.current!;
    const rect = el.getBoundingClientRect();
    const piece = pieces.find((p) => p.square === square);
    setSelected(square);
    if (piece) {
      e.preventDefault();
      (e.target as Element).setPointerCapture?.(e.pointerId);
      setDrag({
        id: piece.id,
        from: square,
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        offsetX: 0,
        offsetY: 0,
        started: false,
      });
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const el = boardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setDrag((d) =>
      d
        ? {
            ...d,
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            started: true,
          }
        : d
    );
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!drag) return;
    const square = squareAt(e.clientX, e.clientY);
    const from = drag.from;
    setDrag(null);
    if (!square || square === from) {
      return; // stays selected for click-to-move
    }
    if (tryMove(from, square)) {
      setSelected(null);
    }
  };

  const choosePromotion = (type: PieceType) => {
    if (!promotion) return;
    const ok = onMove?.(promotion.from, promotion.to, type);
    if (ok === false) {
      playSound("illegal");
    } else {
      playSound("promote");
    }
    setPromotion(null);
    setSelected(null);
  };

  // sound on move (when fen changes and lastMove provided by parent)
  const lastMoveKey = lastMove ? `${lastMove.from}${lastMove.to}` : "";
  const prevLastKey = useRef("");
  useEffect(() => {
    if (!lastMove || lastMoveKey === prevLastKey.current) return;
    prevLastKey.current = lastMoveKey;
    if (onMovedSound === null) return;
    if (checkSquare) {
      playSound("check");
      return;
    }
    const isCastle =
      lastMove.from[0] === "k" || lastMove.from[0] === "K"
        ? Math.abs(lastMove.from.charCodeAt(0) - lastMove.to.charCodeAt(0)) === 2
        : false;
    if (onMovedSound === "move" && captureRef.current) {
      playSound("capture");
    } else if (isCastle) {
      playSound("castle");
    } else {
      playSound(onMovedSound ?? "move");
    }
    captureRef.current = false;
  }, [lastMoveKey, lastMove, checkSquare, onMovedSound]);

  const pieceAt = useMemo(() => {
    const map = new Map<string, BoardPiece>();
    for (const p of pieces) map.set(p.square, p);
    return map;
  }, [pieces]);

  const draggedPiece = drag ? pieces.find((p) => p.id === drag.id) : null;

  return (
    <div className={`relative select-none ${className}`}>
      <div
        ref={boardRef}
        className={`board board-theme-${boardTheme}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => drag && setDrag(null)}
        role="grid"
        aria-label="Chess board"
      >
        {Array.from({ length: 64 }, (_, i) => {
          const col = i % 8;
          const row = Math.floor(i / 8);
          const file = flipped ? 7 - col : col;
          const rank = flipped ? row + 1 : 8 - row;
          const square = `${FILES[file]}${rank}`;
          const isLight = (file + rank) % 2 === 0;
          const isLast = lastMove && (lastMove.from === square || lastMove.to === square);
          const isCheck = checkSquare === square;
          const isSel = selected === square;
          const legal = legalTargets.get(square);
          const piece = pieceAt.get(square);

          return (
            <div
              key={square}
              className={`sq ${isLight ? "light" : "dark"}${isLast ? " last" : ""}${
                isCheck ? " check" : ""
              }${isSel ? " selected" : ""}`}
              data-square={square}
            >
              {showCoordinates && col === 0 && <span className="coord rank">{rank}</span>}
              {showCoordinates && row === 7 && <span className="coord file">{FILES[file]}</span>}
              {legal && <span className={`dot${piece ? " capture" : ""}`} />}
            </div>
          );
        })}

        {/* piece layer — rendered separately so CSS transitions animate moves */}
        <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 2 }}>
          {pieces.map((piece) => {
            if (drag && drag.started && drag.id === piece.id) return null;
            const { col, row } = squareToXY(piece.square, flipped);
            return (
              <div
                key={piece.id}
                className="piece"
                style={{
                  left: `${(col / 8) * 100}%`,
                  top: `${(row / 8) * 100}%`,
                  width: "12.5%",
                  height: "12.5%",
                  right: "auto",
                  bottom: "auto",
                  transition: "left 130ms ease, top 130ms ease",
                  pointerEvents: "none",
                }}
              >
                <PieceSvg type={piece.type} color={piece.color} set={pieceSet} />
              </div>
            );
          })}
        </div>

        {/* dragged piece follows pointer */}
        {drag?.started && draggedPiece && boardRef.current && (
          <div
            className="piece dragging"
            style={{
              left: drag.x - (boardRef.current.clientWidth / 8) * 0.5,
              top: drag.y - (boardRef.current.clientHeight / 8) * 0.5,
              width: boardRef.current.clientWidth / 8,
              height: boardRef.current.clientHeight / 8,
              inset: "auto",
              transition: "none",
              pointerEvents: "none",
            }}
          >
            <PieceSvg type={draggedPiece.type} color={draggedPiece.color} set={pieceSet} />
          </div>
        )}

        {/* promotion picker */}
        {promotion && (
          <div className="board-float flex items-center justify-center bg-black/70 backdrop-blur-[2px]">
            <div className="panel p-3 flex flex-col gap-1 animate-fade-up">
              <div className="text-xs font-semibold text-ink-500 uppercase tracking-wide px-1 pb-1">
                Promote to
              </div>
              <div className="flex gap-2">
                {(["q", "r", "b", "k"] as PieceType[]).map((t) => (
                  <button
                    key={t}
                    className="w-14 h-14 rounded-lg bg-ink-700 hover:bg-emerald-brand/30 border border-ink-600 hover:border-emerald-brand/60 transition-colors p-2"
                    onClick={() => choosePromotion(t)}
                    aria-label={`Promote to ${t}`}
                  >
                    <PieceSvg type={t} color={turn} set={pieceSet} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {allowFlip && (
        <button
          type="button"
          className="absolute -bottom-11 right-0 btn btn-sm btn-ghost"
          onClick={() => setFlipped((f) => !f)}
        >
          Flip board
        </button>
      )}
    </div>
  );
}
