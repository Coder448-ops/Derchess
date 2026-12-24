"use client";

/**
 * Stockfish analysis: import any game (PGN or your history), evaluate every
 * position with the browser engine, show an eval graph, classify blunders
 * and generate a coach summary.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { ChessBoard } from "@/components/chess/ChessBoard";
import { useApp } from "@/components/providers";
import { useLang } from "@/lib/i18n/provider";
import { PageHeader, Card, Badge, ErrorText, EmptyState } from "@/components/ui";
import { analyze, stopEngine } from "@/lib/engine/client";
import {
  Play,
  Pause,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  TrendingUp,
  FileText,
  Loader2,
  Sparkles,
} from "lucide-react";

interface PlyEval {
  ply: number;
  fenBefore: string;
  playedUci: string | null;
  playedSan: string;
  bestUci: string | null;
  bestSan: string;
  /** score for the mover in centipawns (positive = good for mover) */
  score: number;
  /** mover's eval loss vs best move, centipawns */
  cpLoss: number;
  mate: boolean;
}

interface GameMove {
  san: string;
  from: string;
  to: string;
  promotion?: string;
  fen: string;
}

interface ImportableGame {
  id: string;
  timeControl: string;
  result: string | null;
  white: { username: string };
  black: { username: string };
  createdAt: number;
  opening: string | null;
}

const CLASS_LIMITS = { blunder: 300, mistake: 150, inaccuracy: 60 } as const;

function classify(cpLoss: number): "best" | "good" | "inaccuracy" | "mistake" | "blunder" {
  if (cpLoss >= CLASS_LIMITS.blunder) return "blunder";
  if (cpLoss >= CLASS_LIMITS.mistake) return "mistake";
  if (cpLoss >= CLASS_LIMITS.inaccuracy) return "inaccuracy";
  if (cpLoss >= 20) return "good";
  return "best";
}

function scoreToDisplay(cp: number, forWhite: boolean): string {
  const v = forWhite ? cp : -cp;
  if (Math.abs(v) >= 10000) {
    const m = Math.ceil((10000 - Math.abs(v)) / 100) || 1;
    return v > 0 ? `M${m}` : `-M${m}`;
  }
  return (v / 100).toFixed(1);
}

