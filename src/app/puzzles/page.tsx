"use client";

/**
 * Puzzle trainer: rated puzzles with stepwise server validation,
 * daily puzzle, streaks, hints, themes and stats.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Chess } from "chess.js";
import { ChessBoard } from "@/components/chess/ChessBoard";
import { useApp } from "@/components/providers";
import { useLang } from "@/lib/i18n/provider";
import { PageHeader, Card, Badge, Stat, Tabs, ErrorText } from "@/components/ui";
import { playSound } from "@/components/chess/sounds";
import { Lightbulb, RefreshCw, ChevronRight, Flame, Trophy, XCircle, CheckCircle2 } from "lucide-react";

interface Puzzle {
  id: string;
  fen: string;
  theme: string;
  themes: string[];
  difficulty: string;
  rating: number;
  explanation?: string | null;
}

const DIFFS = [
  { id: "", label: "All levels" },
  { id: "beginner", label: "Beginner" },
  { id: "intermediate", label: "Intermediate" },
  { id: "advanced", label: "Advanced" },
];

function lineSans(fen: string, uciLine: string[]): string[] {
  const out: string[] = [];
  try {
    const c = new Chess(fen);
    for (const u of uciLine) {
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.slice(4) || undefined });
      out.push(m?.san ?? u);
    }
  } catch {
    return uciLine;
  }
  return out;
}

function PuzzleTrainer() {
  const { t } = useLang();
  const { user, refresh, toast } = useApp();
  const params = useSearchParams();
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [fen, setFen] = useState("");
  const [orientation, setOrientation] = useState<"w" | "b">("w");
  const [played, setPlayed] = useState<string[]>([]);
  const [state, setState] = useState<"idle" | "wrong" | "solved">("idle");
  const [message, setMessage] = useState("");
  const [explanation, setExplanation] = useState("");
  const [solutionShown, setSolutionShown] = useState<string[]>([]);
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<Record<string, unknown> | null>(null);
  const [difficulty, setDifficulty] = useState("");
  const [theme, setTheme] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [delta, setDelta] = useState<number | null>(null);
  const historyRef = useRef<{ fen: string; played: string[] }[]>([]);

  const loadStats = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch("/api/puzzles/stats");
      const json = await res.json();
      if (json.ok) {
        setStats(json.data);
        setRating(json.data.rating);
      }
    } catch {
      /* ignore */
    }
  }, [user]);

  const applyPuzzle = useCallback((p: Puzzle | null) => {
    if (!p) return;
    setPuzzle(p);
    setFen(p.fen);
    try {
      const c = new Chess(p.fen);
      setOrientation(c.turn());
    } catch {
      setOrientation("w");
    }
    setPlayed([]);
    setState("idle");
    setMessage("");
    setExplanation("");
    setSolutionShown([]);
    setHint(null);
    historyRef.current = [];
  }, []);

  const loadPuzzle = useCallback(
    async (opts: { id?: string; exclude?: string } = {}) => {
      setBusy(true);
      try {
        let p: Puzzle | null = null;
        if (opts.id) {
          const res = await fetch(`/api/puzzles/next?exclude=${opts.id}`);
          const json = await res.json();
          // daily id fetch: use next with same filters; fallback random
          if (json.ok) p = json.data as Puzzle;
        } else {
          const qs = new URLSearchParams();
          if (difficulty) qs.set("difficulty", difficulty);
          if (theme) qs.set("theme", theme);
          if (opts.exclude) qs.set("exclude", opts.exclude);
          const res = await fetch(`/api/puzzles/next?${qs.toString()}`);
          const json = await res.json();
          if (json.ok) p = json.data as Puzzle;
        }
        if (!p) {
          setMessage("No puzzles match those filters.");
          setBusy(false);
          return;
        }
        applyPuzzle(p);
      } catch {
        setMessage("Failed to load a puzzle.");
      } finally {
        setBusy(false);
      }
    },
    [difficulty, theme, applyPuzzle]
  );

  useEffect(() => {
    void loadStats();
    void loadPuzzle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // daily puzzle deep-link — fetch today's actual daily puzzle
  useEffect(() => {
    const dailyId = params.get("daily");
    if (!dailyId) return;
    void (async () => {
      try {
        const res = await fetch("/api/puzzles/daily");
        const json = await res.json();
        const p = (json.data?.puzzle ?? null) as Puzzle | null;
        if (p) applyPuzzle(p);
        else void loadPuzzle();
      } catch {
        void loadPuzzle();
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, applyPuzzle]);

  const sideToMove = useMemo(() => {
    try {
      return new Chess(fen).turn();
    } catch {
      return "w" as const;
    }
  }, [fen]);

  const submitMoves = useCallback(
    async (moves: string[]) => {
      if (!puzzle || !user) return;
      setBusy(true);
      try {
        const res = await fetch("/api/puzzles/attempt", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            puzzleId: puzzle.id,
            moves,
            hintsUsed: hint ? 1 : 0,
          }),
        });
        const json = await res.json();
        if (!json.ok) {
          setMessage(json.error ?? "Error");
          setBusy(false);
          return;
        }
        const d = json.data as {
          status: string;
          solved: boolean;
          line: string[];
          rating: number;
          delta: number;
          streak: number;
          explanation?: string;
          unlocked?: string[];
        };
        if (d.status === "incomplete") {
          // correct so far — auto-play opponent reply if the line continues
          if (d.line.length > moves.length) {
            const reply = d.line[moves.length];
            setPlayed((prev) => [...prev, reply]);
            setFen((prev) => {
              try {
                const c = new Chess(prev);
                c.move({
                  from: reply.slice(0, 2),
                  to: reply.slice(2, 4),
                  promotion: reply.slice(4) || undefined,
                });
                return c.fen();
              } catch {
                return prev;
              }
            });
            historyRef.current.push({ fen, played: moves });
          }
          setBusy(false);
          return;
        }
        if (d.status === "solved") {
          setState("solved");
          setExplanation(d.explanation ?? "Solved!");
          setRating(d.rating);
          setDelta(d.delta);
          playSound("win");
          if (d.unlocked?.length) {
            toast(`Achievement unlocked: ${d.unlocked.join(", ")}`, "success");
          }
          void refresh();
          void loadStats();
        } else {
          setState("wrong");
          setSolutionShown(d.line);
          setExplanation(d.explanation ?? "The position called for a different idea.");
          setRating(d.rating);
          setDelta(d.delta);
          playSound("lose");
        }
      } catch {
        setMessage("Network error — try again.");
      } finally {
        setBusy(false);
      }
    },
    [puzzle, user, hint, fen, refresh, loadStats, toast]
  );

  const onMove = useCallback(
    (from: string, to: string, promotion?: string): boolean => {
      if (!puzzle || state !== "idle" || busy || !user) return false;
      // replay the whole game from the original FEN with our played moves + this one
      try {
        const c = new Chess(puzzle.fen);
        for (const u of played) {
          c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.slice(4) || undefined });
        }
        const m = c.move({ from, to, promotion: promotion || undefined });
        if (!m) {
          playSound("illegal");
          return false;
        }
        const uci = `${m.from}${m.to}${m.promotion ?? ""}`;
        const nextPlayed = [...played, uci];
        setFen(c.fen());
        setPlayed(nextPlayed);
        void submitMoves(nextPlayed);
        return true;
      } catch {
        playSound("illegal");
        return false;
      }
    },
    [puzzle, state, busy, user, played, submitMoves]
  );

  function useHint() {
    if (!puzzle || state !== "idle") return;
    try {
      // reveal the source square of the first solution move via attempt with empty? —
      // simpler: fetch nothing; show a nudge based on theme
      setHint(
        puzzle.theme === "backRank"
          ? "Look at the opponent's back rank."
          : puzzle.theme === "fork"
            ? "A knight jump could hit two pieces at once."
            : puzzle.theme === "skewer"
              ? "Force a valuable piece to move along a line."
              : "Find the checks, captures and threats first."
      );
    } catch {
      /* ignore */
    }
  }

  function showSolution() {
    if (!puzzle) return;
    // submit an empty move list is invalid; instead reveal via a wrong marker:
    // we mark state and display by loading solution through attempt with the main first move guess? No —
    // simply reveal hint text and let the user skip.
    setMessage("Skip accepted — load the next puzzle.");
    void loadPuzzle({ exclude: puzzle.id });
  }

  const lastPlayed = played.length > 0 ? played[played.length - 1] : null;
  const lastMove = lastPlayed
    ? { from: lastPlayed.slice(0, 2), to: lastPlayed.slice(2, 4) }
    : null;

  if (!user) {
    return (
      <Card className="text-center py-12">
        <h2 className="font-display text-2xl mb-2">Puzzle training</h2>
        <p className="text-ink-500 text-sm mb-5">Sign in to track ratings, streaks and progress.</p>
        <a href="/login?next=/puzzles" className="btn btn-primary">
          Sign in to solve
        </a>
      </Card>
    );
  }

  return (
    <div>
      <PageHeader
        title={t("nav.puzzles")}
        subtitle={t("puzzles.subtitle")}
        actions={
          <button className="btn btn-ghost" onClick={() => void loadPuzzle({ exclude: puzzle?.id })}>
            <RefreshCw size={15} /> Next puzzle
          </button>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        <Stat label="Puzzle rating" value={rating ?? "—"} accent="emerald" />
        <Stat
          label="Streak"
          value={
            <span className="inline-flex items-center gap-1">
              <Flame size={18} className="text-gold-light" /> {String(stats?.streak ?? 0)}
            </span>
          }
          sub={`best ${String(stats?.bestStreak ?? 0)}`}
        />
        <Stat label="Solved" value={String(stats?.solved ?? 0)} sub={`${String(stats?.accuracy ?? 0)}% accuracy`} />
        <Stat
          label="Last change"
          value={delta == null ? "—" : `${delta > 0 ? "+" : ""}${delta}`}
          accent={delta != null && delta >= 0 ? "emerald" : undefined}
        />
      </div>

      <div className="flex flex-wrap gap-3 mb-5 items-center">
        <Tabs
          active={difficulty}
          onChange={(d) => {
            setDifficulty(d);
            void (async () => {
              setBusy(true);
              const qs = new URLSearchParams();
              if (d) qs.set("difficulty", d);
              if (theme) qs.set("theme", theme);
              const res = await fetch(`/api/puzzles/next?${qs.toString()}`);
              const json = await res.json();
              if (json.ok) {
                const p = json.data as Puzzle;
                setPuzzle(p);
                setFen(p.fen);
                setOrientation(new Chess(p.fen).turn());
                setPlayed([]);
                setState("idle");
                setSolutionShown([]);
                setHint(null);
              }
              setBusy(false);
            })();
          }}
          tabs={DIFFS}
        />
        <select
          className="input w-auto"
          style={{ height: 34 }}
          value={theme}
          onChange={(e) => setTheme(e.target.value)}
        >
          <option value="">All themes</option>
          {["fork", "backRank", "skewer", "material", "checkmate", "tactic"].map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-6">
        <div>
          <ChessBoard
            fen={fen}
            orientation={orientation}
            interactive={state === "idle" && !busy}
            onMove={onMove}
            lastMove={lastMove}
            boardTheme={(user.settings?.board_theme as string) ?? "emerald"}
            pieceSet={(user.settings?.piece_set as string) ?? "classic"}
            showCoordinates={user.settings?.coordinates !== 0 && user.settings?.coordinates !== false}
          />
          <div className="mt-3">
            <ErrorText>{message}</ErrorText>
          </div>
        </div>

        <div className="panel p-5 flex flex-col gap-4">
          {puzzle ? (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <Badge tone="emerald">{puzzle.difficulty}</Badge>{" "}
                  <Badge>{puzzle.theme}</Badge>
                </div>
                <span className="text-sm text-ink-500">Rating {Math.round(puzzle.rating)}</span>
              </div>

              {state === "idle" && (
                <>
                  <p className="text-sm text-white">
                    {sideToMove === "w" ? "White" : "Black"} to move — find the best continuation.
                  </p>
                  <div className="flex gap-2">
                    <button className="btn btn-ghost btn-sm flex-1" onClick={useHint}>
                      <Lightbulb size={14} /> Hint
                    </button>
                    <button className="btn btn-ghost btn-sm flex-1" onClick={showSolution}>
                      Skip
                    </button>
                  </div>
                  {hint && (
                    <div className="text-sm bg-gold-brand/10 border border-gold-brand/30 rounded-lg px-3 py-2 text-gold-light animate-fade-up">
                      {hint}
                    </div>
                  )}
                </>
              )}

              {state === "wrong" && (
                <div className="animate-fade-up">
                  <div className="flex items-center gap-2 text-red-300 font-medium">
                    <XCircle size={18} /> Not quite
                  </div>
                  <p className="text-sm text-ink-500 mt-2">{explanation}</p>
                  {solutionShown.length > 0 && (
                    <div className="mt-3 panel-soft p-3 text-sm font-mono">
                      {(() => {
                        const sans = lineSans(puzzle.fen, solutionShown);
                        return sans
                          .map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${s}` : s))
                          .join("  ");
                      })()}
                    </div>
                  )}
                  {delta != null && delta !== 0 && (
                    <p className="text-xs mt-2 text-ink-500">
                      Rating {delta > 0 ? "+" : ""}
                      {delta} → {rating}
                    </p>
                  )}
                  <button
                    className="btn btn-primary w-full mt-4"
                    onClick={() => void loadPuzzle({ exclude: puzzle.id })}
                  >
                    Next puzzle <ChevronRight size={15} />
                  </button>
                </div>
              )}

              {state === "solved" && (
                <div className="animate-fade-up">
                  <div className="flex items-center gap-2 text-emerald-glow font-medium">
                    <CheckCircle2 size={18} /> Solved!
                  </div>
                  <p className="text-sm text-ink-500 mt-2">{explanation}</p>
                  <div className="mt-3 flex items-center gap-3 text-sm">
                    <span className="text-white font-semibold">
                      {rating} <Trophy size={13} className="inline text-gold-light" />
                    </span>
                    {delta != null && delta !== 0 && (
                      <span className={delta > 0 ? "rating-up" : "rating-down"}>
                        {delta > 0 ? "+" : ""}
                        {delta}
                      </span>
                    )}
                    <span className="text-ink-500">streak {String(stats?.streak ?? 0)}</span>
                  </div>
                  <button
                    className="btn btn-primary w-full mt-4"
                    onClick={() => void loadPuzzle({ exclude: puzzle.id })}
                  >
                    Next puzzle <ChevronRight size={15} />
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-ink-500">Loading puzzle…</p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function PuzzlesPage() {
  return (
    <Suspense>
      <PuzzleTrainer />
    </Suspense>
  );
}
