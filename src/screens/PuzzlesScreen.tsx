import { useEffect, useRef, useState } from "react";
import { Chess, type Move, type Square } from "chess.js";
import Board from "../components/Board";
import DetailHeader from "../components/DetailHeader";
import PromotionPicker from "../components/PromotionPicker";
import {
  IconArrowRight,
  IconCheck,
  IconChevronRight,
  IconHint,
  IconRefresh,
  IconSpark,
} from "../components/Icons";
import { PUZZLES, getNextPuzzleId, getPuzzle, type Puzzle } from "../lib/puzzles";
import { legalTargets, snapshot, type Snapshot } from "../lib/chess-utils";
import { getSolvedPuzzles, markPuzzleSolved } from "../lib/storage";

export default function PuzzlesScreen({ id }: { id?: string }) {
  if (!id) return <PuzzleList />;
  const puzzle = getPuzzle(id);
  if (!puzzle) {
    return (
      <div className="screen detail-screen">
        <DetailHeader title="Puzzle" backHref="#/puzzles" />
        <div className="empty-card">
          <h2>Puzzle not found</h2>
          <p>This puzzle does not exist.</p>
          <a className="btn btn-primary" href="#/puzzles">
            Back to puzzles
          </a>
        </div>
      </div>
    );
  }
  return <PuzzlePlayer key={puzzle.id} puzzle={puzzle} />;
}

function PuzzleList() {
  const [solved, setSolved] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setSolved(getSolvedPuzzles());
  }, []);

  const count = PUZZLES.filter((puzzle) => solved[puzzle.id]).length;

  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Puzzles</h1>
        <p>Checkmates and tactics. Solve them offline, one by one.</p>
      </header>
      <div className="progress-row">
        <div className="progress">
          <div
            className="progress-fill"
            style={{ width: `${(count / PUZZLES.length) * 100}%` }}
          />
        </div>
        <span className="progress-label">
          {count} / {PUZZLES.length}
        </span>
      </div>
      <div className="list">
        {PUZZLES.map((puzzle, index) => {
          const done = Boolean(solved[puzzle.id]);
          return (
            <a
              key={puzzle.id}
              className={`list-card ${done ? "is-done" : ""}`}
              href={`#/puzzle/${puzzle.id}`}
            >
              <span className={`list-badge ${done ? "badge-done" : ""}`}>
                {done ? <IconCheck size={18} /> : String(index + 1).padStart(2, "0")}
              </span>
              <span className="list-main">
                <span className="list-title">{puzzle.title}</span>
                <span className="list-meta">
                  {puzzle.goal} · {puzzle.theme}
                </span>
              </span>
              <span className={`level-pill level-${puzzle.level}`}>{puzzle.level}</span>
              <IconChevronRight size={18} className="list-chevron" />
            </a>
          );
        })}
      </div>
    </div>
  );
}

function PuzzlePlayer({ puzzle }: { puzzle: Puzzle }) {
  const chessRef = useRef<Chess | null>(null);
  if (!chessRef.current) chessRef.current = new Chess(puzzle.fen);

  const [snap, setSnap] = useState<Snapshot>(() => snapshot(chessRef.current as Chess));
  const [step, setStep] = useState(0);
  const [solved, setSolved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [wrong, setWrong] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [targets, setTargets] = useState<{ to: string; capture: boolean }[]>([]);
  const [pendingPromo, setPendingPromo] = useState<{ from: string; to: string } | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  function reset() {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    const chess = new Chess(puzzle.fen);
    chessRef.current = chess;
    setSnap(snapshot(chess));
    setStep(0);
    setSolved(false);
    setBusy(false);
    setMessage(null);
    setWrong(0);
    setShowHint(false);
    setSelected(null);
    setTargets([]);
    setPendingPromo(null);
  }

  function playUserMove(from: string, to: string, promotion?: string) {
    if (solved || busy) return;
    const chess = chessRef.current;
    if (!chess) return;
    const expected = puzzle.line[step];
    let move: Move | null = null;
    try {
      move = chess.move({ from, to, promotion });
    } catch {
      move = null;
    }
    setSelected(null);
    setTargets([]);
    setPendingPromo(null);
    if (!move) return;

    if (move.san !== expected) {
      chess.undo();
      setMessage("Not quite. Try another move.");
      setWrong((value) => value + 1);
      return;
    }

    setMessage(null);
    const nextStep = step + 1;
    setStep(nextStep);
    setSnap(snapshot(chess));

    if (nextStep >= puzzle.line.length) {
      setSolved(true);
      markPuzzleSolved(puzzle.id);
      return;
    }

    setBusy(true);
    const reply = puzzle.line[nextStep];
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      const activeChess = chessRef.current;
      if (!activeChess) return;
      try {
        activeChess.move(reply);
      } catch {
        // Lines are checked by the tests; never freeze on bad data.
      }
      const afterStep = nextStep + 1;
      setStep(afterStep);
      setSnap(snapshot(activeChess));
      setBusy(false);
      if (afterStep >= puzzle.line.length) {
        setSolved(true);
        markPuzzleSolved(puzzle.id);
      }
    }, 480);
  }

  function onSquarePress(square: string) {
    if (solved || busy || pendingPromo) return;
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
        playUserMove(selected, square);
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
    playUserMove(from, to, piece);
  }

  const sideName = snap.turn === "w" ? "White" : "Black";
  const boardEnabled = !solved && !busy && !pendingPromo;

  return (
    <div className="screen detail-screen">
      <DetailHeader title={puzzle.title} backHref="#/puzzles" />
      <div className="puzzle-meta">
        <span className="chip chip-accent">
          <IconSpark size={13} /> {puzzle.goal}
        </span>
        <span className="chip">{puzzle.theme}</span>
      </div>

      <div className={`board-wrap ${wrong > 0 ? "shake" : ""}`} key={wrong}>
        <Board
          board={snap.board}
          orientation={puzzle.orientation}
          selected={selected}
          targets={targets}
          lastMove={snap.lastMove}
          checkSquare={snap.checkSquare}
          onSquarePress={onSquarePress}
          interactive={boardEnabled}
          label="Puzzle board"
        />
      </div>

      {solved ? (
        <div className="solved-card" role="status">
          <span className="solved-icon">
            <IconCheck size={22} />
          </span>
          <div>
            <div className="solved-title">Solved!</div>
            <div className="solved-text">
              {puzzle.title} · {puzzle.goal}
            </div>
          </div>
        </div>
      ) : (
        <div className="puzzle-status" role="status" aria-live="polite">
          {busy ? "Opponent replies…" : message ?? `${sideName} to move`}
        </div>
      )}

      {showHint && !solved && (
        <div className="hint-box">
          <IconHint size={16} />
          <span>{puzzle.hint}</span>
        </div>
      )}

      {solved ? (
        <div className="puzzle-actions">
          <a
            className="btn btn-primary btn-block"
            href={`#/puzzle/${getNextPuzzleId(puzzle.id)}`}
          >
            Next puzzle <IconArrowRight size={18} />
          </a>
          <div className="puzzle-actions-row">
            <button type="button" className="btn btn-secondary" onClick={reset}>
              Play again
            </button>
            <a className="btn btn-secondary" href="#/puzzles">
              All puzzles
            </a>
          </div>
        </div>
      ) : (
        <div className="puzzle-actions-row">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowHint((value) => !value)}
          >
            <IconHint size={17} /> {showHint ? "Hide hint" : "Hint"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={reset}>
            <IconRefresh size={17} /> Reset
          </button>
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
