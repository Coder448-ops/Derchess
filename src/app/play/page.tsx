"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Swords, Bot, CalendarClock, Users, Radio, ChevronRight, Clock } from "lucide-react";
import { useApp } from "@/components/providers";
import { useLang } from "@/lib/i18n/provider";
import { PageHeader, Card, Badge, Tabs, EmptyState } from "@/components/ui";
import { realtime } from "@/lib/realtime/client";
import type { ServerMsg } from "@/realtime/protocol";
import { useRouter, useSearchParams } from "next/navigation";

const LIVE_TCS = [
  { key: "1+0", label: "1+0", cat: "Bullet" },
  { key: "2+1", label: "2+1", cat: "Bullet" },
  { key: "3+0", label: "3+0", cat: "Blitz" },
  { key: "3+2", label: "3+2", cat: "Blitz" },
  { key: "5+0", label: "5+0", cat: "Blitz" },
  { key: "5+3", label: "5+3", cat: "Blitz" },
  { key: "10+0", label: "10+0", cat: "Rapid" },
  { key: "10+5", label: "10+5", cat: "Rapid" },
  { key: "15+10", label: "15+10", cat: "Rapid" },
];

const BOT_LEVELS = [
  { level: 1, label: "Beginner", range: "≈ 600" },
  { level: 2, label: "Casual", range: "≈ 900" },
  { level: 3, label: "Intermediate", range: "≈ 1200" },
  { level: 4, label: "Advanced", range: "≈ 1500" },
  { level: 5, label: "Expert", range: "≈ 1800" },
  { level: 6, label: "Master", range: "≈ 2100" },
];

