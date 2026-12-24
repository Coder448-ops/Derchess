"use client";

/**
 * Community: friends, 1-on-1 messages, clubs, leaderboard.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useApp } from "@/components/providers";
import {
  PageHeader,
  Card,
  Badge,
  Tabs,
  EmptyState,
  Avatar,
  ErrorText,
  RatingChip,
  Modal,
} from "@/components/ui";
import { useLang } from "@/lib/i18n/provider";
import {
  Users,
  MessageSquare,
  Trophy,
  Search,
  Send,
  UserPlus,
  Crown,
  Shield,
  Play,
} from "lucide-react";

interface Friend {
  username: string;
  displayName: string;
  rating: number;
  isOnline: boolean;
  title: string | null;
}
interface Pending {
  id: number;
  username: string;
  displayName: string;
  createdAt: number;
}
interface Thread {
  id: string;
  username: string;
  lastMessage: { body: string; from: string; at: number } | null;
  unread: number;
}
interface Message {
  id: string;
  senderId: string;
  body: string;
  sentAt: number;
}
interface Club {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  members: number;
  joined: boolean;
  ownerId: string;
}
interface Leader {
  username: string;
  rating: number;
  games: number;
  winRate: number;
}

export default function CommunityPage() {
  return (
    <Suspense>
      <CommunityInner />
    </Suspense>
  );
}

function CommunityInner() {
  const { t } = useLang();
  const { user, refresh, toast } = useApp();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab");
  const [tab, setTab] = useState(
    initialTab === "messages" || initialTab === "clubs" || initialTab === "leaderboard"
      ? initialTab
      : "friends"
  );
  const initialMsg = searchParams.get("msg");

  useEffect(() => {
    if (initialMsg) setTab("messages");
  }, [initialMsg]);

  return (
    <div>
      <PageHeader
        title={t("nav.community")}
        subtitle={t("community.subtitle")}
      />
      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "friends", label: "Friends" },
          { id: "messages", label: "Messages" },
          { id: "clubs", label: "Clubs" },
          { id: "leaderboard", label: "Leaderboard" },
        ]}
        className="mb-5"
      />
      {!user && tab !== "leaderboard" ? (
        <EmptyState
          title="Sign in to connect"
          body="Friends, messages and clubs are available to registered players."
          action={
            <Link href={`/login?next=/community`} className="btn btn-primary">
              Sign in
            </Link>
          }
        />
      ) : tab === "friends" ? (
        <FriendsTab refresh={refresh} toast={toast} />
      ) : tab === "messages" ? (
        <MessagesTab initialWith={initialMsg} />
      ) : tab === "clubs" ? (
        <ClubsTab toast={toast} />
      ) : (
        <LeaderboardTab />
      )}
    </div>
  );
}

function FriendsTab({ refresh, toast }: { refresh: () => Promise<void>; toast: (m: string, t?: "success" | "error") => void }) {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Array<{ username: string; rating: number }>>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/friends");
      const json = await res.json();
      if (json.ok) {
        setFriends(json.data.friends ?? []);
        setPending(json.data.requests ?? []);
      } else setError(json.error ?? "");
    } catch {
      setError("Failed to load friends.");
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 15_000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/profile/${encodeURIComponent(query.trim())}`);
        const json = await res.json();
        if (json.ok && json.data?.username) {
          setResults([{ username: json.data.username, rating: json.data.ratings?.rapid?.rating ?? 1200 }]);
        } else setResults([]);
      } catch {
        setResults([]);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [query]);

  async function request(username: string) {
    try {
      const res = await fetch("/api/friends", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "add", username }),
      });
      const json = await res.json();
      if (!json.ok) {
        toast(json.error ?? "Could not send request.", "error");
        return;
      }
      toast("Friend request sent.", "success");
      setQuery("");
      setResults([]);
      void load();
    } catch {
      toast("Could not send request.", "error");
    }
  }

  async function act(action: "accept" | "decline" | "remove", id: number | string) {
    try {
      // NOTE: must match the /api/friends contract exactly
      const payload =
        action === "accept"
          ? { action: "respond", requestId: Number(id), accept: true }
          : action === "decline"
            ? { action: "respond", requestId: Number(id), accept: false }
            : { action: "remove", username: String(id) };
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
      void load();
      void refresh();
    } catch {
      toast("Action failed.", "error");
    }
  }

  return (
    <div className="grid lg:grid-cols-[1fr_340px] gap-5">
      <Card>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl flex items-center gap-2">
            <Users size={17} className="text-emerald-glow" /> Friends ({friends.length})
          </h2>
        </div>
        <ErrorText>{error}</ErrorText>
        {friends.length === 0 ? (
          <EmptyState
            title="No friends yet"
            body="Search for players by username and send a challenge their way."
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {friends.map((f) => (
              <li key={f.username} className="panel-soft px-4 py-3 flex items-center gap-3">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${f.isOnline ? "bg-emerald-glow animate-pulse-soft" : "bg-ink-500"}`}
                />
                <Avatar name={f.username} size={34} />
                <div className="flex-1 min-w-0">
                  <Link href={`/profile/${f.username}`} className="text-sm font-medium text-white hover:text-emerald-glow block truncate">
                    {f.username}
                  </Link>
                  <div className="text-xs text-ink-500">
                    {Math.round(f.rating)} · {f.isOnline ? "online" : "offline"}
                    {f.title ? ` · ${f.title}` : ""}
                  </div>
                </div>
                <Link href={`/play?challenge=${f.username}`} className="btn btn-sm btn-primary">
                  <Play size={13} /> Challenge
                </Link>
                <button
                  className="btn btn-sm btn-ghost"
                  title="Remove friend"
                  onClick={() => void act("remove", f.username)}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="flex flex-col gap-5">
        <Card>
          <h3 className="font-display text-lg mb-3 flex items-center gap-2">
            <UserPlus size={16} className="text-gold-light" /> Add friend
          </h3>
          <input
            className="input"
            placeholder="Username…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {results.length > 0 && (
            <ul className="mt-2 flex flex-col gap-1.5 animate-fade-up">
              {results.map((r) => (
                <li key={r.username} className="panel-soft px-3 py-2.5 flex items-center gap-2 text-sm">
                  <Avatar name={r.username} size={26} />
                  <span className="flex-1 text-white">{r.username}</span>
                  <span className="text-xs text-ink-500">{Math.round(r.rating)}</span>
                  <button className="btn btn-sm btn-primary" onClick={() => void request(r.username)}>
                    Add
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h3 className="font-display text-lg mb-3">Requests</h3>
          {pending.length === 0 ? (
            <p className="text-sm text-ink-500">No pending requests.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {pending.map((p) => (
                <li key={p.id} className="panel-soft px-3 py-2.5 flex items-center gap-2 text-sm">
                  <Avatar name={p.username} size={26} />
                  <span className="flex-1 text-white truncate">{p.username}</span>
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={() => void act("accept", p.id)}
                  >
                    Accept
                  </button>
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => void act("decline", p.id)}
                  >
                    Decline
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function MessagesTab({ initialWith }: { initialWith?: string | null }) {
  const { user } = useApp();
  const [threads, setThreads] = useState<Thread[]>([]);
  const [active, setActive] = useState<string | null>(initialWith ?? null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadThreads = useCallback(async () => {
    try {
      const res = await fetch("/api/messages");
      const json = await res.json();
      if (json.ok) setThreads(json.data.threads ?? []);
      else setError(json.error ?? "");
    } catch {
      setError("Failed to load messages.");
    }
  }, []);

  useEffect(() => {
    void loadThreads();
    const t = setInterval(() => void loadThreads(), 20_000);
    return () => clearInterval(t);
  }, [loadThreads]);

  const loadThread = useCallback(async (username: string) => {
    setActive(username);
    try {
      const res = await fetch(`/api/messages?with=${encodeURIComponent(username)}`);
      const json = await res.json();
      if (json.ok) setMessages(json.data.messages ?? []);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    void loadThread(active);
    const t = setInterval(() => void loadThread(active), 10_000);
    return () => clearInterval(t);
  }, [active, loadThread]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!active || !text.trim()) return;
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ toUsername: active, body: text.trim() }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? "Send failed.");
        return;
      }
      setText("");
      setMessages((m) => [...m, json.data.message]);
      void loadThreads();
    } catch {
      setError("Send failed.");
    }
  }

  return (
    <div className="grid lg:grid-cols-[320px_1fr] gap-5 min-h-[55vh]">
      <Card className="flex flex-col">
        <h3 className="font-display text-lg mb-3 flex items-center gap-2">
          <MessageSquare size={16} className="text-emerald-glow" /> Conversations
        </h3>
        {threads.length === 0 ? (
          <p className="text-sm text-ink-500">
            No messages yet — add a friend and say hi from their profile.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5 overflow-y-auto scroll-thin">
            {threads.map((t) => (
              <li key={t.id}>
                <button
                  className={`w-full text-left px-3 py-2.5 rounded-lg border text-sm transition-colors ${
                    active === t.username
                      ? "border-emerald-brand/50 bg-emerald-brand/[0.08]"
                      : "border-transparent hover:bg-white/[0.04]"
                  }`}
                  onClick={() => void loadThread(t.username)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-white font-medium truncate">{t.username}</span>
                    {t.unread > 0 && (
                      <span className="text-[10px] bg-emerald-brand text-black rounded-full px-1.5 font-bold">
                        {t.unread}
                      </span>
                    )}
                  </div>
                  {t.lastMessage && (
                    <div className="text-xs text-ink-500 truncate mt-0.5">
                      {t.lastMessage.from === user?.username ? "You: " : ""}
                      {t.lastMessage.body}
                    </div>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="flex flex-col min-h-[55vh]">
        {!active ? (
          <div className="flex-1 flex items-center justify-center text-sm text-ink-500">
            Select a conversation.
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 pb-3 border-b border-ink-700">
              <Avatar name={active} size={30} />
              <span className="font-medium text-white">{active}</span>
            </div>
            <div className="flex-1 overflow-y-auto scroll-thin p-4 space-y-3 min-h-0">
              {messages.map((m) => {
                const mine = m.senderId === user?.id;
                return (
                  <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[75%] px-3.5 py-2.5 rounded-xl text-sm ${
                        mine
                          ? "bg-emerald-brand/20 border border-emerald-brand/40 text-white"
                          : "bg-ink-850 border border-ink-700 text-ink-300"
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words">{m.body}</p>
                      <span className="block text-[10px] text-ink-500 mt-1">
                        {new Date(m.sentAt).toLocaleTimeString(undefined, {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
            <form onSubmit={send} className="flex gap-2 pt-3 border-t border-ink-700">
              <input
                className="input flex-1"
                placeholder="Type a message…"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={500}
              />
              <button className="btn btn-primary" disabled={!text.trim()}>
                <Send size={15} />
              </button>
            </form>
            <ErrorText>{error}</ErrorText>
          </>
        )}
      </Card>
    </div>
  );
}

function ClubsTab({ toast }: { toast: (m: string, t?: "success" | "error") => void }) {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/clubs");
      const json = await res.json();
      if (json.ok) {
        // map raw DB rows onto the Club shape used below
        setClubs(
          ((json.data.clubs ?? []) as Array<Record<string, unknown>>).map((r) => ({
            id: String(r.id),
            name: String(r.name),
            slug: String(r.slug ?? ""),
            description: (r.description as string | null) ?? null,
            members: Number(r.member_count ?? 0),
            joined: Boolean(r.isMember),
            ownerId: String(r.owner_id ?? ""),
          })) as Club[]
        );
      } else setError(json.error ?? "");
    } catch {
      setError("Failed to load clubs.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function join(c: Club) {
    try {
      const res = await fetch("/api/clubs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: c.joined ? "leave" : "join", clubId: c.id }),
      });
      const json = await res.json();
      if (!json.ok) {
        toast(json.error ?? "Action failed.", "error");
        return;
      }
      void load();
    } catch {
      toast("Action failed.", "error");
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const res = await fetch("/api/clubs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "create", name: name.trim(), description: description.trim() }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? "Create failed.");
        return;
      }
      setCreateOpen(false);
      setName("");
      setDescription("");
      toast("Club created!", "success");
      void load();
    } catch {
      setError("Create failed.");
    }
  }

  return (
    <div>
      <div className="flex justify-end mb-4">
        <button className="btn btn-primary" onClick={() => setCreateOpen(true)}>
          Create club
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
      {clubs.length === 0 ? (
        <EmptyState
          title="No clubs yet"
          body="Clubs are group communities — create the first one."
          action={
            <button className="btn btn-primary" onClick={() => setCreateOpen(true)}>
              Create club
            </button>
          }
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {clubs.map((c) => (
            <Card key={c.id} className="flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-lg text-white">{c.name}</h3>
                {c.members > 0 && <Badge>{c.members} members</Badge>}
              </div>
              {c.description && (
                <p className="text-sm text-ink-500 mt-2 flex-1">{c.description}</p>
              )}
              <div className="mt-4 flex items-center gap-2">
                <button
                  className={`btn btn-sm flex-1 ${c.joined ? "btn-ghost" : "btn-primary"}`}
                  onClick={() => void join(c)}
                >
                  {c.joined ? "Leave" : "Join"}
                </button>
                <Link href={`/profile/${c.ownerId}`} className="btn btn-sm btn-ghost" title="Owner">
                  <Crown size={13} className="text-gold-light" />
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create club">
        <form onSubmit={create} className="space-y-4">
          <div>
            <label className="label">Club name</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={60}
              placeholder="Tashkent Chess Club"
            />
          </div>
          <div>
            <label className="label">Description</label>
            <textarea
              className="input min-h-[80px]"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={300}
              placeholder="What is this club about?"
            />
          </div>
          <ErrorText>{error}</ErrorText>
          <div className="flex justify-end gap-3">
            <button type="button" className="btn btn-ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </button>
            <button className="btn btn-primary">Create</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function LeaderboardTab() {
  const [type, setType] = useState("rapid");
  const [rows, setRows] = useState<Leader[]>([]);
  const [scope, setScope] = useState("all");
  const [error, setError] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch(`/api/leaderboard?type=${type}&scope=${scope}`);
        const json = await res.json();
        if (json.ok) setRows(json.data.rows ?? []);
        else setError(json.error ?? "");
      } catch {
        setError("Failed to load leaderboard.");
      }
    })();
  }, [type, scope]);

  return (
    <div>
      <div className="flex flex-wrap gap-3 items-center mb-4">
        <Tabs
          active={type}
          onChange={setType}
          tabs={[
            { id: "rapid", label: "Rapid" },
            { id: "blitz", label: "Blitz" },
            { id: "bullet", label: "Bullet" },
            { id: "puzzle", label: "Puzzles" },
          ]}
        />
        <select className="input w-auto ml-auto" style={{ height: 34 }} value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="all">All time</option>
          <option value="month">This month</option>
          <option value="week">This week</option>
        </select>
      </div>
      <ErrorText>{error}</ErrorText>
      <Card>
        {rows.length === 0 ? (
          <EmptyState title="No ranked players yet" body="Play rated games to appear on the leaderboard." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-ink-500 border-b border-ink-700">
                <th className="py-2 pr-3 w-12">#</th>
                <th className="py-2 pr-3">Player</th>
                <th className="py-2 pr-3 text-right">Rating</th>
                <th className="py-2 pr-3 text-right">Games</th>
                <th className="py-2 text-right">Win %</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.username} className="border-b border-ink-800 hover:bg-white/[0.03]">
                  <td className="py-2.5 pr-3 font-mono">
                    {i === 0 ? (
                      <Crown size={15} className="text-gold-light" />
                    ) : i < 3 ? (
                      <span className="text-ink-300">{i + 1}</span>
                    ) : (
                      <span className="text-ink-500">{i + 1}</span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3">
                    <Link href={`/profile/${r.username}`} className="flex items-center gap-2 hover:text-emerald-glow">
                      <Avatar name={r.username} size={26} />
                      <span className="text-white">{r.username}</span>
                    </Link>
                  </td>
                  <td className="py-2.5 pr-3 text-right">
                    <RatingChip rating={r.rating} />
                  </td>
                  <td className="py-2.5 pr-3 text-right text-ink-500">{r.games}</td>
                  <td className="py-2.5 text-right text-emerald-glow">{r.winRate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
