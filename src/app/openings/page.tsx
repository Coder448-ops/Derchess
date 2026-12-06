"use client";

/**
 * Opening explorer: authored ECO book with real statistics from finished
 * games on this server (never invented numbers).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import { ChessBoard } from "@/components/chess/ChessBoard";
import { PageHeader, Card, Badge, ErrorText, Stat, EmptyState } from "@/components/ui";
import { useApp } from "@/components/providers";
import { Search, BookOpen, ChevronRight, Database } from "lucide-react";

interface Opening {
  eco: string;
  name: string;
  variation: string | null;
  moves: string[];
  movesSan: string[];
  movesUci: string[];
  depth: number;
}

interface StatsEntry {
  eco: string;
  name: string;
  moves: number;
  whiteWins: number;
  draws: number;
  blackWins: number;
  avgMoves: number;
  commonNext?: Array<{ uci: string; san: string; count: number }>;
}

function uciToSan(fen: string, uci: string): string {
  try {
    const c = new Chess(fen);
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined });
    return m?.san ?? uci;
  } catch {
    return uci;
  }
}

export default function OpeningsPage() {
  const { user } = useApp();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Opening[]>([]);
  const [selected, setSelected] = useState<Opening | null>(null);
  const [uciLine, setUciLine] = useState<string[]>([]);
  const [stats, setStats] = useState<StatsEntry[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"explore" | "stats">("explore");

  const runSearch = useCallback(async (q: string) => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/openings?q=${encodeURIComponent(q)}`);
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? "Search failed.");
        return;
      }
      setResults(json.data.openings ?? []);
    } catch {
      setError("Search failed.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void runSearch(query), 300);
    return () => clearTimeout(t);
  }, [query, runSearch]);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/openings/stats?eco=ALL");
        const json = await res.json();
        if (json.ok) setStats(json.data.stats ?? []);
      } catch {
        /* ignore */
      }
    })();
  }, []);

  const openPosition = useCallback(async (eco: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/openings/eco/${eco}`);
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? "Not found.");
        return;
      }
      const o = json.data.opening as Opening;
      setSelected(o);
      setUciLine(o.movesUci ?? []);
      setError("");
    } catch {
      setError("Failed to open position.");
    } finally {
      setBusy(false);
    }
  }, []);

  // current fen from uci line
  const { fen, sanLine } = useMemo(() => {
    try {
      const c = new Chess();
      const sans: string[] = [];
      for (const u of uciLine) {
        const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.slice(4) || undefined });
        if (m) sans.push(m.san);
      }
      return { fen: c.fen(), sanLine: sans };
    } catch {
      return { fen: new Chess().fen(), sanLine: [] as string[] };
    }
  }, [uciLine]);

  const addMove = useCallback(
    (uci: string) => {
      setUciLine((prev) => [...prev, uci]);
      setSelected(null);
    },
    []
  );

  // live suggestions: legal moves for the current position via chess.js (cheap)
  const legalMoves = useMemo(() => {
    try {
      const c = new Chess(fen);
      const seen = new Set<string>();
      const out: Array<{ uci: string; san: string }> = [];
      for (const m of c.moves({ verbose: true })) {
        const uci = `${m.from}${m.to}${m.promotion ?? ""}`;
        if (seen.has(m.san)) continue;
        seen.add(m.san);
        out.push({ uci, san: m.san });
      }
      return out;
    } catch {
      return [];
    }
  }, [fen]);

  const back = useCallback(() => {
    setUciLine((prev) => prev.slice(0, -1));
    setSelected(null);
  }, []);

  const reset = useCallback(() => {
    setUciLine([]);
    setSelected(null);
  }, []);

  // book match for current line
  const bookMatch = useMemo(() => {
    const line = uciLine.join(" ");
    if (!line) return null;
    return results.find((o) => (o.movesUci ?? []).join(" ") === line) ?? null;
  }, [uciLine, results]);

  return (
    <div>
      <PageHeader
        title="Opening Explorer"
        subtitle="Move through positions, see which openings they belong to, and view real statistics from finished games on Derchess."
        actions={
          <div className="flex gap-2">
            <button
              className={`btn btn-sm ${tab === "explore" ? "btn-primary" : "btn-ghost"}`}
              onClick={() => setTab("explore")}
            >
              <Search size={14} /> Explorer
            </button>
            <button
              className={`btn btn-sm ${tab === "stats" ? "btn-primary" : "btn-ghost"}`}
              onClick={() => setTab("stats")}
            >
              <Database size={14} /> Statistics
            </button>
          </div>
        }
      />

      {tab === "explore" ? (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_380px] gap-6">
          <div>
            <ChessBoard
              fen={fen}
              orientation="w"
              interactive={false}
              boardTheme={(user?.settings?.board_theme as string) ?? "emerald"}
              pieceSet={(user?.settings?.piece_set as string) ?? "classic"}
              showCoordinates
            />

            {/* line strip */}
            <div className="panel mt-3 p-3">
              <div className="flex items-center gap-2 flex-wrap">
                <button className="btn btn-sm btn-ghost" onClick={back} disabled={uciLine.length === 0}>
                  ← Back
                </button>
                <button className="btn btn-sm btn-ghost" onClick={reset} disabled={uciLine.length === 0}>
                  Reset
                </button>
                <div className="font-mono text-sm flex-1 min-w-0 truncate text-ink-300">
                  {sanLine.length === 0 ? "Starting position" : sanLine.join("  ")}
                </div>
                {bookMatch && (
                  <Badge tone="emerald">
                    {bookMatch.eco} {bookMatch.name}
                  </Badge>
                )}
              </div>
            </div>

            {/* move grid */}
            <Card className="mt-3">
              <div className="label mb-2">Continuations ({legalMoves.length})</div>
              <div className="flex flex-wrap gap-1.5 max-h-52 overflow-y-auto scroll-thin">
                {legalMoves.map((m) => (
                  <button
                    key={m.uci}
                    className="btn btn-sm btn-ghost font-mono"
                    onClick={() => addMove(m.uci)}
                    title={m.san}
                  >
                    {m.san}
                  </button>
                ))}
              </div>
            </Card>
          </div>

          <div className="flex flex-col gap-4">
            <Card>
              <div className="label mb-3">Search openings</div>
              <input
                className="input"
                placeholder="e.g. Ruy Lopez, Sicilian, D4…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <ErrorText>{error}</ErrorText>
              <div className="mt-3 flex flex-col gap-1.5 max-h-96 overflow-y-auto scroll-thin">
                {busy && results.length === 0 && (
                  <p className="text-sm text-ink-500">Searching…</p>
                )}
                {!busy && results.length === 0 && !query && (
                  <p className="text-sm text-ink-500">
                    Start typing to search the ECO book, or step through moves on the board.
                  </p>
                )}
                {results.map((o) => (
                  <button
                    key={o.eco}
                    className="text-left panel-soft px-3.5 py-3 hover:border-ink-600 transition-colors"
                    onClick={() => void openPosition(o.eco)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-white">{o.name}</span>
                      <span className="text-xs font-mono text-gold-light">{o.eco}</span>
                    </div>
                    <div className="text-xs text-ink-500 mt-0.5 font-mono truncate">
                      {(o.movesSan ?? o.moves).slice(0, 8).join(" ")}
                      {(o.movesSan ?? o.moves).length > 8 ? " …" : ""}
                    </div>
                    {o.variation && (
                      <div className="text-xs text-ink-500 mt-0.5 italic">{o.variation}</div>
                    )}
                  </button>
                ))}
              </div>
            </Card>

            {selected && (
              <Card className="animate-fade-up">
                <div className="flex items-center gap-2 mb-2">
                  <BookOpen size={16} className="text-gold-light" />
                  <span className="font-display text-lg">
                    {selected.eco} · {selected.name}
                  </span>
                </div>
                {selected.variation && (
                  <p className="text-sm text-ink-500 italic mb-2">{selected.variation}</p>
                )}
                <p className="font-mono text-sm text-ink-300">{selected.movesSan.join(" ")}</p>
                <button
                  className="btn btn-primary btn-sm mt-3 w-full"
                  onClick={() => setUciLine(selected.movesUci ?? [])}
                >
                  Load this line <ChevronRight size={14} />
                </button>
              </Card>
            )}

            <Card>
              <div className="label mb-2">About the data</div>
              <p className="text-xs text-ink-500 leading-relaxed">
                Openings come from the authored ECO classification book. Statistics are computed
                exclusively from finished rated games played on this server — no external or
                estimated numbers are shown.
              </p>
            </Card>
          </div>
        </div>
      ) : (
        <div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
            <Stat label="Games counted" value={stats.reduce((s, x) => s + x.moves, 0)} />
            <Stat label="Openings seen" value={stats.length} accent="emerald" />
            <Stat
              label="Most played"
              value={stats[0]?.name ?? "—"}
              accent="gold"
            />
            <Stat
              label="Draw rate"
              value={
                stats.reduce((s, x) => s + x.draws, 0)
                  ? `${Math.round(
                      (stats.reduce((s, x) => s + x.draws, 0) /
                        Math.max(1, stats.reduce((s, x) => s + x.moves, 0))) *
                        100
                    )}%`
                  : "—"
              }
            />
          </div>

          {stats.length === 0 ? (
            <EmptyState
              title="No finished games yet"
              body="Once players complete rated games on Derchess, real opening statistics will appear here."
            />
          ) : (
            <Card>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-ink-500 border-b border-ink-700">
                    <th className="py-2 pr-3">ECO</th>
                    <th className="py-2 pr-3">Opening</th>
                    <th className="py-2 pr-3 text-right">Games</th>
                    <th className="py-2 pr-3 text-right">White</th>
                    <th className="py-2 pr-3 text-right">Draw</th>
                    <th className="py-2 text-right">Black</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.map((s) => (
                    <tr key={s.eco} className="border-b border-ink-800 hover:bg-white/[0.03]">
                      <td className="py-2.5 pr-3 font-mono text-gold-light">{s.eco}</td>
                      <td className="py-2.5 pr-3 text-white">{s.name}</td>
                      <td className="py-2.5 pr-3 text-right">{s.moves}</td>
                      <td className="py-2.5 pr-3 text-right text-emerald-glow">{s.whiteWins}</td>
                      <td className="py-2.5 pr-3 text-right text-ink-500">{s.draws}</td>
                      <td className="py-2.5 text-right text-sky-300">{s.blackWins}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
