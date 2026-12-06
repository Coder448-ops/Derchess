"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Swords,
  Bot,
  Puzzle,
  BookOpen,
  Trophy,
  Users,
  TrendingUp,
  Flame,
  CalendarDays,
  ChevronRight,
  Activity,
  Star,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { Card, Badge, Stat, EmptyState, Avatar, RatingChip } from "@/components/ui";
import { playSound } from "@/components/chess/sounds";

interface RecentGame {
  id: string;
  result: string | null;
  winner: string | null;
  timeControl: string;
  white: { username: string; change: number | null };
  black: { username: string; change: number | null };
  endReason: string | null;
  createdAt: number;
  opening: string | null;
}

export default function HomePage() {
  const { user, loading } = useApp();
  const [games, setGames] = useState<RecentGame[]>([]);
  const [tournaments, setTournaments] = useState<Array<Record<string, unknown>>>([]);
  const [friends, setFriends] = useState<Array<{ username: string; isOnline: boolean; rating: number }>>([]);
  const [dailyPuzzle, setDailyPuzzle] = useState<Record<string, unknown> | null>(null);
  const [lessons, setLessons] = useState<Array<Record<string, unknown>>>([]);

  useEffect(() => {
    if (loading) return;
    void (async () => {
      try {
        const [g, t, p, l] = await Promise.all([
          fetch(user ? "/api/games?limit=6" : "/api/watch").then((r) => r.json()).catch(() => null),
          fetch("/api/tournaments?status=scheduled").then((r) => r.json()).catch(() => null),
          fetch("/api/puzzles/daily").then((r) => r.json()).catch(() => null),
          fetch("/api/lessons").then((r) => r.json()).catch(() => null),
        ]);
        if (g?.ok) setGames(g.data.games ?? g.data.games ?? []);
        if (t?.ok) setTournaments((t.data.tournaments ?? []).slice(0, 3));
        if (p?.ok) setDailyPuzzle(p.data.puzzle);
        if (l?.ok) setLessons((l.data.lessons ?? []).slice(0, 3));
        if (user) {
          const f = await fetch("/api/friends").then((r) => r.json()).catch(() => null);
          if (f?.ok) setFriends(f.data.friends ?? []);
        }
      } catch {
        /* page still renders with empty states */
      }
    })();
  }, [user, loading]);

  if (!loading && !user) {
    return <GuestHome dailyPuzzle={dailyPuzzle} lessons={lessons} tournaments={tournaments} />;
  }

  if (loading || !user) {
    return <div className="min-h-[60vh]" />;
  }

  const ratings = user.ratings ?? {};
  const rapid = ratings.rapid ?? { rating: 1200, games: 0, w: 0, d: 0, l: 0, peak: 1200 };
  const blitz = ratings.blitz ?? { rating: 1200, games: 0 };
  const bullet = ratings.bullet ?? { rating: 1200, games: 0 };
  const puzzleRating = ratings.puzzle ?? { rating: 1200, games: 0 };
  const stats = user.stats ?? { games: 0, wins: 0 };
  const winRate = stats.games > 0 ? Math.round((stats.wins / stats.games) * 100) : 0;
  const unlocked = user.achievements ?? [];
  const recentAch = unlocked.slice(0, 4);
  const onlineFriends = friends.filter((f) => f.isOnline);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <div className="max-w-[1400px]">
      {/* hero */}
      <div className="panel p-6 sm:p-8 mb-6 relative overflow-hidden">
        <div className="absolute inset-0 opacity-[0.07]" style={{
          backgroundImage:
            "radial-gradient(circle at 85% 20%, #10b981 0%, transparent 45%), radial-gradient(circle at 10% 90%, #d4af37 0%, transparent 40%)",
        }} />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="text-ink-500 text-sm">{greeting},</p>
            <h1 className="font-display text-3xl sm:text-4xl text-white mt-1">
              {user.displayName || user.username}
            </h1>
            <div className="flex flex-wrap gap-4 mt-4 text-sm">
              <span className="flex items-center gap-1.5">
                <TrendingUp size={15} className="text-emerald-glow" />
                Rapid <strong className="text-white">{Math.round(rapid.rating)}</strong>
                <span className="text-ink-500">({rapid.games} games)</span>
              </span>
              <span className="text-ink-500">·</span>
              <span className="flex items-center gap-1.5">
                Blitz <strong className="text-white">{Math.round(blitz.rating)}</strong>
              </span>
              <span className="text-ink-500">·</span>
              <span className="flex items-center gap-1.5">
                Bullet <strong className="text-white">{Math.round(bullet.rating)}</strong>
              </span>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <Link
              href="/play"
              className="btn btn-primary text-[15px] px-7"
              onClick={() => playSound("start")}
            >
              <Swords size={18} /> Quick Play
            </Link>
            <Link href="/play?mode=computer" className="btn btn-gold text-[15px] px-7">
              <Bot size={18} /> Play Computer
            </Link>
          </div>
        </div>
      </div>

      {/* stat strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Stat label="Games played" value={stats.games} sub={`${winRate}% win rate`} />
        <Stat
          label="Puzzle rating"
          value={Math.round(puzzleRating.rating)}
          sub={`${puzzleRating.games} solved`}
          accent="emerald"
        />
        <Stat
          label="Achievements"
          value={unlocked.length}
          sub={unlocked.length ? `Latest: ${unlocked[0]?.name ?? ""}` : "Win a game to start"}
          accent="gold"
        />
        <Stat
          label="Training"
          value={lessons.filter((l) => l.completed).length}
          sub={`of ${lessons.length} lessons done`}
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        {/* left column */}
        <div className="lg:col-span-2 flex flex-col gap-5">
          {/* daily puzzle */}
          <Card>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-xl flex items-center gap-2">
                <Puzzle size={18} className="text-gold-light" /> Daily Puzzle
              </h2>
              <Link href="/puzzles" className="text-sm text-emerald-glow flex items-center gap-1">
                Solve more <ChevronRight size={14} />
              </Link>
            </div>
            {dailyPuzzle ? (
              <div className="flex flex-wrap items-center gap-4 justify-between panel-soft px-4 py-3.5">
                <div>
                  <div className="text-sm text-white font-medium capitalize">
                    {String(dailyPuzzle.theme)} · {String(dailyPuzzle.difficulty)}
                  </div>
                  <div className="text-xs text-ink-500 mt-0.5">
                    Rated {Math.round(Number(dailyPuzzle.rating))} — find the best move
                  </div>
                </div>
                <Link
                  href={`/puzzles?daily=${dailyPuzzle.id}`}
                  className="btn btn-gold btn-sm"
                  onClick={() => playSound("start")}
                >
                  Solve today&apos;s puzzle
                </Link>
              </div>
            ) : (
              <p className="text-sm text-ink-500">Puzzles are being generated… refresh shortly.</p>
            )}
          </Card>

          {/* recent games */}
          <Card>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-xl flex items-center gap-2">
                <Activity size={18} className="text-emerald-glow" /> Recent games
              </h2>
              <Link href={`/profile/${user.username}`} className="text-sm text-emerald-glow flex items-center gap-1">
                All games <ChevronRight size={14} />
              </Link>
            </div>
            {games.length === 0 ? (
              <EmptyState
                title="No games yet"
                body="Your first game is one click away — play a rated match or face the computer."
                action={
                  <Link href="/play" className="btn btn-primary">
                    <Swords size={16} /> Play now
                  </Link>
                }
              />
            ) : (
              <ul className="flex flex-col gap-2">
                {games.map((g) => {
                  const isWhite = g.white.username === user.username;
                  const myColor = isWhite ? "w" : "b";
                  const won = g.winner === myColor;
                  const drew = !g.winner && g.result === "1/2-1/2";
                  const change = isWhite ? g.white.change : g.black.change;
                  return (
                    <li key={g.id}>
                      <Link
                        href={`/game/${g.id}`}
                        className="flex items-center gap-3 panel-soft px-4 py-3 hover:border-ink-600 transition-colors"
                      >
                        <span
                          className={`w-9 h-9 rounded-md flex items-center justify-center text-xs font-bold ${
                            won
                              ? "bg-emerald-brand/20 text-emerald-glow"
                              : drew
                                ? "bg-ink-700 text-ink-500"
                                : "bg-red-500/15 text-red-300"
                          }`}
                        >
                          {won ? "W" : drew ? "D" : "L"}
                        </span>
                        <span className="flex-1 min-w-0 text-sm">
                          <span className="text-white">
                            {isWhite ? "vs " : "vs "}
                            {isWhite ? g.black.username : g.white.username}
                          </span>
                          <span className="text-ink-500 ml-2 text-xs">
                            {g.timeControl} · {g.opening ?? "—"}
                          </span>
                        </span>
                        <RatingChip rating={0} change={change} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* recommended lessons */}
          <Card>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-xl flex items-center gap-2">
                <BookOpen size={18} className="text-sky-300" /> Recommended lessons
              </h2>
              <Link href="/learn" className="text-sm text-emerald-glow flex items-center gap-1">
                Academy <ChevronRight size={14} />
              </Link>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              {lessons.map((l) => (
                <Link
                  key={l.id as string}
                  href={`/learn/${l.slug}`}
                  className="panel-soft p-4 hover:border-ink-600 transition-colors"
                >
                  <Badge tone={l.level === "beginner" ? "emerald" : l.level === "advanced" ? "gold" : "blue"}>
                    {l.level as string}
                  </Badge>
                  <div className="font-medium text-sm mt-2 text-white">{l.title as string}</div>
                  <div className="text-xs text-ink-500 mt-1">
                    {l.category as string} · {l.minutes as number} min
                    {l.completed ? " · ✓ done" : ""}
                  </div>
                </Link>
              ))}
              {lessons.length === 0 && (
                <p className="text-sm text-ink-500 col-span-3">Lessons are loading…</p>
              )}
            </div>
          </Card>
        </div>

        {/* right column */}
        <div className="flex flex-col gap-5">
          {/* friends online */}
          <Card>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-lg flex items-center gap-2">
                <Users size={17} className="text-emerald-glow" /> Friends
              </h2>
              <span className="text-xs text-ink-500">{onlineFriends.length} online</span>
            </div>
            {friends.length === 0 ? (
              <p className="text-sm text-ink-500">
                No friends yet —{" "}
                <Link href="/community" className="text-emerald-glow underline">
                  find players
                </Link>
                .
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {friends.slice(0, 6).map((f) => (
                  <li key={f.username} className="flex items-center gap-2.5 text-sm">
                    <span className={`w-2 h-2 rounded-full ${f.isOnline ? "bg-emerald-glow" : "bg-ink-500"}`} />
                    <Link href={`/profile/${f.username}`} className="hover:text-emerald-glow flex-1 truncate">
                      {f.username}
                    </Link>
                    <span className="text-xs text-ink-500">{Math.round(f.rating)}</span>
                    {f.isOnline && (
                      <Link href={`/play?challenge=${f.username}`} className="text-xs text-gold-light hover:underline">
                        play
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* tournaments */}
          <Card>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-lg flex items-center gap-2">
                <Trophy size={17} className="text-gold-light" /> Upcoming tournaments
              </h2>
              <Link href="/tournaments" className="text-xs text-emerald-glow">
                All
              </Link>
            </div>
            {tournaments.length === 0 ? (
              <p className="text-sm text-ink-500">
                Nothing scheduled —{" "}
                <Link href="/tournaments" className="text-emerald-glow underline">
                  create one
                </Link>
                .
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {tournaments.map((t) => (
                  <li key={t.id as string}>
                    <Link
                      href={`/tournaments/${t.slug as string}`}
                      className="block panel-soft px-3.5 py-3 hover:border-ink-600 transition-colors"
                    >
                      <div className="text-sm font-medium text-white truncate">{t.name as string}</div>
                      <div className="text-xs text-ink-500 mt-0.5 flex items-center gap-2">
                        <CalendarDays size={11} />
                        {new Date(Number(t.starts_at)).toLocaleString(undefined, {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        <span>· {t.format as string}</span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* achievements */}
          <Card>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-lg flex items-center gap-2">
                <Star size={17} className="text-gold-light" /> Achievements
              </h2>
            </div>
            {recentAch.length === 0 ? (
              <p className="text-sm text-ink-500 flex items-center gap-2">
                <Flame size={14} /> Play, solve and learn to unlock badges.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {recentAch.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 panel-soft px-3.5 py-2.5">
                    <span className="w-8 h-8 rounded-full bg-gold-brand/20 flex items-center justify-center">
                      <Trophy size={14} className="text-gold-light" />
                    </span>
                    <span className="text-sm">
                      <span className="text-white font-medium">{a.name}</span>
                      <span className="block text-xs text-ink-500">
                        {new Date(a.unlockedAt).toLocaleDateString()}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function GuestHome({
  dailyPuzzle,
  lessons,
  tournaments,
}: {
  dailyPuzzle: Record<string, unknown> | null;
  lessons: Array<Record<string, unknown>>;
  tournaments: Array<Record<string, unknown>>;
}) {
  return (
    <div>
      <div className="panel p-8 sm:p-14 text-center relative overflow-hidden mb-8">
        <div className="absolute inset-0 opacity-10" style={{
          backgroundImage:
            "radial-gradient(circle at 70% 30%, #10b981 0%, transparent 50%), radial-gradient(circle at 20% 80%, #d4af37 0%, transparent 45%)",
        }} />
        <div className="relative">
          <h1 className="font-display text-4xl sm:text-6xl text-white leading-tight">
            Chess, played <span className="text-emerald-glow">seriously</span>.
          </h1>
          <p className="text-ink-500 text-lg mt-4 max-w-2xl mx-auto">
            Live games with real clocks, Stockfish analysis, tactical puzzles, interactive lessons
            and tournaments — a complete chess platform, free to join.
          </p>
          <div className="flex flex-wrap gap-3 justify-center mt-8">
            <Link href="/register" className="btn btn-primary text-[15px] px-8">
              Create free account
            </Link>
            <Link href="/login" className="btn btn-ghost text-[15px] px-8">
              Sign in
            </Link>
            <Link href="/puzzles" className="btn btn-ghost text-[15px] px-8">
              <Puzzle size={17} /> Try a puzzle
            </Link>
          </div>
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-5 mb-8">
        <Card>
          <Swords size={22} className="text-emerald-glow mb-3" />
          <h3 className="font-display text-lg text-white">Real-time play</h3>
          <p className="text-ink-500 text-sm mt-1.5">
            Bullet to rapid with server-authoritative clocks, matchmaking, draw offers and takebacks.
          </p>
        </Card>
        <Card>
          <Activity size={22} className="text-gold-light mb-3" />
          <h3 className="font-display text-lg text-white">Stockfish analysis</h3>
          <p className="text-ink-500 text-sm mt-1.5">
            Evaluate any game move-by-move in your browser — blunders, best moves and accuracy.
          </p>
        </Card>
        <Card>
          <BookOpen size={22} className="text-sky-300 mb-3" />
          <h3 className="font-display text-lg text-white">Learn &amp; improve</h3>
          <p className="text-ink-500 text-sm mt-1.5">
            Interactive lessons from beginner to advanced, rated puzzles and opening explorer.
          </p>
        </Card>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        <Card>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-xl flex items-center gap-2">
              <Puzzle size={18} className="text-gold-light" /> Daily puzzle
            </h2>
            <Link href="/puzzles" className="text-sm text-emerald-glow">
              All puzzles →
            </Link>
          </div>
          {dailyPuzzle ? (
            <div className="panel-soft px-4 py-3.5 text-sm flex items-center justify-between">
              <span className="capitalize">
                {String(dailyPuzzle.theme)} · rated {Math.round(Number(dailyPuzzle.rating))}
              </span>
              <Link href={`/puzzles?daily=${dailyPuzzle.id}`} className="btn btn-gold btn-sm">
                Solve
              </Link>
            </div>
          ) : (
            <p className="text-sm text-ink-500">Loading…</p>
          )}
        </Card>
        <Card>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-xl flex items-center gap-2">
              <Trophy size={18} className="text-gold-light" /> Tournaments
            </h2>
            <Link href="/tournaments" className="text-sm text-emerald-glow">
              All →
            </Link>
          </div>
          {tournaments.length > 0 ? (
            <ul className="text-sm space-y-2">
              {tournaments.slice(0, 3).map((t) => (
                <li key={t.id as string} className="flex items-center justify-between panel-soft px-3.5 py-2.5">
                  <span>{t.name as string}</span>
                  <Badge>{t.format as string}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-500">No tournaments scheduled right now.</p>
          )}
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            {lessons.slice(0, 3).map((l) => (
              <Link key={l.id as string} href={`/learn/${l.slug}`} className="panel-soft py-2.5 px-2 text-xs hover:border-ink-600">
                <Avatar name={l.title as string} size={26} />
                <div className="mt-1.5 truncate text-ink-300">{l.title as string}</div>
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
