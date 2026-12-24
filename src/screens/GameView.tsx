import { useEffect, useRef, useState } from "react";
import { Chess, type Color, type Square } from "chess.js";
import Board from "../components/Board";
import PieceImage from "../components/Piece";
import PromotionPicker from "../components/PromotionPicker";
import { IconChevronLeft, IconFlag, IconFlip, IconRefresh, IconUndo } from "../components/Icons";
import { DIFFICULTIES, bestMove, warmupEngine, type Difficulty } from "../lib/engine";
import { fallbackMove } from "../lib/fallback-engine";
import {
  legalTargets,
  parseUci,
  snapshot,
  type GameResult,
  type Snapshot,
} from "../lib/chess-utils";

export type PlayMode = "computer" | "local";

interface GameViewProps {
  mode: PlayMode;
  playerColor: Color;
  difficulty: Difficulty;
  onExit: () => void;
}

interface PlayerRowProps {
  color: Color;
  name: string;
  meta: string;
  active: boolean;
}

function PlayerRow({ color, name, meta, active }: PlayerRowProps) {
  return (
    <div className={`player-row ${active ? "is-active" : ""}`}>
      <span className="avatar">
        <PieceImage type="k" color={color} />
      </span>
      <div className="player-info">
        <span className="player-name">{name}</span>
        <span className="player-meta">{meta}</span>
      </div>
      {active && <span className="turn-dot" title="To move" />}
    </div>
  );
}

function describeResult(
  result: GameResult,
  whiteName: string,
  blackName: string,
  mode: PlayMode,
  playerColor: Color,
): { title: string; detail: string } {
  if (result.winner === "draw") {
    const detail =
      result.reason === "stalemate"
        ? "Stalemate: no legal moves"
        : result.reason === "insufficient"
          ? "Not enough material to checkmate"
          : result.reason === "repetition"
            ? "The same position appeared three times"
            : "50 moves without a pawn move or a capture";
    return { title: "Draw", detail };
  }
  const winner = result.winner;
  const winnerName = winner === "w" ? whiteName : blackName;
  const detail = result.reason === "resign" ? "By resignation" : "By checkmate";
  if (mode === "computer") {
    return { title: winner === playerColor ? "You win!" : "Computer wins", detail };
  }
  return { title: `${winnerName} wins`, detail };
}

