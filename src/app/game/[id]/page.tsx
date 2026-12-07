"use client";

/**
 * Game surface: live (WS), daily (REST), computer, tournament, spectating.
 * Server is authoritative — this component renders state and submits intents.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Flag,
  Handshake,
  Undo2,
  MessageSquare,
  Send,
  Eye,
  RotateCcw,
  LineChart,
  Trophy,
} from "lucide-react";
import { ChessBoard } from "@/components/chess/ChessBoard";
import { useApp } from "@/components/providers";
import { Avatar, Badge, ErrorText } from "@/components/ui";
import { realtime } from "@/lib/realtime/client";
import type { ServerMsg, MovePayload, ClockSync } from "@/realtime/protocol";
import { playSound } from "@/components/chess/sounds";
import { Chess } from "chess.js";

interface GameData {
  game: {
    id: string;
    type: string;
    timeControl: string;
    result: string | null;
    winner: string | null;
    endReason: string | null;
    white: { username: string; rating: number | null; change: number | null };
    black: { username: string; rating: number | null; change: number | null };
    opening: string | null;
    rated: boolean;
    pgn: string;
    moveCount: number;
  };
  moves: Array<{ san: string; from: string; to: string; promotion?: string; fen: string }>;
  fen: string;
  turn: "w" | "b";
  clocks: { whiteMs: number | null; blackMs: number | null };
  participants: Array<{ username: string; color: string }>;
  youPlay: "w" | "b" | null;
  drawOffered: boolean;
}

function fmtClock(ms: number | null, tc: string): string {
  if (ms == null) return tc === "daily" ? "∞" : "--:--";
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function GamePage() {
  const { id } = useParams<{ id: string }>();
  const { user, toast } = useApp();
  const router = useRouter();

  const [data, setData] = useState<GameData | null>(null);
  const [error, setError] = useState("");
  const [moves, setMoves] = useState<MovePayload[]>([]);
  const [fen, setFen] = useState("");
  const [turn, setTurn] = useState<"w" | "b">("w");
  const [clocks, setClocks] = useState<ClockSync | null>(null);
  const [youPlay, setYouPlay] = useState<"w" | "b" | null>(null);
  const [drawOffered, setDrawOffered] = useState(false);
  const [offerSent, setOfferSent] = useState(false);
  const [result, setResult] = useState<{
    result: string;
    winner: "w" | "b" | null;
    reason: string;
  } | null>(null);
  const [ratingChanges, setRatingChanges] = useState<{ white: number | null; black: number | null } | null>(
    null
  );
  const [chat, setChat] = useState<Array<{ from: string; body: string; at: number }>>([]);
  const [chatText, setChatText] = useState("");
  const [thinking, setThinking] = useState(false);
  const [pendingGame, setPendingGame] = useState(true);
  const [moveError, setMoveError] = useState("");
  const [tab, setTab] = useState<"moves" | "chat">("moves");

  const receivedAtRef = useRef<number>(0);
  const clockRef = useRef<ClockSync | null>(null);
  const [, forceTick] = useState(0);

  const loadGame = useCallback(async () => {
    try {
      const res = await fetch(`/api/games/${id}`);
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? "Game not found.");
        setPendingGame(false);
        return;
      }
      const g = json.data as GameData & {
        turn: "w" | "b";
        clocks: { whiteMs: number | null; blackMs: number | null };
      };
      setData(g);
      setFen(g.fen);
      setTurn(g.turn);
      setYouPlay(g.youPlay);
      setDrawOffered(g.drawOffered);
      setMoves(
        g.moves.map((m, i) => ({
          san: m.san,
          from: m.from,
          to: m.to,
          promotion: m.promotion,
          fen: m.fen,
          ply: i + 1,
        }))
      );
      setClocks({
        whiteMs: g.clocks.whiteMs,
        blackMs: g.clocks.blackMs,
        turn: g.turn,
        at: Date.now(),
      });
      if (g.game.result) {
        setResult({
          result: g.game.result,
          winner: (g.game.winner as "w" | "b" | null) ?? null,
          reason: g.game.endReason ?? "",
        });
      } else {
        setResult(null);
      }
      setPendingGame(false);
    } catch {
      setError("Failed to load the game.");
      setPendingGame(false);
    }
  }, [id]);

  useEffect(() => {
    void loadGame();
  }, [loadGame]);

  // ---- realtime subscription (state + chat; moves for live games) ----
  const isLive = Boolean(data);
  useEffect(() => {
    if (!isLive) return;
    const off = realtime.subscribe((msg: ServerMsg) => {
      if (msg.t === "state" && msg.gameId === id) {
        setFen(msg.fen);
        setTurn(msg.turn);
        setMoves(msg.moves);
        setYouPlay(msg.youPlay);
        setDrawOffered(msg.drawOffered);
        clockRef.current = msg.clocks;
        receivedAtRef.current = Date.now();
        setClocks(msg.clocks);
        if (msg.result) setResult(msg.result);
        if (msg.ratingChanges) setRatingChanges(msg.ratingChanges);
        setPendingGame(false);
      }
      if (msg.t === "move" && msg.gameId === id) {
        setMoves((prev) => [...prev, msg.move]);
        setFen(msg.move.fen);
        setTurn(msg.turn);
        clockRef.current = msg.clocks;
        receivedAtRef.current = Date.now();
        setClocks(msg.clocks);
        // sounds from SAN
        if (msg.move.san.includes("+")) playSound("check");
        else if (msg.move.san.includes("x")) playSound("capture");
        else if (msg.move.san.startsWith("O-O")) playSound("castle");
        else playSound("move");
        setMoveError("");
      }
      if (msg.t === "clock" && msg.gameId === id) {
        clockRef.current = msg.clocks;
        receivedAtRef.current = Date.now();
        setClocks(msg.clocks);
      }
      if (msg.t === "gameover" && msg.gameId === id) {
        setOfferSent(false);
        setResult({ result: msg.result, winner: msg.winner, reason: msg.reason });
        setRatingChanges(
          msg.ratingChanges ?? null
        );
        playSound(
          msg.winner == null
            ? "draw"
            : (youPlay && msg.winner === youPlay) || (!youPlay && false)
              ? "win"
              : youPlay
                ? "lose"
                : "win"
        );
        void loadGame();
      }
      if (msg.t === "drawOffered" && msg.gameId === id) {
        setDrawOffered(true);
        toast("Opponent offered a draw.");
      }
      if (msg.t === "drawDeclined" && msg.gameId === id) {
        setDrawOffered(false);
        setOfferSent(false);
        toast("Draw offer declined.");
      }
      if (msg.t === "chat" && msg.gameId === id) {
        setChat((c) => [...c, { from: msg.from, body: msg.body, at: msg.at }]);
      }
      if (msg.t === "botThinking" && msg.gameId === id) setThinking(msg.thinking);
      if (msg.t === "error") {
        setMoveError(msg.message);
        if (msg.code === "illegal") playSound("illegal");
      }
    });
    const unsubOpen = realtime.onOpen(() => {
      realtime.send({ t: "subscribe", gameId: id });
    });
    realtime.send({ t: "subscribe", gameId: id });
    return () => {
      off();
      unsubOpen();
      realtime.send({ t: "unsubscribe", gameId: id });
    };
  }, [id, isLive, toast, loadGame, youPlay]);

  // ---- daily polling ----
  useEffect(() => {
    // daily + casual are played over REST — poll for the opponent's moves
    if (!data || (data.game.type !== "daily" && data.game.type !== "casual") || result) return;
    const t = setInterval(() => void loadGame(), 15_000);
    return () => clearInterval(t);
  }, [data, result, loadGame]);

  // ---- local clock countdown ----
  useEffect(() => {
    const t = setInterval(() => forceTick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, []);

  const displayClocks = useMemo(() => {
    if (!clocks) return null;
    const elapsed = Date.now() - receivedAtRef.current;
    let whiteMs = clocks.whiteMs;
    let blackMs = clocks.blackMs;
    if (whiteMs != null && blackMs != null && !result) {
      if (clocks.turn === "w") whiteMs = Math.max(0, whiteMs - elapsed);
      else blackMs = Math.max(0, blackMs - elapsed);
    }
    return { whiteMs, blackMs };
  }, [clocks, result]);

  const lastMove = moves.length > 0 ? { from: moves[moves.length - 1].from, to: moves[moves.length - 1].to } : null;

  const checkSquare = useMemo(() => {
    if (!fen) return null;
    try {
      const c = new Chess(fen);
      if (!c.isCheck()) return null;
      const turnColor = c.turn();
      for (const row of c.board()) {
        for (const sq of row) {
          if (sq && sq.type === "k" && sq.color === turnColor) return sq.square;
        }
      }
    } catch {
      /* ignore */
    }
    return null;
  }, [fen]);

  const submitMove = useCallback(
    (from: string, to: string, promotion?: string): boolean => {
      if (!user || result) return false;
      if (data?.game.type === "daily" || data?.game.type === "casual") {
        void (async () => {
          const res = await fetch(`/api/games/${id}/move`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ from, to, promotion }),
          });
          const json = await res.json();
          if (!json.ok) {
            setMoveError(json.error ?? "Move rejected.");
            playSound("illegal");
            return;
          }
          setFen(json.data.fen);
          setTurn(json.data.turn);
          setMoves((prev) => [
            ...prev,
            { ...json.data.last, fen: json.data.fen, ply: prev.length + 1 },
          ]);
          setClocks({
            whiteMs: json.data.clocks.whiteMs,
            blackMs: json.data.clocks.blackMs,
            turn: json.data.turn,
            at: Date.now(),
          });
          receivedAtRef.current = Date.now();
          if (json.data.ended) {
            setResult(json.data.ended);
            setRatingChanges(json.data.ended.ratingChanges ?? null);
          }
        })();
        return true;
      }
      const sent = realtime.send({ t: "move", gameId: id, from, to, promotion });
      if (!sent) setMoveError("Connecting… try again in a moment.");
      return true;
    },
    [user, result, data, id]
  );

  const isMyTurn =
    !result &&
    user &&
    youPlay &&
    turn === youPlay &&
    (data?.game.type === "daily" || data?.game.type === "casual" || !thinking);

  function resign() {
    if (!confirm("Resign this game?")) return;
    if (data?.game.type === "daily" || data?.game.type === "casual") {
      void (async () => {
        const res = await fetch(`/api/games/${id}/actions`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "resign" }),
        });
        const json = await res.json();
        if (json.ok && json.data.ended) {
          setResult(json.data.ended);
          setRatingChanges(json.data.ended.ratingChanges ?? null);
        } else if (!json.ok) toast(json.error, "error");
      })();
      return;
    }
    realtime.send({ t: "resign", gameId: id });
  }

  function offerDraw() {
    if (data?.game.type === "daily" || data?.game.type === "casual") {
      void (async () => {
        const res = await fetch(`/api/games/${id}/actions`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: drawOffered ? "acceptDraw" : "draw" }),
        });
        const json = await res.json();
        if (json.ok && json.data.ended) {
          setResult(json.data.ended);
          setRatingChanges(json.data.ended.ratingChanges ?? null);
        } else if (json.ok && json.data.offered) {
          setOfferSent(true);
          toast("Draw offered.");
        } else if (!json.ok) toast(json.error, "error");
      })();
      return;
    }
    realtime.send({ t: "draw", gameId: id, action: drawOffered ? "accept" : "offer" });
    if (!drawOffered) {
      setOfferSent(true);
      toast("Draw offered.");
    }
  }

  function takeback() {
    if (data?.game.type === "daily" || data?.game.type === "casual") {
      toast("Takebacks aren't available for daily games.");
      return;
    }
    realtime.send({ t: "takeback", gameId: id });
  }

  function sendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatText.trim()) return;
    realtime.send({ t: "chat", gameId: id, body: chatText.trim() });
    setChatText("");
  }

  function rematch() {
    const opponent = youPlay === "w" ? data?.game.black.username : data?.game.white.username;
    if (!opponent) return;
    const tc = data?.game.timeControl;
    realtime.send({
      t: "challenge",
      toUsername: opponent,
      timeControl: !tc || tc === "daily" ? "10+0" : tc,
      rated: false,
      type: "live",
    });
    toast(`Rematch offered to ${opponent}.`, "success");
  }

  if (pendingGame && !error) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] text-ink-500">Loading game…</div>
    );
  }
  if (error) {
    return (
      <div className="max-w-md mx-auto py-20 text-center">
        <h1 className="font-display text-2xl mb-2">Game unavailable</h1>
        <p className="text-ink-500 text-sm mb-6">{error}</p>
        <Link href="/play" className="btn btn-primary">
          Back to Play
        </Link>
      </div>
    );
  }
  if (!data) return null;

  const g = data.game;
  const whiteName = g.white.username;
  const blackName = g.black.username;
  const orientation: "w" | "b" = youPlay ?? "w";
  const opponentName =
    youPlay === "w" ? blackName : youPlay === "b" ? whiteName : "";
  const isDaily = g.type === "daily";
  const gameOver = Boolean(result);

  const verdict = (() => {
    if (!result) return null;
    if (result.result === "1/2-1/2") return "Draw";
    const winnerName = result.winner === "w" ? whiteName : blackName;
    return `${winnerName} wins`;
  })();

  return (
    <div className="max-w-[1300px] mx-auto">
      <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-6">
        {/* board column */}
        <div>
          {/* opponent bar */}
          <PlayerBar
            side={orientation === "w" ? "b" : "w"}
            name={orientation === "w" ? blackName : whiteName}
            rating={orientation === "w" ? g.black.rating : g.white.rating}
            clock={
              displayClocks
                ? orientation === "w"
                  ? displayClocks.blackMs
                  : displayClocks.whiteMs
                : null
            }
            tc={g.timeControl}
            active={!gameOver && turn !== orientation}
            isBot={orientation === "w" ? !g.black.username : false}
            thinking={thinking}
          />

          <div className="my-3 relative">
            <ChessBoard
              fen={fen}
              orientation={orientation}
              interactive={Boolean(user && isMyTurn && !gameOver)}
              onMove={submitMove}
              lastMove={lastMove}
              checkSquare={checkSquare}
              boardTheme={(user?.settings?.board_theme as string) ?? "emerald"}
              pieceSet={(user?.settings?.piece_set as string) ?? "classic"}
              showCoordinates={user?.settings?.coordinates !== 0 && user?.settings?.coordinates !== false}
            />
            {gameOver && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 backdrop-blur-[2px] rounded-lg animate-fade-up">
                <div className="panel p-6 text-center max-w-xs w-full mx-3">
                  <div className="text-xs font-semibold uppercase tracking-widest text-gold-light mb-1">
                    {g.result}
                  </div>
                  <h2 className="font-display text-2xl text-white mb-1">{verdict}</h2>
                  <p className="text-ink-500 text-sm capitalize mb-4">{result?.reason}</p>
                  {ratingChanges && g.rated && youPlay && (
                    <p className="text-sm mb-4">
                      Rating:{" "}
                      <span
                        className={
                          (youPlay === "w" ? ratingChanges.white ?? 0 : ratingChanges.black ?? 0) >= 0
                            ? "rating-up"
                            : "rating-down"
                        }
                      >
                        {(youPlay === "w" ? ratingChanges.white ?? 0 : ratingChanges.black ?? 0) >= 0
                          ? "+"
                          : ""}
                        {youPlay === "w" ? ratingChanges.white ?? 0 : ratingChanges.black ?? 0}
                      </span>
                    </p>
                  )}
                  <div className="flex flex-col gap-2">
                    {!isDaily && user && youPlay && opponentName && (
                      <button className="btn btn-primary" onClick={rematch}>
                        <RotateCcw size={16} /> Rematch
                      </button>
                    )}
                    <Link
                      href={`/analysis?game=${g.id}`}
                      className="btn btn-ghost justify-center"
                    >
                      <LineChart size={16} /> Analyze game
                    </Link>
                    <Link href="/play" className="btn btn-ghost justify-center">
                      New game
                    </Link>
                  </div>
                </div>
              </div>
            )}
            {thinking && !gameOver && (
              <div className="absolute top-2 left-2 z-20 panel-soft px-3 py-1.5 text-xs flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-glow animate-pulse-soft" />
                Stockfish thinking…
              </div>
            )}
          </div>

          <PlayerBar
            side={orientation}
            name={orientation === "w" ? whiteName : blackName}
            rating={orientation === "w" ? g.white.rating : g.black.rating}
            clock={
              displayClocks
                ? orientation === "w"
                  ? displayClocks.whiteMs
                  : displayClocks.blackMs
                : null
            }
            tc={g.timeControl}
            active={!gameOver && turn === orientation}
            isBot={orientation === "w" && !g.white.username}
            thinking={thinking}
          />

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {user && youPlay && !gameOver && (
              <>
                <button className="btn btn-sm btn-danger" onClick={resign}>
                  <Flag size={14} /> Resign
                </button>
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={offerDraw}
                  disabled={offerSent && !drawOffered}
                >
                  <Handshake size={14} />{" "}
                  {drawOffered ? "Accept draw" : offerSent ? "Draw offered…" : "Offer draw"}
                </button>
                {moves.length >= 2 && (
                  <button className="btn btn-sm btn-ghost" onClick={takeback}>
                    <Undo2 size={14} /> Takeback
                  </button>
                )}
              </>
            )}
            {!youPlay && user && (
              <Badge tone="blue">
                <Eye size={12} /> Spectating
              </Badge>
            )}
            {g.opening && <Badge>{g.opening}</Badge>}
            <Badge tone={g.rated ? "emerald" : "default"}>{g.rated ? "Rated" : "Unrated"}</Badge>
            {g.type === "tournament" && (
              <Link href="/tournaments" className="btn btn-sm btn-gold">
                <Trophy size={14} /> Tournament
              </Link>
            )}
          </div>
          <ErrorText>{moveError}</ErrorText>
        </div>

        {/* side panel */}
        <div className="panel flex flex-col max-h-[78vh]">
          <div className="flex border-b border-ink-700">
            <button
              className={`flex-1 py-3 text-sm font-medium ${tab === "moves" ? "text-emerald-glow border-b-2 border-emerald-brand -mb-px" : "text-ink-500"}`}
              onClick={() => setTab("moves")}
            >
              Moves
            </button>
            <button
              className={`flex-1 py-3 text-sm font-medium ${tab === "chat" ? "text-emerald-glow border-b-2 border-emerald-brand -mb-px" : "text-ink-500"}`}
              onClick={() => setTab("chat")}
            >
              Chat
            </button>
          </div>

          {tab === "moves" ? (
            <MoveList moves={moves} />
          ) : (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto scroll-thin p-3 space-y-2">
                {chat.length === 0 && (
                  <p className="text-xs text-ink-500 text-center py-4">Say hello 👋</p>
                )}
                {chat.map((c, i) => (
                  <div key={i} className="text-sm">
                    <span className="text-emerald-glow font-medium">{c.from}</span>{" "}
                    <span className="text-ink-500">{c.body}</span>
                  </div>
                ))}
              </div>
              {user ? (
                <form onSubmit={sendChat} className="p-2 border-t border-ink-700 flex gap-2">
                  <input
                    className="input flex-1"
                    style={{ height: 36 }}
                    placeholder="Message…"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    maxLength={200}
                  />
                  <button className="btn btn-sm btn-primary" style={{ height: 36 }}>
                    <Send size={14} />
                  </button>
                </form>
              ) : (
                <div className="p-3 text-xs text-ink-500 border-t border-ink-700">
                  Sign in to chat.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2 text-xs text-ink-500">
        <MessageSquare size={13} />
        {isDaily
          ? "Daily game — 24 hours per move."
          : g.type === "computer"
            ? "Computer game — moves are generated by Stockfish."
            : "Moves are validated server-side."}
      </div>
    </div>
  );
}

function PlayerBar({
  side,
  name,
  rating,
  clock,
  tc,
  active,
  isBot,
  thinking,
}: {
  side: "w" | "b";
  name: string;
  rating: number | null;
  clock: number | null;
  tc: string;
  active: boolean;
  isBot?: boolean;
  thinking?: boolean;
}) {
  const low = clock != null && clock < 20_000 && tc !== "daily";
  return (
    <div
      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border transition-colors ${
        active ? "border-emerald-brand/50 bg-emerald-brand/[0.06]" : "border-ink-700 bg-ink-850"
      }`}
    >
      <Avatar name={name || "?"} size={34} />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium truncate">
          {name || "TBD"}
          {isBot && <span className="ml-1.5 text-[11px] text-gold-light">BOT</span>}
        </div>
        <div className="text-xs text-ink-500">{rating != null ? Math.round(rating) : "—"}</div>
      </div>
      {tc !== "daily" && (
        <div
          className={`font-mono text-lg font-semibold px-3 py-1 rounded-lg ${
            active
              ? low
                ? "bg-red-500/20 text-red-300 animate-pulse-soft"
                : "bg-ink-900 text-white"
              : "bg-ink-900/60 text-ink-500"
          }`}
        >
          {fmtClock(clock, tc)}
        </div>
      )}
      {thinking && active && (
        <span className="w-2 h-2 rounded-full bg-emerald-glow animate-pulse-soft" />
      )}
      {side === "w" ? (
        <span className="w-4 h-4 rounded-full bg-white border border-ink-500" title="White" />
      ) : (
        <span className="w-4 h-4 rounded-full bg-ink-950 border border-ink-500" title="Black" />
      )}
    </div>
  );
}

function MoveList({ moves }: { moves: MovePayload[] }) {
  const rows: Array<{ n: number; w?: MovePayload; b?: MovePayload }> = [];
  moves.forEach((m, i) => {
    if (i % 2 === 0) rows.push({ n: i / 2 + 1, w: m });
    else rows[rows.length - 1].b = m;
  });
  if (moves.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-sm text-ink-500 p-6 text-center">
        No moves yet — good luck!
      </div>
    );
  }
  return (
    <div className="flex-1 overflow-y-auto scroll-thin p-2">
      <table className="w-full text-sm">
        <tbody>
          {rows.map((r) => (
            <tr key={r.n} className="hover:bg-white/[0.03]">
              <td className="w-10 text-ink-500 py-1.5 text-right pr-2 font-mono text-xs">{r.n}.</td>
              <td className="py-1.5 px-2 font-mono">{r.w?.san ?? ""}</td>
              <td className="py-1.5 px-2 font-mono text-ink-300">{r.b?.san ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
