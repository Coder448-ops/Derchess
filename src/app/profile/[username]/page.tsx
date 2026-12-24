"use client";

/**
 * Public profile: ratings, stats, game history, puzzles, achievements, clubs.
 */
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useApp } from "@/components/providers";
import {
  PageHeader,
  Card,
  Badge,
  Tabs,
  Avatar,
  RatingChip,
  EmptyState,
  ErrorText,
  Stat,
} from "@/components/ui";
import { Trophy, CalendarDays, Target, Flame, UserPlus, MessageSquare, Swords } from "lucide-react";

interface ProfileData {
  user: {
    username: string;
    displayName: string | null;
    country: string | null;
    isCoach: boolean;
    isModerator: boolean;
    createdAt: number;
    ratings: Record<string, { rating: number; games: number; w?: number; d?: number; l?: number; peak?: number }>;
    stats: Record<string, number>;
    isFriend: boolean;
    friendPending: { direction: string; id: string } | null;
    isFollowing: boolean;
    clubCount: number;
  };
  achievements: Array<{ id: string; name: string; description: string; unlockedAt: number }>;
  clubs: Array<{ id: string; name: string; slug: string; role: string }>;
}

interface GameRow {
  id: string;
  result: string | null;
  winner: string | null;
  timeControl: string;
  rated: number;
  white: { username: string; change: number | null };
  black: { username: string; change: number | null };
  opening: string | null;
  endReason: string | null;
  createdAt: number;
  moves: number;
}

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { user, refresh, toast } = useApp();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [games, setGames] = useState<GameRow[]>([]);
  const [tab, setTab] = useState("games");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/profile/${encodeURIComponent(username)}`);
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? "Player not found.");
        return;
      }
      setProfile(json.data as ProfileData);
    } catch {
      setError("Failed to load profile.");
    }
  }, [username]);

  const loadGames = useCallback(async () => {
    try {
      const res = await fetch(`/api/games?username=${encodeURIComponent(username)}&limit=30`);
      const json = await res.json();
      if (json.ok) setGames(json.data.games ?? []);
    } catch {
      /* ignore */
    }
  }, [username]);

  useEffect(() => {
    void load();
    void loadGames();
  }, [load, loadGames]);

  async function friendAction() {
    if (!profile) return;
    setBusy(true);
    try {
      const u = profile.user;
      // exact /api/friends contract
      let payload: Record<string, unknown>;
      if (u.friendPending?.direction === "in") {
        payload = { action: "respond", requestId: Number(u.friendPending.id), accept: true };
      } else if (u.friendPending?.direction === "out") {
        payload = { action: "respond", requestId: Number(u.friendPending.id), accept: false };
      } else if (u.isFriend) {
        payload = { action: "remove", username: u.username };
      } else {
        payload = { action: "add", username: u.username };
      }
      const res = await fetch("/api/friends", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!json.ok) {
        toast(json.error ?? "Action failed.", "error");
        return;
      }
      const act = String(payload.action);
      toast(
        act === "add"
          ? "Friend request sent."
          : act === "remove"
            ? "Removed."
            : payload.accept === false
              ? "Request withdrawn."
              : "Friend added!",
        "success"
      );
      void load();
      void refresh();
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <div className="max-w-md mx-auto py-20 text-center">
        <h1 className="font-display text-2xl mb-2">Profile unavailable</h1>
        <p className="text-ink-500 text-sm mb-6">{error}</p>
        <Link href="/community" className="btn btn-primary">
          Browse players
        </Link>
      </div>
    );
  }
  if (!profile) {
    return <div className="min-h-[50vh] flex items-center justify-center text-ink-500">Loading profile…</div>;
  }

  const p = profile.user;
  const isMe = user?.username === p.username;
  const ratings = p.ratings ?? {};
  const rapid = ratings.rapid ?? { rating: 1200, games: 0 };
  const totalGames = p.stats?.games ?? 0;
  const wins = p.stats?.wins ?? 0;
  const draws = p.stats?.draws ?? 0;
  const losses = p.stats?.losses ?? 0;

  return (
    <div className="max-w-[1200px]">
      {/* header */}
      <div className="panel p-6 mb-5">
        <div className="flex flex-wrap items-center gap-5">
          <Avatar name={p.username} size={72} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display text-3xl text-white">{p.displayName || p.username}</h1>
              {p.isCoach && <Badge tone="gold">Coach</Badge>}
              {p.isModerator && <Badge tone="blue">Moderator</Badge>}
              {p.isFriend && <Badge tone="emerald">Friend</Badge>}
            </div>
            <div className="text-ink-500 text-sm mt-1">@{p.username}</div>
            <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-ink-500">
              {p.country && <span>📍 {p.country}</span>}
              <span className="flex items-center gap-1">
                <CalendarDays size={12} /> Member since{" "}
                {new Date(p.createdAt).toLocaleDateString(undefined, {
                  year: "numeric",
                  month: "short",
                })}
              </span>
              <span className="flex items-center gap-1">
                <Trophy size={12} /> {profile.achievements.length} achievements
              </span>
              <span>{p.clubCount} clubs</span>
            </div>
          </div>
          {user && !isMe && (
            <div className="flex gap-2">
              <button className="btn btn-primary" onClick={() => void friendAction()} disabled={busy}>
                <UserPlus size={15} />
                {p.friendPending?.direction === "in"
                  ? "Accept request"
                  : p.isFriend
                    ? "Friends ✓"
                    : p.friendPending?.direction === "out"
                      ? "Request sent"
                      : "Add friend"}
              </button>
              <Link href={`/community?msg=${p.username}`} className="btn btn-ghost">
                <MessageSquare size={15} /> Message
              </Link>
              <Link href={`/play?challenge=${p.username}`} className="btn btn-gold">
                <Swords size={15} /> Play
              </Link>
            </div>
          )}
        </div>

        {/* ratings row */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-6">
          {(["bullet", "blitz", "rapid", "daily", "puzzle"] as const).map((k) => {
            const r = ratings[k];
            return (
              <div key={k} className="panel-soft px-3.5 py-3 text-center">
                <div className="text-[11px] uppercase tracking-wider text-ink-500 capitalize">{k}</div>
                <div className="text-xl font-semibold text-white mt-0.5">
                  {r ? Math.round(r.rating) : "—"}
                </div>
                <div className="text-[11px] text-ink-500">{r?.games ?? 0} games</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        <Stat label="Games" value={totalGames} />
        <Stat label="Wins" value={wins} accent="emerald" sub={totalGames ? `${Math.round((wins / totalGames) * 100)}%` : undefined} />
        <Stat label="Draws" value={draws} />
        <Stat label="Losses" value={losses} accent={undefined} />
      </div>

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "games", label: "Games" },
          { id: "achievements", label: `Achievements (${profile.achievements.length})` },
          { id: "clubs", label: `Clubs (${profile.clubs.length})` },
        ]}
        className="mb-4"
      />

      {tab === "games" &&
        (games.length === 0 ? (
          <EmptyState title="No games yet" body="Finished games will appear here." />
        ) : (
          <Card>
            <ul className="flex flex-col gap-2">
              {games.map((g) => {
                const white = g.white.username;
                const black = g.black.username;
                const isWhite = white === p.username;
                const opp = isWhite ? black : white;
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
                        className={`w-9 h-9 rounded-md flex items-center justify-center text-xs font-bold shrink-0 ${
                          won ? "bg-emerald-brand/20 text-emerald-glow" : drew ? "bg-ink-700 text-ink-500" : "bg-red-500/15 text-red-300"
                        }`}
                      >
                        {won ? "W" : drew ? "D" : "L"}
                      </span>
                      <span className={`w-3.5 h-3.5 rounded-full border shrink-0 ${isWhite ? "bg-white border-ink-500" : "bg-ink-950 border-ink-500"}`} />
                      <span className="flex-1 min-w-0 text-sm">
                        <span className="text-white">vs {opp}</span>
                        <span className="block text-xs text-ink-500 truncate">
                          {g.timeControl} · {g.rated ? "rated" : "unrated"} · {g.opening ?? "—"}
                          {g.endReason ? ` · ${g.endReason}` : ""}
                        </span>
                      </span>
                      <RatingChip rating={0} change={change} />
                      <span className="text-xs text-ink-500 w-16 text-right">
                        {new Date(g.createdAt).toLocaleDateString()}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}

      {tab === "achievements" &&
        (profile.achievements.length === 0 ? (
          <EmptyState
            title="No achievements yet"
            body="Win games, solve puzzles and complete lessons to earn badges."
          />
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {profile.achievements.map((a) => (
              <Card key={a.id} className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-full bg-gold-brand/20 flex items-center justify-center shrink-0">
                  <Trophy size={17} className="text-gold-light" />
                </span>
                <div className="min-w-0">
                  <div className="font-medium text-white text-sm">{a.name}</div>
                  <div className="text-xs text-ink-500 mt-0.5">{a.description}</div>
                  <div className="text-[11px] text-ink-500 mt-1">
                    {new Date(a.unlockedAt).toLocaleDateString()}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ))}

      {tab === "clubs" &&
        (profile.clubs.length === 0 ? (
          <EmptyState title="No clubs" body={`${p.username} hasn't joined any clubs yet.`} />
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {profile.clubs.map((c) => (
              <Card key={c.id} className="flex items-center justify-between">
                <div>
                  <div className="font-medium text-white">{c.name}</div>
                  <Badge>{c.role}</Badge>
                </div>
                <Link href="/community" className="btn btn-sm btn-ghost">
                  Visit
                </Link>
              </Card>
            ))}
          </div>
        ))}

      <ErrorText>{error}</ErrorText>
    </div>
  );
}
