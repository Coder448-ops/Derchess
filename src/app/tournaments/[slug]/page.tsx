"use client";

/**
 * Tournament detail: info, registration, live standings, your pairings.
 */
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useApp } from "@/components/providers";
import { PageHeader, Card, Badge, ErrorText, Stat, Avatar, Tabs } from "@/components/ui";
import { Trophy, Users, Timer, CheckCircle2, Swords, Play } from "lucide-react";

interface TInfo {
  id: string;
  name: string;
  format: string;
  timeControl: string;
  minPlayers: number;
  maxPlayers: number | null;
  startsAt: number;
  endsAt: number | null;
  status: string;
  description: string | null;
  registered: number;
  participants: number;
  youRegistered: boolean;
  games: { played: number; active: number };
}

interface Standing {
  rank: number;
  username: string;
  score: number;
  gamesPlayed: number;
}

interface Pairing {
  round: number;
  white: string;
  black: string;
  gameId: string | null;
  result: string | null;
}

export default function TournamentDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user, toast, refresh } = useApp();
  const [info, setInfo] = useState<TInfo | null>(null);
  const [standings, setStandings] = useState<Standing[]>([]);
  const [myGames, setMyGames] = useState<Pairing[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("standings");

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/tournaments/${slug}`);
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? "Tournament not found.");
        return;
      }
      setInfo(json.data.info);
      setStandings(json.data.standings ?? []);
      setMyGames(json.data.myGames ?? []);
    } catch {
      setError("Failed to load tournament.");
    }
  }, [slug]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 10_000);
    return () => clearInterval(t);
  }, [load]);

  async function register() {
    setBusy(true);
    try {
      const res = await fetch(`/api/tournaments/${slug}/register`, { method: "POST" });
      const json = await res.json();
      if (!json.ok) {
        toast(json.error ?? "Could not register.", "error");
        return;
      }
      toast(json.data.registered ? "Registered — good luck!" : "Unregistered.", "success");
      void refresh();
      void load();
    } catch {
      toast("Could not register.", "error");
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return (
      <div className="max-w-md mx-auto py-20 text-center">
        <h1 className="font-display text-2xl mb-2">Tournament unavailable</h1>
        <p className="text-ink-500 text-sm mb-6">{error}</p>
        <Link href="/tournaments" className="btn btn-primary">
          All tournaments
        </Link>
      </div>
    );
  }
  if (!info) {
    return <div className="min-h-[50vh] flex items-center justify-center text-ink-500">Loading…</div>;
  }

  const soon = info.startsAt - Date.now();
  const countdown =
    info.status === "scheduled" && soon > 0
      ? soon > 3600_000
        ? `${Math.floor(soon / 3600_000)}h ${Math.floor((soon % 3600_000) / 60_000)}m`
        : `${Math.floor(soon / 60_000)}m ${Math.floor((soon % 60_000) / 1000)}s`
      : null;

  return (
    <div className="max-w-[1200px]">
      <PageHeader
        title={info.name}
        subtitle={info.description ?? undefined}
        actions={
          <>
            <Badge tone={info.status === "running" ? "emerald" : info.status === "finished" ? "default" : "gold"}>
              {info.status}
            </Badge>
            {info.status !== "finished" && user && (
              info.youRegistered ? (
                <button className="btn btn-ghost" onClick={() => void register()} disabled={busy}>
                  <CheckCircle2 size={15} /> {busy ? "…" : "Registered — withdraw"}
                </button>
              ) : (
                <button className="btn btn-gold" onClick={() => void register()} disabled={busy}>
                  <Trophy size={15} /> {busy ? "Joining…" : "Register"}
                </button>
              )
            )}
            {!user && info.status !== "finished" && (
              <Link href={`/login?next=/tournaments/${slug}`} className="btn btn-primary">
                Sign in to join
              </Link>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Stat label="Format" value={info.format} accent="emerald" />
        <Stat label="Time control" value={info.timeControl} />
        <Stat
          label="Players"
          value={`${info.participants}`}
          sub={info.maxPlayers ? `max ${info.maxPlayers}` : `min ${info.minPlayers}`}
        />
        <Stat
          label={info.status === "scheduled" ? "Starts in" : "Status"}
          value={countdown ?? info.status}
          accent="gold"
        />
      </div>

      <div className="flex items-center gap-2 mb-4 flex-wrap text-sm text-ink-500">
        <Timer size={14} />{" "}
        {new Date(info.startsAt).toLocaleString(undefined, {
          weekday: "short",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })}
        <span className="text-ink-500">·</span>
        <Users size={14} /> {info.registered} registered
        <span className="text-ink-500">·</span>
        <Swords size={14} /> {info.games.played} games played
        {info.games.active > 0 && (
          <>
            <span className="text-ink-500">·</span>
            <span className="text-emerald-glow">{info.games.active} in progress</span>
          </>
        )}
      </div>

      {info.status === "scheduled" && (
        <Card className="mb-5 flex items-center gap-4">
          <Play size={20} className="text-gold-light shrink-0" />
          <p className="text-sm text-ink-300 flex-1">
            Pairings are generated automatically when the tournament starts.{" "}
            {info.youRegistered
              ? "You're in — good luck!"
              : "Register now to reserve your spot."}
          </p>
          {info.youRegistered && (
            <Badge tone="emerald">You&apos;re registered</Badge>
          )}
        </Card>
      )}

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "standings", label: "Standings" },
          { id: "games", label: "My games" },
        ]}
        className="mb-4"
      />

      {tab === "standings" ? (
        <Card>
          {standings.length === 0 ? (
            <p className="text-sm text-ink-500 py-6 text-center">
              No standings yet{info.status === "scheduled" ? " — the tournament hasn't started." : "."}
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-ink-500 border-b border-ink-700">
                  <th className="py-2 pr-3 w-12">#</th>
                  <th className="py-2 pr-3">Player</th>
                  <th className="py-2 pr-3 text-right">Score</th>
                  <th className="py-2 text-right">Games</th>
                </tr>
              </thead>
              <tbody>
                {standings.map((s) => (
                  <tr
                    key={s.username}
                    className={`border-b border-ink-800 hover:bg-white/[0.03] ${
                      s.username === user?.username ? "bg-emerald-brand/[0.07]" : ""
                    }`}
                  >
                    <td className="py-2.5 pr-3 font-mono text-ink-500">
                      {s.rank <= 3 && s.score > 0 ? (
                        <Trophy
                          size={14}
                          className={
                            s.rank === 1
                              ? "text-gold-light inline"
                              : s.rank === 2
                                ? "text-ink-300 inline"
                                : "text-amber-700 inline"
                          }
                        />
                      ) : (
                        s.rank
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Link
                        href={`/profile/${s.username}`}
                        className="flex items-center gap-2 hover:text-emerald-glow"
                      >
                        <Avatar name={s.username} size={24} />
                        <span className="text-white">{s.username}</span>
                        {s.username === user?.username && (
                          <span className="text-[10px] uppercase text-emerald-glow">you</span>
                        )}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-semibold text-white">{s.score}</td>
                    <td className="py-2.5 text-right text-ink-500">{s.gamesPlayed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      ) : (
        <Card>
          {myGames.length === 0 ? (
            <p className="text-sm text-ink-500 py-6 text-center">
              {info.status === "scheduled"
                ? "Games appear once the tournament starts."
                : "Play some games to appear here."}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {myGames.map((g, i) => (
                <li key={i} className="panel-soft px-4 py-3 flex items-center gap-3 text-sm">
                  <Badge>R{g.round}</Badge>
                  <span className="flex-1 text-white">
                    {g.white} vs {g.black}
                  </span>
                  <span className="font-mono text-ink-400">{g.result ?? "…"}</span>
                  {g.gameId && (
                    <Link href={`/game/${g.gameId}`} className="btn btn-sm btn-ghost">
                      {g.result ? "View" : "Play"}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