export default function GameView({ mode, playerColor, difficulty, onExit }: GameViewProps) {
  const chessRef = useRef<Chess | null>(null);
  if (!chessRef.current) chessRef.current = new Chess();

  const [snap, setSnap] = useState<Snapshot>(() => snapshot(chessRef.current as Chess));
  const [selected, setSelected] = useState<string | null>(null);
  const [targets, setTargets] = useState<{ to: string; capture: boolean }[]>([]);
  const [pendingPromo, setPendingPromo] = useState<{ from: string; to: string } | null>(null);
  const [thinking, setThinking] = useState(false);
  const [orientation, setOrientation] = useState<Color>(
    mode === "computer" ? playerColor : "w",
  );
  const [resigned, setResigned] = useState<Color | null>(null);
  const tokenRef = useRef(0);

  const result: GameResult | null = resigned
    ? { winner: resigned === "w" ? "b" : "w", reason: "resign" }
    : snap.result;

  const whiteName = mode === "computer" ? (playerColor === "w" ? "You" : "Computer") : "White";
  const blackName = mode === "computer" ? (playerColor === "b" ? "You" : "Computer") : "Black";
  const whiteMeta =
    mode === "computer"
      ? `White${playerColor === "b" ? ` · ${DIFFICULTIES[difficulty].label}` : ""}`
      : "White";
  const blackMeta =
    mode === "computer"
      ? `Black${playerColor === "w" ? ` · ${DIFFICULTIES[difficulty].label}` : ""}`
      : "Black";

  // Start loading the WASM engine in the background as soon as a game opens.
  useEffect(() => {
    void warmupEngine();
  }, []);

  const botTurn = mode === "computer" && !result && snap.turn !== playerColor;

  useEffect(() => {
    if (!botTurn) return;
    let cancelled = false;
    const token = ++tokenRef.current;
    const fen = snap.fen;
    setThinking(true);

    (async () => {
      let reply = null;
      try {
        reply = await bestMove(fen, difficulty);
      } catch {
        reply = null;
      }
      if (cancelled || token !== tokenRef.current) return;
      const chess = chessRef.current;
      if (!chess || chess.fen() !== fen) return;

      let applied = false;
      const tryApply = (uci: string): boolean => {
        if (!uci || uci === "(none)") return false;
        const parsed = parseUci(uci);
        try {
          const move = chess.move({
            from: parsed.from,
            to: parsed.to,
            promotion: parsed.promotion,
          });
          return Boolean(move);
        } catch {
          return false;
        }
      };

      if (reply?.move) applied = tryApply(reply.move);
      if (!applied) applied = tryApply(fallbackMove(fen, difficulty));

      if (applied) {
        setSelected(null);
        setTargets([]);
        setSnap(snapshot(chess));
      }
      setThinking(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [botTurn, snap.fen, difficulty, playerColor]);

  function rematch() {
    tokenRef.current += 1;
    const chess = new Chess();
    chessRef.current = chess;
    setSnap(snapshot(chess));
    setSelected(null);
    setTargets([]);
    setPendingPromo(null);
    setThinking(false);
    setResigned(null);
  }

  const boardEnabled =
    !result && !thinking && !pendingPromo && (mode === "local" || snap.turn === playerColor);

  function onSquarePress(square: string) {
    if (!boardEnabled) return;
    const chess = chessRef.current;
    if (!chess) return;
    if (mode === "computer" && snap.turn !== playerColor) return;

    if (selected) {
      const isTarget = targets.some((target) => target.to === square);
      if (isTarget) {
        const piece = chess.get(selected as Square);
        const promotionRow = piece?.color === "w" ? "8" : "1";
        if (piece?.type === "p" && square[1] === promotionRow) {
          setPendingPromo({ from: selected, to: square });
          return;
        }
        try {
          const move = chess.move({ from: selected, to: square });
          if (move) {
            setSelected(null);
            setTargets([]);
            setSnap(snapshot(chess));
            return;
          }
        } catch {
          // Fall through and try to select the pressed square instead.
        }
      } else if (selected === square) {
        setSelected(null);
        setTargets([]);
        return;
      }
    }

    const piece = chess.get(square as Square);
    const ownTurn = piece && piece.color === chess.turn();
    const allowed = mode === "local" || piece?.color === playerColor;
    if (ownTurn && allowed) {
      setSelected(square);
      setTargets(legalTargets(chess, square));
    } else {
      setSelected(null);
      setTargets([]);
    }
  }

  function completePromotion(piece: "q" | "r" | "b" | "n") {
    if (!pendingPromo) return;
    const chess = chessRef.current;
    if (chess) {
      try {
        const move = chess.move({ from: pendingPromo.from, to: pendingPromo.to, promotion: piece });
        if (move) setSnap(snapshot(chess));
      } catch {
        // The picker only opens for legal moves; ignore unexpected errors.
      }
    }
    setPendingPromo(null);
    setSelected(null);
    setTargets([]);
  }

  function undo() {
    if (thinking || pendingPromo || resigned) return;
    const chess = chessRef.current;
    if (!chess || chess.history().length === 0) return;
    const plies = mode === "computer" ? (snap.turn === playerColor ? 2 : 1) : 1;
    for (let i = 0; i < plies && chess.history().length > 0; i++) chess.undo();
    setSelected(null);
    setTargets([]);
    setSnap(snapshot(chess));
  }

  function flip() {
    setOrientation((current) => (current === "w" ? "b" : "w"));
  }

  function resign() {
    if (result) return;
    const loser: Color = mode === "computer" ? playerColor : snap.turn;
    setResigned(loser);
    setSelected(null);
    setTargets([]);
    setPendingPromo(null);
  }

  const topColor: Color = orientation === "w" ? "b" : "w";
  const bottomColor: Color = orientation;

  const resultInfo = result ? describeResult(result, whiteName, blackName, mode, playerColor) : null;

  let statusText = "";
  if (thinking) {
    statusText = "Computer is thinking";
  } else if (mode === "computer") {
    if (snap.turn === playerColor) statusText = snap.inCheck ? "Check: your move" : "Your move";
    else statusText = "Computer's move";
  } else {
    const side = snap.turn === "w" ? "White" : "Black";
    statusText = snap.inCheck ? `Check: ${side} to move` : `${side} to move`;
  }

  return (
    <div className="game-screen">
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={onExit} aria-label="Back to game setup">
          <IconChevronLeft size={24} />
        </button>
        <div className="topbar-title">
          <span className="topbar-title-main">
            {mode === "computer" ? "vs Computer" : "Two Players"}
          </span>
          <span className="topbar-title-sub">
            {mode === "computer"
              ? `${DIFFICULTIES[difficulty].label} · ${playerColor === "w" ? "White" : "Black"}`
              : "Pass and play"}
          </span>
        </div>
        <button type="button" className="icon-btn" onClick={rematch} aria-label="Start a new game">
          <IconRefresh size={20} />
        </button>
      </header>

      <PlayerRow
        color={topColor}
        name={topColor === "w" ? whiteName : blackName}
        meta={topColor === "w" ? whiteMeta : blackMeta}
        active={!result && !thinking && snap.turn === topColor}
      />

      <div className="board-wrap">
        <Board
          board={snap.board}
          orientation={orientation}
          selected={selected}
          targets={targets}
          lastMove={snap.lastMove}
          checkSquare={snap.checkSquare}
          onSquarePress={onSquarePress}
          interactive={boardEnabled}
          label="Game board"
        />
      </div>

      <PlayerRow
        color={bottomColor}
        name={bottomColor === "w" ? whiteName : blackName}
        meta={bottomColor === "w" ? whiteMeta : blackMeta}
        active={!result && !thinking && snap.turn === bottomColor}
      />

      {resultInfo ? (
        <div className="result-card" role="status">
          <div className="result-title">{resultInfo.title}</div>
          <div className="result-detail">{resultInfo.detail}</div>
          <div className="result-actions">
            <button type="button" className="btn btn-primary" onClick={rematch}>
              Play again
            </button>
            <button type="button" className="btn btn-secondary" onClick={onExit}>
              Change settings
            </button>
          </div>
        </div>
      ) : (
        <div className="game-footer">
          <div
            className={`status-row ${snap.inCheck && !thinking ? "status-check" : ""}`}
            role="status"
            aria-live="polite"
          >
            {thinking && <span className="spinner" aria-hidden="true" />}
            <span>{statusText}</span>
          </div>
          <div className="game-controls">
            <button
              type="button"
              className="ctrl-btn"
              onClick={undo}
              disabled={snap.history.length === 0 || thinking}
            >
              <IconUndo size={19} />
              <span>Undo</span>
            </button>
            <button type="button" className="ctrl-btn" onClick={flip}>
              <IconFlip size={19} />
              <span>Flip</span>
            </button>
            <button type="button" className="ctrl-btn ctrl-danger" onClick={resign}>
              <IconFlag size={19} />
              <span>Resign</span>
            </button>
          </div>
        </div>
      )}

      {pendingPromo && chessRef.current && (
        <PromotionPicker
          color={chessRef.current.turn()}
          onPick={completePromotion}
          onCancel={() => {
            setPendingPromo(null);
            setSelected(null);
            setTargets([]);
          }}
        />
      )}
    </div>
  );
}