export default function PlayPage() {
  const { t } = useLang();
  const { user, toast } = useApp();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState("live");
  const [queueTc, setQueueTc] = useState("5+0");
  const [queueing, setQueueing] = useState(false);
  const [queueElapsed, setQueueElapsed] = useState(0);
  const [botLevel, setBotLevel] = useState(3);
  const [botColor, setBotColor] = useState<"w" | "b" | "random">("random");
  const [botTc, setBotTc] = useState("10+0");
  const [challengeUser, setChallengeUser] = useState("");
  const [challengeTc, setChallengeTc] = useState("5+0");
  const [openGames, setOpenGames] = useState<Array<Record<string, unknown>>>([]);

  // deep links: /play?mode=computer and /play?challenge=username
  useEffect(() => {
    const m = searchParams.get("mode");
    if (m === "computer" || m === "challenge" || m === "daily" || m === "live") setMode(m);
    const c = searchParams.get("challenge");
    if (c) {
      setChallengeUser(c);
      setMode("challenge");
      setChallengeTc((tc) => (tc === "daily" ? "5+0" : tc));
    }
  }, [searchParams]);

  // realtime: matchmaking + bot game start
  useEffect(() => {
    const off = realtime.subscribe((msg: ServerMsg) => {
      if (msg.t === "queued") {
        setQueueing(true);
        toast(`Searching for an opponent (${msg.timeControl})…`);
      }
      if (msg.t === "dequeued") setQueueing(false);
      if (msg.t === "matched") {
        setQueueing(false);
        setQueueElapsed(0);
        router.push(`/game/${msg.gameId}`);
      }
      if (msg.t === "error" && msg.code === "rate") return;
      if (msg.t === "error") toast(msg.message, "error");
    });
    return off;
  }, [toast, router]);

  useEffect(() => {
    if (!queueing) return;
    const t = setInterval(() => setQueueElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [queueing]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      try {
        const res = await fetch("/api/games?limit=8");
        const json = await res.json();
        if (json.ok) {
          setOpenGames(
            (json.data.games as Array<Record<string, unknown>>).filter((g) => g.result === null)
          );
        }
      } catch {
        /* ignore */
      }
    })();
  }, [user]);

  function startQueue() {
    if (!user) {
      router.push("/login?next=/play");
      return;
    }
    realtime.send({ t: "queue", timeControl: queueTc, rated: true });
  }

  function cancelQueue() {
    realtime.send({ t: "dequeue" });
    setQueueing(false);
    setQueueElapsed(0);
  }

  function startBot() {
    if (!user) {
      router.push("/login?next=/play");
      return;
    }
    realtime.send({ t: "botGame", timeControl: botTc, color: botColor, level: botLevel });
  }

  async function sendChallenge(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      router.push("/login?next=/play");
      return;
    }
    if (!challengeUser.trim()) return;
    if (challengeTc === "daily") {
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "daily", opponent: challengeUser.trim() }),
      });
      const json = await res.json();
      if (!json.ok) {
        toast(json.error, "error");
        return;
      }
      toast("Daily challenge created!", "success");
      router.push(`/game/${json.data.gameId}`);
      return;
    }
    realtime.send({
      t: "challenge",
      toUsername: challengeUser.trim(),
      timeControl: challengeTc,
      rated: false,
      type: "live",
    });
    toast(`Challenge sent to ${challengeUser.trim()} — waiting for a response…`, "success");
  }

  const mm = Math.floor(queueElapsed / 60);
  const ss = String(queueElapsed % 60).padStart(2, "0");

  return (
    <div className="max-w-6xl mx-auto">
      <PageHeader
        title={t("nav.play")}
        subtitle={
          user
            ? t("play.subtitleAs", { name: user.username })
            : t("play.subtitle")
        }
      />

      <Tabs
        active={mode}
        onChange={(m) => {
          // "daily" is only valid for the Daily tab — restore a live clock when
          // switching back to the live Challenge tab.
          if (m === "challenge" && challengeTc === "daily") setChallengeTc("5+0");
          setMode(m);
        }}
        tabs={[
          { id: "live", label: "Live game" },
          { id: "computer", label: "Play computer" },
          { id: "challenge", label: "Challenge" },
          { id: "daily", label: "Daily chess" },
        ]}
      />

      <div className="mt-6">
        {mode === "live" && (
          <div className="grid lg:grid-cols-2 gap-5">
            <Card>
              <div className="flex items-center gap-2 mb-1">
                <Radio size={18} className="text-emerald-glow" />
                <h2 className="font-display text-xl">Matchmaking</h2>
              </div>
              <p className="text-ink-500 text-sm mb-4">
                Paired by rating within your time control. Rated games update your Glicko-2 rating.
              </p>

              <div className="grid grid-cols-3 gap-2 mb-4">
                {LIVE_TCS.map((tc) => (
                  <button
                    key={tc.key}
                    onClick={() => setQueueTc(tc.key)}
                    className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      queueTc === tc.key
                        ? "border-emerald-brand/60 bg-emerald-brand/10"
                        : "border-ink-600 hover:border-ink-500 bg-ink-900"
                    }`}
                  >
                    <div className="font-semibold text-sm">{tc.label}</div>
                    <div className="text-[11px] text-ink-500">{tc.cat}</div>
                  </button>
                ))}
              </div>

              {queueing ? (
                <div className="flex items-center gap-3">
                  <div className="panel-soft px-4 py-3 flex-1 flex items-center gap-3">
                    <span className="w-2 h-2 rounded-full bg-emerald-glow animate-pulse-soft" />
                    <span className="text-sm">
                      Searching… <span className="font-mono text-ink-500">{mm}:{ss}</span>
                    </span>
                  </div>
                  <button className="btn btn-ghost" onClick={cancelQueue}>
                    Cancel
                  </button>
                </div>
              ) : (
                <button className="btn btn-primary w-full" onClick={startQueue}>
                  <Swords size={17} /> Find a game · {queueTc}
                </button>
              )}
            </Card>

            <Card>
              <div className="flex items-center gap-2 mb-1">
                <Users size={18} className="text-gold-light" />
                <h2 className="font-display text-xl">Your open games</h2>
              </div>
              <p className="text-ink-500 text-sm mb-4">Games waiting on your move (daily &amp; casual).</p>
              {openGames.length === 0 ? (
                <div className="text-sm text-ink-500 py-6 text-center">
                  No open games — challenge a friend below.
                </div>
              ) : (
                <ul className="flex flex-col gap-2">
                  {openGames.map((g) => (
                    <li key={g.id as string}>
                      <Link
                        href={`/game/${g.id}`}
                        className="flex items-center justify-between panel-soft px-4 py-3 hover:border-ink-600 transition-colors"
                      >
                        <span className="text-sm">
                          <span className="text-white font-medium">
                            {String((g.white as { username: string }).username)} vs{" "}
                            {String((g.black as { username: string }).username)}
                          </span>
                          <span className="text-ink-500 ml-2">{g.timeControl as string}</span>
                        </span>
                        <Badge tone="emerald">Your move</Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-4 flex gap-2">
                <Link href="/watch" className="btn btn-ghost btn-sm flex-1 justify-center">
                  <Radio size={14} /> Watch live
                </Link>
                <Link href="/tournaments" className="btn btn-ghost btn-sm flex-1 justify-center">
                  <CalendarClock size={14} /> Tournaments
                </Link>
              </div>
            </Card>
          </div>
        )}

        {mode === "computer" && (
          <div className="grid lg:grid-cols-2 gap-5">
            <Card>
              <div className="flex items-center gap-2 mb-1">
                <Bot size={18} className="text-emerald-glow" />
                <h2 className="font-display text-xl">Stockfish opponent</h2>
              </div>
              <p className="text-ink-500 text-sm mb-4">
                Real engine moves at six strength levels. Computer games are unrated.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">
                {BOT_LEVELS.map((l) => (
                  <button
                    key={l.level}
                    onClick={() => setBotLevel(l.level)}
                    className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      botLevel === l.level
                        ? "border-emerald-brand/60 bg-emerald-brand/10"
                        : "border-ink-600 hover:border-ink-500 bg-ink-900"
                    }`}
                  >
                    <div className="font-semibold text-sm">{l.label}</div>
                    <div className="text-[11px] text-ink-500">{l.range}</div>
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 mb-4">
                {LIVE_TCS.filter((t) => !t.key.startsWith("1")).map((tc) => (
                  <button
                    key={tc.key}
                    onClick={() => setBotTc(tc.key)}
                    className={`btn btn-sm ${botTc === tc.key ? "tab-active" : "btn-ghost"}`}
                  >
                    {tc.label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2 mb-5">
                {(["w", "b", "random"] as const).map((c) => (
                  <button
                    key={c}
                    onClick={() => setBotColor(c)}
                    className={`btn btn-sm flex-1 ${botColor === c ? "tab-active" : "btn-ghost"}`}
                  >
                    {c === "w" ? "White" : c === "b" ? "Black" : "Random"}
                  </button>
                ))}
              </div>
              <button className="btn btn-primary w-full" onClick={startBot}>
                <Swords size={17} /> Start game
              </button>
            </Card>
            <Card className="flex flex-col justify-center">
              <h3 className="font-display text-lg mb-3">How levels work</h3>
              <ul className="text-sm text-ink-500 space-y-2.5">
                <li>
                  <span className="text-white font-medium">Beginner–Casual:</span> reduced engine skill
                  with occasional random opening moves.
                </li>
                <li>
                  <span className="text-white font-medium">Intermediate:</span> steady club-strength
                  Stockfish with short think time.
                </li>
                <li>
                  <span className="text-white font-medium">Expert–Master:</span> full strength with
                  deeper searches — bring your best.
                </li>
                <li className="pt-2 border-t border-ink-700">
                  Every bot move is validated server-side by the same chess rules as live play.
                </li>
              </ul>
            </Card>
          </div>
        )}

        {(mode === "challenge" || mode === "daily") && (
          <div className="grid lg:grid-cols-2 gap-5">
            <Card>
              <div className="flex items-center gap-2 mb-1">
                {mode === "daily" ? (
                  <CalendarClock size={18} className="text-gold-light" />
                ) : (
                  <Swords size={18} className="text-emerald-glow" />
                )}
                <h2 className="font-display text-xl">
                  {mode === "daily" ? "New daily game" : "Challenge a player"}
                </h2>
              </div>
              <p className="text-ink-500 text-sm mb-4">
                {mode === "daily"
                  ? "Correspondence chess: each player has 24 hours per move. Play at your own pace."
                  : "Send a private challenge. Live challenges need both players online; daily games can wait."}
              </p>
              <form onSubmit={sendChallenge} className="flex flex-col gap-3">
                <input
                  className="input"
                  placeholder="Opponent's username"
                  value={challengeUser}
                  onChange={(e) => setChallengeUser(e.target.value)}
                />
                <div className="flex gap-2 flex-wrap">
                  {(mode === "daily"
                    ? ["daily"]
                    : ["3+0", "5+0", "10+0", "15+10"]
                  ).map((tc) => (
                    <button
                      type="button"
                      key={tc}
                      onClick={() => setChallengeTc(tc)}
                      className={`btn btn-sm ${
                        challengeTc === tc || (mode === "daily" && tc === "daily")
                          ? "tab-active"
                          : "btn-ghost"
                      }`}
                    >
                      {tc}
                    </button>
                  ))}
                </div>
                <button className="btn btn-primary">
                  <ChevronRight size={17} /> Send challenge
                </button>
              </form>
            </Card>
            <Card>
              <h3 className="font-display text-lg mb-3">Friends online</h3>
              <FriendsList onChallenge={(name) => {
                setChallengeUser(name);
                setMode("challenge");
              }} />
            </Card>
          </div>
        )}
      </div>

      {/* open games shortcut for daily */}
      {openGames.length > 0 && mode !== "live" && (
        <div className="mt-6">
          <h3 className="font-display text-lg mb-2 flex items-center gap-2">
            <Clock size={16} className="text-ink-500" /> Waiting on you
          </h3>
          <div className="grid sm:grid-cols-2 gap-3">
            {openGames.map((g) => (
              <Link
                key={g.id as string}
                href={`/game/${g.id}`}
                className="panel px-4 py-3 flex items-center justify-between hover:border-ink-600 transition-colors"
              >
                <span className="text-sm">
                  {(g.white as { username: string }).username} vs {(g.black as { username: string }).username}
                </span>
                <Badge tone="emerald">Play</Badge>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function FriendsList({ onChallenge }: { onChallenge: (username: string) => void }) {
  const { user } = useApp();
  const [friends, setFriends] = useState<Array<{ username: string; isOnline: boolean; rating: number }>>(
    []
  );

  useEffect(() => {
    if (!user) return;
    void (async () => {
      try {
        const res = await fetch("/api/friends");
        const json = await res.json();
        if (json.ok) setFriends(json.data.friends);
      } catch {
        /* ignore */
      }
    })();
  }, [user]);

  if (!user) {
    return <p className="text-sm text-ink-500">Sign in to see your friends.</p>;
  }
  if (friends.length === 0) {
    return (
      <p className="text-sm text-ink-500">
        No friends yet — find players in{" "}
        <Link href="/community" className="text-emerald-glow underline">
          Community
        </Link>
        .
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-2">
      {friends.slice(0, 8).map((f) => (
        <li key={f.username} className="flex items-center justify-between panel-soft px-3.5 py-2.5">
          <span className="flex items-center gap-2 text-sm">
            <span
              className={`w-2 h-2 rounded-full ${f.isOnline ? "bg-emerald-glow" : "bg-ink-500"}`}
            />
            <Link href={`/profile/${f.username}`} className="hover:text-emerald-glow">
              {f.username}
            </Link>
            <span className="text-ink-500 text-xs">Rapid {Math.round(f.rating)}</span>
          </span>
          <button className="btn btn-sm btn-ghost" onClick={() => onChallenge(f.username)}>
            Challenge
          </button>
        </li>
      ))}
    </ul>
  );
}
