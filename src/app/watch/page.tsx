"use client";

/**
 * Watch: live games being played right now (3s spectator delay).
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, Users, Play } from "lucide-react";
import { PageHeader, Badge, EmptyState, Avatar, Card } from "@/components/ui";
import { useLang } from "@/lib/i18n/provider";

interface WatchGame {
  id: string;
  white: string;
  black: string;
  whiteRating: number;
  blackRating: number;
  timeControl: string;
  type: string;
  turn: string;
  moveCount: number;
  spectating: number;
  opening: string | null;
}

export default function WatchPage() {
  const { t } = useLang();
  const [games, setGames] = useState<WatchGame[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/watch");
        const json = await res.json();
        if (alive && json.ok) setGames(json.data.games ?? []);
      } catch {
        /* ignore */
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    const t = setInterval(() => void load(), 8000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  return (
    <div>
      <PageHeader
        title={t("nav.watch")}
        subtitle={t("watch.subtitle")}
        actions={
          <Badge tone="emerald">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-glow animate-pulse-soft mr-1.5 inline-block" />
            {games.length} live
          </Badge>
        }
      />

      {loading ? (
        <div className="text-ink-500 py-16 text-center">Finding live games…</div>
      ) : games.length === 0 ? (
        <EmptyState
          title="No live games right now"
          body="Games appear here the moment players start moving. Why not start one yourself?"
          action={
            <Link href="/play" className="btn btn-primary">
              <Play size={16} /> Play now
            </Link>
          }
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {games.map((g) => (
            <Link
              key={g.id}
              href={`/game/${g.id}`}
              className="panel p-5 hover:border-ink-600 transition-colors group"
            >
              <div className="flex items-center justify-between mb-4">
                <Badge tone={g.type === "tournament" ? "gold" : "blue"}>
                  {g.timeControl} {g.type !== "live" ? `· ${g.type}` : ""}
                </Badge>
                <span className="text-xs text-ink-500 flex items-center gap-1">
                  <Eye size={12} /> {g.spectating}
                </span>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="w-3.5 h-3.5 rounded-full bg-white border border-ink-500 shrink-0" />
                  <Avatar name={g.white} size={26} />
                  <span className="text-sm text-white truncate flex-1">{g.white}</span>
                  <span className="text-xs text-ink-500">{Math.round(g.whiteRating)}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-3.5 h-3.5 rounded-full bg-ink-950 border border-ink-500 shrink-0" />
                  <Avatar name={g.black} size={26} />
                  <span className="text-sm text-white truncate flex-1">{g.black}</span>
                  <span className="text-xs text-ink-500">{Math.round(g.blackRating)}</span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-ink-700 flex items-center justify-between text-xs text-ink-500">
                <span>
                  {g.moveCount} moves · {g.turn === "w" ? "White" : "Black"} to move
                </span>
                <span className="text-emerald-glow flex items-center gap-1 group-hover:underline">
                  Watch <Play size={11} />
                </span>
              </div>
              {g.opening && (
                <div className="mt-2 text-xs text-ink-500 italic truncate">{g.opening}</div>
              )}
            </Link>
          ))}
        </div>
      )}

      <Card className="mt-6">
        <div className="flex items-center gap-3 text-sm text-ink-500">
          <Users size={16} className="text-emerald-glow shrink-0" />
          Spectators receive position updates with a three-second delay so live players are never
          disturbed. Tournament games may be broadcast with a longer delay.
        </div>
      </Card>
    </div>
  );
}