export default function AnalysisPage() {
  const { t } = useLang();
  const { user } = useApp();
  const [moves, setMoves] = useState<GameMove[]>([]);
  const [fens, setFens] = useState<string[]>([]); // fens[0] = start
  const [labels, setLabels] = useState<string[]>([]); // SANs
  const [startFen, setStartFen] = useState<string>(new Chess().fen());
  const [title, setTitle] = useState("Analysis");
  const [pgnInput, setPgnInput] = useState("");
  const [myGames, setMyGames] = useState<ImportableGame[]>([]);
  const [ply, setPly] = useState(0); // 0 = start position
  const [evals, setEvals] = useState<PlyEval[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [depth, setDepth] = useState(12);
  const [error, setError] = useState("");
  const [coach, setCoach] = useState("");
  const [coachLoading, setCoachLoading] = useState(false);
  const [showBlunderList, setShowBlunderList] = useState(false);
  const abortRef = useRef(false);

  // load recent games
  useEffect(() => {
    if (!user) return;
    void (async () => {
      try {
        const res = await fetch("/api/games?limit=12");
        const json = await res.json();
        if (json.ok) setMyGames(json.data.games ?? []);
      } catch {
        /* ignore */
      }
    })();
  }, [user]);

  const loadMoves = useCallback((ms: GameMove[], fen0: string, name: string) => {
    stopEngine();
    abortRef.current = true;
    setRunning(false);
    setEvals([]);
    setProgress(0);
    setCoach("");
    setMoves(ms);
    setStartFen(fen0);
    setLabels(ms.map((m) => m.san));
    const fs = [fen0];
    for (const m of ms) fs.push(m.fen);
    setFens(fs);
    setPly(0);
    setTitle(name);
    setError("");
  }, []);

  const importPgn = useCallback(() => {
    try {
      const c = new Chess();
      c.loadPgn(pgnInput);
      const history = c.history({ verbose: true });
      if (history.length === 0) {
        setError("No moves found in that PGN.");
        return;
      }
      // rebuild fens by replaying
      const replay = new Chess();
      const ms: GameMove[] = [];
      const fs: string[] = [replay.fen()];
      for (const h of history) {
        const m = replay.move(h);
        if (!m) break;
        ms.push({
          san: m.san,
          from: m.from,
          to: m.to,
          promotion: m.promotion,
          fen: replay.fen(),
        });
        fs.push(replay.fen());
      }
      loadMoves(ms, fs[0], "Imported PGN");
      setPgnInput("");
    } catch {
      setError("Could not parse that PGN.");
    }
  }, [pgnInput, loadMoves]);

  const loadGame = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/games/${id}`);
        const json = await res.json();
        if (!json.ok) {
          setError(json.error ?? "Could not load game.");
          return;
        }
        const d = json.data as {
          game: { white: { username: string }; black: { username: string }; timeControl: string; opening: string | null };
          moves: GameMove[];
          fen: string;
        };
        if (d.moves.length === 0) {
          setError("That game has no moves yet.");
          return;
        }
        const startFen = d.moves[0]?.fen
          ? (() => {
              // reconstruct start by replaying backwards is complex — use initial from first move inverse:
              return new Chess().fen(); // default start; refined below
            })()
          : new Chess().fen();
        // Prefer replaying from standard start when possible; else use API start
        void startFen;
        const res2 = await fetch(`/api/games/${id}`);
        const json2 = await res2.json();
        const initial = (json2.data?.initialFen as string) || new Chess().fen();
        loadMoves(
          d.moves,
          initial,
          `vs ${d.game.white.username === user?.username ? d.game.black.username : d.game.white.username} · ${d.game.timeControl}`
        );
      } catch {
        setError("Failed to load game.");
      }
    },
    [loadMoves, user]
  );

  // keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      if (e.key === "ArrowLeft") setPly((p) => Math.max(0, p - 1));
      if (e.key === "ArrowRight") setPly((p) => Math.min(labels.length, p + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [labels.length]);

  const currentFen = fens[ply] ?? startFen;
  const lastMove =
    ply > 0 && moves[ply - 1]
      ? { from: moves[ply - 1].from, to: moves[ply - 1].to }
      : null;

  const checkSquare = useMemo(() => {
    try {
      const c = new Chess(currentFen);
      if (!c.isCheck()) return null;
      for (const row of c.board()) {
        for (const sq of row) {
          if (sq && sq.type === "k" && sq.color === c.turn()) return sq.square;
        }
      }
    } catch {
      /* ignore */
    }
    return null;
  }, [currentFen]);

  // ---- engine analysis run ----
  const runAnalysis = useCallback(async () => {
    if (fens.length <= 1 || running) return;
    abortRef.current = false;
    setRunning(true);
    setEvals([]);
    setProgress(0);
    const out: PlyEval[] = [];
    const total = Math.min(fens.length - 1, 200); // cap 200 plies
    try {
      for (let i = 0; i < total; i++) {
        if (abortRef.current) break;
        const fenBefore = fens[i];
        const playedSan = labels[i] ?? "";
        const playedUci = moves[i] ? `${moves[i].from}${moves[i].to}${moves[i].promotion ?? ""}` : null;

        // best move + eval for the position (side-to-move POV)
        const best = await analyze({ fen: fenBefore, depth, multiPv: 1 });
        if (abortRef.current) break;
        const bestLine = best.lines[0];

        // evaluation after the played move
        let playedScore = 0;
        let playedMate = false;
        if (playedUci && i + 1 < fens.length) {
          const after = await analyze({ fen: fens[i + 1], depth, multiPv: 1 });
          if (abortRef.current) break;
          const afterLine = after.lines[0];
          if (afterLine && afterLine.score === "mate") {
            // mate distance is from the opponent-to-move perspective (fens[i+1])
            playedMate = true;
            const m = afterLine.value;
            playedScore = m > 0 ? -(10000 - m) : 10000 + m;
          } else {
            playedScore = -(afterLine?.value ?? 0);
          }
        }

        let bestScore: number;
        let bestIsMate = false;
        if (bestLine && bestLine.score === "mate") {
          bestIsMate = true;
          const m = bestLine.value;
          bestScore = m > 0 ? 10000 - m : -(10000 + m);
        } else {
          bestScore = bestLine?.value ?? 0;
        }

        const cpLoss = Math.max(0, bestScore - playedScore);
        out.push({
          ply: i + 1,
          fenBefore,
          playedUci,
          playedSan,
          bestUci: best.bestmove,
          bestSan: bestSanOf(fenBefore, best.bestmove),
          score: playedUci ? playedScore : bestScore, // eval after the played move, mover POV
          cpLoss,
          mate: playedMate || bestIsMate,
        });
        setEvals([...out]);
        setProgress(Math.round(((i + 1) / total) * 100));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Engine failed.");
    } finally {
      setRunning(false);
      abortRef.current = true;
    }
  }, [fens, labels, moves, depth, running]);

  function stopAnalysis() {
    abortRef.current = true;
    stopEngine();
    setRunning(false);
  }

  // score for the graph: white-relative centipawns at each position
  const graphScores = useMemo(() => {
    // position 0: 0; position i: evals[i-1].score (mover POV of move i) converted to white POV
    const pts: Array<{ v: number; ply: number }> = [{ v: 0, ply: 0 }];
    for (const e of evals) {
      const moverIsWhite = labels[e.ply - 1] && fens[e.ply - 1] ? new Chess(fens[e.ply - 1]).turn() === "w" : true;
      const white = moverIsWhite ? e.score : -e.score;
      pts.push({ v: white, ply: e.ply });
    }
    return pts;
  }, [evals, labels, fens]);

  const blunders = useMemo(
    () => evals.filter((e) => e.cpLoss >= CLASS_LIMITS.blunder),
    [evals]
  );
  const avgLoss = useMemo(
    () => (evals.length ? evals.reduce((s, e) => s + Math.min(e.cpLoss, 500), 0) / evals.length : 0),
    [evals]
  );
  const accuracy = evals.length
    ? Math.max(0, Math.min(100, Math.round(100 - avgLoss / 4)))
    : null;

  const accuracyBySide = useMemo(() => {
    const bySide = { w: [] as number[], b: [] as number[] };
    for (const e of evals) {
      const moverWhite = fens[e.ply - 1] ? new Chess(fens[e.ply - 1]).turn() === "w" : true;
      bySide[moverWhite ? "w" : "b"].push(Math.min(e.cpLoss, 500));
    }
    const avg = (a: number[]) => (a.length ? Math.max(0, Math.round(100 - a.reduce((s, x) => s + x, 0) / a.length / 4)) : null);
    return { white: avg(bySide.w), black: avg(bySide.b) };
  }, [evals, fens]);

  const requestCoach = useCallback(async () => {
    if (evals.length === 0) return;
    setCoachLoading(true);
    try {
      const plies = evals.map((e) => ({
        san: e.playedSan,
        uci: e.playedUci ?? "",
        cpBefore: e.score,
        cpAfter: e.score - e.cpLoss,
        bestUci: e.bestUci ?? "",
        blunder: e.cpLoss >= CLASS_LIMITS.blunder,
        mistake: e.cpLoss >= CLASS_LIMITS.mistake && e.cpLoss < CLASS_LIMITS.blunder,
        inaccuracy: e.cpLoss >= CLASS_LIMITS.inaccuracy && e.cpLoss < CLASS_LIMITS.mistake,
      }));
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ plies, context: { source: "analysis" } }),
      });
      const json = await res.json();
      if (json.ok) setCoach(json.data.text);
      else setCoach(json.error ?? "Coach unavailable.");
    } catch {
      setCoach("Coach request failed.");
    } finally {
      setCoachLoading(false);
    }
  }, [evals]);

  const jumpToWorst = useCallback(() => {
    if (blunders.length === 0) return;
    const idx = blunders.findIndex((b) => b.ply > ply);
    const target = idx >= 0 ? blunders[idx] : blunders[0];
    setPly(target.ply - 1); // show position before the blunder
    setShowBlunderList(true);
  }, [blunders, ply]);

  return (
    <div>
      <PageHeader
        title={t("nav.analysis")}
        subtitle={t("analysis.subtitle")}
      />

      {/* import row */}
      <Card className="mb-5">
        <div className="grid md:grid-cols-[1fr_auto] gap-4 items-start">
          <div>
            <label className="label flex items-center gap-1.5">
              <FileText size={13} /> Paste PGN
            </label>
            <textarea
              className="input min-h-[80px] text-xs font-mono"
              placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5 … or a full PGN with headers"
              value={pgnInput}
              onChange={(e) => setPgnInput(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2 pt-6">
            <button className="btn btn-primary" onClick={importPgn} disabled={!pgnInput.trim()}>
              Analyze PGN
            </button>
          </div>
        </div>
        {user && myGames.length > 0 && (
          <div className="mt-4 pt-4 border-t border-ink-700">
            <div className="label mb-2">Or pick one of your games</div>
            <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto scroll-thin">
              {myGames.map((g) => (
                <button
                  key={g.id}
                  className="btn btn-sm btn-ghost"
                  onClick={() => void loadGame(g.id)}
                  title={g.opening ?? ""}
                >
                  {g.white.username} – {g.black.username}
                  <span className="text-ink-500 ml-1.5 text-xs">{g.timeControl}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </Card>

      <ErrorText>{error}</ErrorText>

      {labels.length === 0 ? (
        <EmptyState
          title="Nothing to analyze yet"
          body="Paste a PGN or choose one of your games. Analysis evaluates every position with Stockfish and marks blunders."
        />
      ) : (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-6">
          <div>
            <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
              <h2 className="font-display text-lg">{title}</h2>
              <div className="flex items-center gap-2">
                <select
                  className="input w-auto"
                  style={{ height: 34 }}
                  value={depth}
                  onChange={(e) => setDepth(Number(e.target.value))}
                  disabled={running}
                >
                  <option value={10}>Quick (depth 10)</option>
                  <option value={12}>Standard (depth 12)</option>
                  <option value={14}>Deep (depth 14)</option>
                </select>
                {running ? (
                  <button className="btn btn-sm btn-danger" onClick={stopAnalysis}>
                    <Pause size={14} /> Stop
                  </button>
                ) : (
                  <button className="btn btn-sm btn-primary" onClick={() => void runAnalysis()}>
                    {evals.length > 0 ? <Sparkles size={14} /> : <Play size={14} />}
                    {evals.length > 0 ? "Re-analyze" : "Analyze game"}
                  </button>
                )}
              </div>
            </div>

            <ChessBoard
              fen={currentFen}
              orientation="w"
              interactive={false}
              lastMove={lastMove}
              checkSquare={checkSquare}
              boardTheme={(user?.settings?.board_theme as string) ?? "emerald"}
              pieceSet={(user?.settings?.piece_set as string) ?? "classic"}
              showCoordinates={user?.settings?.coordinates !== 0 && user?.settings?.coordinates !== false}
            />

            {/* transport */}
            <div className="flex items-center justify-center gap-1.5 mt-3">
              <button className="btn btn-sm btn-ghost" onClick={() => setPly(0)} title="Start">
                <ChevronFirst size={16} />
              </button>
              <button
                className="btn btn-sm btn-ghost"
                onClick={() => setPly((p) => Math.max(0, p - 1))}
                title="Back"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="font-mono text-sm text-ink-500 px-3 min-w-[90px] text-center">
                {ply}/{labels.length}
              </span>
              <button
                className="btn btn-sm btn-ghost"
                onClick={() => setPly((p) => Math.min(labels.length, p + 1))}
                title="Forward"
              >
                <ChevronRight size={16} />
              </button>
              <button
                className="btn btn-sm btn-ghost"
                onClick={() => setPly(labels.length)}
                title="End"
              >
                <ChevronLast size={16} />
              </button>
            </div>

            {/* eval graph */}
            <div className="panel p-4 mt-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold uppercase tracking-widest text-ink-500">
                  Evaluation
                </span>
                <span className="text-xs text-ink-500">
                  {evals.length > 0
                    ? `avg loss ${avgLoss.toFixed(0)} cp${accuracy != null ? ` · accuracy ${accuracy}%` : ""}`
                    : running
                      ? `analyzing ${progress}%`
                      : "run analysis to see the graph"}
                </span>
              </div>
              <EvalGraph
                points={graphScores}
                blunders={blunders.map((b) => b.ply)}
                current={ply}
                total={labels.length}
                onSeek={setPly}
              />
              {running && (
                <div className="mt-2 h-1 bg-ink-850 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-brand transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* right panel */}
          <div className="flex flex-col gap-4">
            {/* summary */}
            <Card>
              <h3 className="font-display text-lg mb-3 flex items-center gap-2">
                <TrendingUp size={16} className="text-emerald-glow" /> Summary
              </h3>
              {evals.length === 0 ? (
                <p className="text-sm text-ink-500">
                  {running
                    ? `Evaluating positions… ${progress}%`
                    : "Run the analysis to evaluate every move."}
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="panel-soft p-3">
                    <div className="text-xs text-ink-500">White accuracy</div>
                    <div className="text-xl font-semibold text-white">
                      {accuracyBySide.white ?? "—"}%
                    </div>
                  </div>
                  <div className="panel-soft p-3">
                    <div className="text-xs text-ink-500">Black accuracy</div>
                    <div className="text-xl font-semibold text-white">
                      {accuracyBySide.black ?? "—"}%
                    </div>
                  </div>
                  <div className="panel-soft p-3">
                    <div className="text-xs text-ink-500">Blunders</div>
                    <div className="text-xl font-semibold text-red-300">{blunders.length}</div>
                  </div>
                  <div className="panel-soft p-3">
                    <div className="text-xs text-ink-500">Moves judged</div>
                    <div className="text-xl font-semibold text-white">{evals.length}</div>
                  </div>
                </div>
              )}
              {blunders.length > 0 && (
                <button
                  className="btn btn-sm btn-ghost w-full mt-3"
                  onClick={jumpToWorst}
                >
                  <AlertTriangle size={14} className="text-amber-300" /> Review worst blunders
                </button>
              )}
              {showBlunderList && blunders.length > 0 && (
                <ul className="mt-3 flex flex-col gap-1.5 max-h-44 overflow-y-auto scroll-thin animate-fade-up">
                  {blunders.map((b) => (
                    <li key={b.ply}>
                      <button
                        className="w-full flex items-center gap-2 panel-soft px-3 py-2 text-xs text-left hover:border-ink-600"
                        onClick={() => setPly(b.ply - 1)}
                      >
                        <Badge tone="red">{Math.round(b.cpLoss)}cp</Badge>
                        <span className="font-mono">{b.playedSan}</span>
                        <span className="text-ink-500 truncate">
                          best: {b.bestSan}
                        </span>
                        <span className="ml-auto text-ink-500">#{b.ply}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            {/* coach */}
            <Card>
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-lg flex items-center gap-2">
                  <Sparkles size={16} className="text-gold-light" /> Coach notes
                </h3>
                {evals.length > 0 && (
                  <button className="btn btn-sm btn-gold" onClick={() => void requestCoach()} disabled={coachLoading}>
                    {coachLoading ? <Loader2 size={13} className="animate-spin" /> : null}
                    {coachLoading ? "Writing…" : "Generate"}
                  </button>
                )}
              </div>
              {coach ? (
                <p className="text-sm text-ink-300 leading-relaxed whitespace-pre-line animate-fade-up">
                  {coach}
                </p>
              ) : (
                <p className="text-sm text-ink-500">
                  After analysis, get a structured summary of the critical moments.
                </p>
              )}
            </Card>

            {/* move list with move-quality markers */}
            <Card>
              <h3 className="font-display text-lg mb-2">Moves</h3>
              <div className="max-h-72 overflow-y-auto scroll-thin text-sm font-mono">
                <MoveTable
                  labels={labels}
                  evals={evals}
                  current={ply}
                  onSeek={setPly}
                />
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

function bestSanOf(fen: string, uci: string | null): string {
  if (!uci) return "—";
  try {
    const c = new Chess(fen);
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined });
    return m?.san ?? uci;
  } catch {
    return uci;
  }
}

function EvalGraph({
  points,
  blunders,
  current,
  total,
  onSeek,
}: {
  points: Array<{ v: number; ply: number }>;
  blunders: number[];
  current: number;
  total: number;
  onSeek: (ply: number) => void;
}) {
  const W = 600;
  const H = 150;
  const clampV = (v: number) => Math.max(-800, Math.min(800, v));
  const xOf = (ply: number) => (total <= 1 ? 0 : (ply / total) * W);
  const yOf = (v: number) => H / 2 - (clampV(v) / 800) * (H / 2 - 6);

  const path =
    points.length > 0
      ? points.map((p, i) => `${i === 0 ? "M" : "L"}${xOf(p.ply).toFixed(1)},${yOf(p.v).toFixed(1)}`).join(" ")
      : "";

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-[150px] cursor-crosshair"
        preserveAspectRatio="none"
        onClick={(e) => {
          const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const frac = (e.clientX - rect.left) / rect.width;
          onSeek(Math.round(frac * total));
        }}
      >
        {/* background bands */}
        <rect x="0" y="0" width={W} height={H / 2} fill="rgba(255,255,255,0.03)" />
        <rect x="0" y={H / 2} width={W} height={H / 2} fill="rgba(0,0,0,0.25)" />
        {/* midline */}
        <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="rgba(255,255,255,0.18)" strokeDasharray="4 4" />
        {/* eval line */}
        {path && <path d={path} fill="none" stroke="#34d399" strokeWidth="2" vectorEffect="non-scaling-stroke" />}
        {/* blunder markers */}
        {blunders.map((p) => (
          <circle key={p} cx={xOf(p)} cy={H / 2} r="4" fill="#f87171" stroke="rgba(0,0,0,0.5)" />
        ))}
        {/* current marker */}
        <line
          x1={xOf(current)}
          y1="0"
          x2={xOf(current)}
          y2={H}
          stroke="#d4af37"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="flex justify-between text-[10px] text-ink-500 mt-1 font-mono">
        <span>start</span>
        <span>0.0</span>
        <span>{total} plies</span>
      </div>
    </div>
  );
}

function MoveTable({
  labels,
  evals,
  current,
  onSeek,
}: {
  labels: string[];
  evals: PlyEval[];
  current: number;
  onSeek: (ply: number) => void;
}) {
  const byPly = new Map(evals.map((e) => [e.ply, e]));
  const rows: Array<{ n: number; w?: number; b?: number }> = [];
  labels.forEach((_, i) => {
    if (i % 2 === 0) rows.push({ n: i / 2 + 1, w: i + 1 });
    else rows[rows.length - 1].b = i + 1;
  });
  const cell = (ply?: number) => {
    if (!ply) return <td className="py-1 px-2" />;
    const e = byPly.get(ply);
    const cls = e ? classify(e.cpLoss) : "";
    const color =
      cls === "blunder"
        ? "text-red-300"
        : cls === "mistake"
          ? "text-amber-300"
          : cls === "inaccuracy"
            ? "text-yellow-200/80"
            : "text-white";
    return (
      <td className="py-1 px-2">
        <button
          className={`${color} hover:text-emerald-glow ${current === ply ? "underline decoration-gold-brand decoration-2" : ""}`}
          onClick={() => onSeek(ply)}
          title={e ? `loss ${Math.round(e.cpLoss)}cp · best ${e.bestSan}` : ""}
        >
          {labels[ply - 1]}
          {e && e.cpLoss >= CLASS_LIMITS.blunder && <span className="text-red-400 ml-0.5">??</span>}
        </button>
      </td>
    );
  };
  return (
    <table className="w-full">
      <tbody>
        {rows.map((r) => (
          <tr key={r.n} className="hover:bg-white/[0.03]">
            <td className="py-1 px-2 text-ink-500 text-xs w-10 text-right">{r.n}.</td>
            {cell(r.w)}
            {cell(r.b)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
