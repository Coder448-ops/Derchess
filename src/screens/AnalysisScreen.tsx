import { useEffect, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import Board from "../components/Board";
import DetailHeader from "../components/DetailHeader";
import PromotionPicker from "../components/PromotionPicker";
import { IconFlip, IconRefresh, IconUndo } from "../components/Icons";
import { analysePosition, warmupEngine } from "../lib/engine";
import { legalTargets, moveToSan, snapshot, type Snapshot } from "../lib/chess-utils";

interface EvalState {
  loading: boolean;
  text: string;
  bestSan: string | null;
  whitePct: number | null;
  unavailable: boolean;
}

const EMPTY_EVAL: EvalState = {
  loading: false,
  text: "—",
  bestSan: null,
  whitePct: null,
  unavailable: false,
};

export default function AnalysisScreen() {
  const chessRef = useRef<Chess | null>(null);
  if (!chessRef.current) chessRef.current = new Chess();

  const [snap, setSnap] = useState<Snapshot>(() => snapshot(chessRef.current as Chess));
  const [orientation, setOrientation] = useState<"w" | "b">("w");
  const [selected, setSelected] = useState<string | null>(null);
  const [targets, setTargets] = useState<{ to: string; capture: boolean }[]>([]);
  const [pendingPromo, setPendingPromo] = useState<{ from: string; to: string } | null>(null);
  const [evaluation, setEvaluation] = useState<EvalState>(EMPTY_EVAL);
  const evalToken = useRef(0);

  useEffect(() => {
    void warmupEngine();
  }, []);

  useEffect(() => {
    const token = ++evalToken.current;
    const fen = snap.fen;
    const turn = snap.turn;
    setEvaluation((previous) => ({ ...previous, loading: true }));

    analysePosition(fen)
      .then((reply) => {
        if (token !== evalToken.current) return;
        if (!reply || !reply.move) {
          setEvaluation({
            loading: false,
            text: "—",
            bestSan: null,
            whitePct: null,
            unavailable: true,
          });
          return;
        }

        let text: string;
        let whitePct: number;
        if (reply.mate !== undefined) {
          const mateForWhite = turn === "w" ? reply.mate : -reply.mate;
          text = `Mate in ${Math.abs(mateForWhite)}`;
          whitePct = mateForWhite > 0 ? 100 : 0;
        } else {
          const cp = (reply.score ?? 0) * (turn === "w" ? 1 : -1);
          const pawns = cp / 100;
          text = `${pawns >= 0 ? "+" : "−"}${Math.abs(pawns).toFixed(2)}`;
          whitePct = Math.max(4, Math.min(96, Math.round(100 / (1 + Math.exp(-cp / 350)))));
        }

        setEvaluation({
          loading: false,
          text,
          bestSan: moveToSan(fen, reply.move),
          whitePct,
          unavailable: false,
        });
      })
      .catch(() => {
        if (token !== evalToken.current) return;
        setEvaluation({
          loading: false,
          text: "—",
          bestSan: null,
          whitePct: null,
          unavailable: true,
        });
      });

    return () => {
      evalToken.current += 1;
    };
  }, [snap.fen, snap.turn]);

  function makeMove(from: string, to: string, promotion?: string) {
    const chess = chessRef.current;
    if (!chess) return;
    setSelected(null);
    setTargets([]);
    setPendingPromo(null);
    try {
      const move = chess.move({ from, to, promotion });
      if (move) setSnap(snapshot(chess));
    } catch {
      // Illegal move: keep the position as it is.
    }
  }

  function onSquarePress(square: string) {
    if (pendingPromo) return;
    const chess = chessRef.current;
    if (!chess) return;

    if (selected) {
      const isTarget = targets.some((target) => target.to === square);
      if (isTarget) {
        const piece = chess.get(selected as Square);
        const promotionRow = piece?.color === "w" ? "8" : "1";
        if (piece?.type === "p" && square[1] === promotionRow) {
          setPendingPromo({ from: selected, to: square });
          return;
        }
        makeMove(selected, square);
        return;
      }
      if (selected === square) {
        setSelected(null);
        setTargets([]);
        return;
      }
    }

    const piece = chess.get(square as Square);
    if (piece && piece.color === chess.turn()) {
      setSelected(square);
      setTargets(legalTargets(chess, square));
    } else {
      setSelected(null);
      setTargets([]);
    }
  }

  function completePromotion(piece: "q" | "r" | "b" | "n") {
    if (!pendingPromo) return;
    const { from, to } = pendingPromo;
    setPendingPromo(null);
    makeMove(from, to, piece);
  }

  function undo() {
    if (pendingPromo) return;
    const chess = chessRef.current;
    if (!chess || chess.history().length === 0) return;
    chess.undo();
    setSelected(null);
    setTargets([]);
    setSnap(snapshot(chess));
  }

  function reset() {
    const chess = new Chess();
    chessRef.current = chess;
    setSnap(snapshot(chess));
    setSelected(null);
    setTargets([]);
    setPendingPromo(null);
  }

  const scoreText = evaluation.loading ? "Thinking…" : evaluation.text;

  return (
    <div className="screen analysis-screen">
      <DetailHeader title="Analysis" backHref="#/" />
      <p className="analysis-sub">Move pieces for both sides. The engine shows who is better.</p>

      <div className="board-wrap">
        <Board
          board={snap.board}
          orientation={orientation}
          selected={selected}
          targets={targets}
          lastMove={snap.lastMove}
          checkSquare={snap.checkSquare}
          onSquarePress={onSquarePress}
          interactive={!pendingPromo}
          label="Analysis board"
        />
      </div>

      <div className="eval-card" aria-live="polite">
        <div className="eval-top">
          <div>
            <div className="eyebrow">EVALUATION</div>
            <div className="eval-score">{scoreText}</div>
          </div>
          <div className="eval-best">
            {evaluation.loading ? (
              <span className="spinner" aria-hidden="true" />
            ) : evaluation.unavailable ? (
              <span>Engine not available</span>
            ) : evaluation.bestSan ? (
              <span>
                Best move <strong>{evaluation.bestSan}</strong>
              </span>
            ) : (
              <span>—</span>
            )}
          </div>
        </div>
        {evaluation.whitePct !== null && (
          <div className="eval-bar" aria-hidden="true">
            <div className="eval-bar-white" style={{ width: `${evaluation.whitePct}%` }} />
          </div>
        )}
        {evaluation.unavailable && (
          <p className="eval-note">
            The engine could not start on this device. You can still move the pieces freely.
          </p>
        )}
      </div>

      <div className="game-controls analysis-controls">
        <button
          type="button"
          className="ctrl-btn"
          onClick={undo}
          disabled={snap.history.length === 0}
        >
          <IconUndo size={19} />
          <span>Undo</span>
        </button>
        <button
          type="button"
          className="ctrl-btn"
          onClick={() => setOrientation((current) => (current === "w" ? "b" : "w"))}
        >
          <IconFlip size={19} />
          <span>Flip</span>
        </button>
        <button type="button" className="ctrl-btn" onClick={reset}>
          <IconRefresh size={19} />
          <span>Reset</span>
        </button>
      </div>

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
