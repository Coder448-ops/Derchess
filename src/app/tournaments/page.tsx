"use client";

/**
 * Tournaments: list by status + creation form (arena/swiss/round-robin/knockout).
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useApp } from "@/components/providers";
import { useLang } from "@/lib/i18n/provider";
import { PageHeader, Card, Badge, Tabs, EmptyState, ErrorText, Modal } from "@/components/ui";
import {
  Trophy,
  Users,
  CalendarDays,
  Plus,
  Timer,
  Swords,
  Crown,
} from "lucide-react";

interface Tournament {
  id: string;
  name: string;
  slug: string;
  format: string;
  timeControl: string;
  minPlayers: number;
  maxPlayers: number | null;
  registered: number;
  startsAt: number;
  status: string;
  description: string | null;
}

const STATUS_TABS = [
  { id: "scheduled", label: "Upcoming" },
  { id: "running", label: "Running" },
  { id: "finished", label: "Finished" },
];

const FORMATS = [
  { id: "arena", label: "Arena", desc: "Swiss-style infinite pairing — score points in every game" },
  { id: "swiss", label: "Swiss", desc: "Fixed rounds, paired by similar scores" },
  { id: "roundrobin", label: "Round robin", desc: "Everyone plays everyone" },
  { id: "knockout", label: "Knockout", desc: "Elimination bracket" },
];

const TCS = ["1+0", "3+0", "3+2", "5+0", "5+3", "10+0", "15+10"];

export default function TournamentsPage() {
  const { t } = useLang();
  const { user, toast } = useApp();
  const [status, setStatus] = useState("scheduled");
  const [list, setList] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/tournaments?status=${status}`);
      const json = await res.json();
      if (json.ok) setList(json.data.tournaments ?? []);
      else setError(json.error ?? "Failed to load.");
    } catch {
      setError("Failed to load tournaments.");
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <PageHeader
        title={t("nav.tournaments")}
        subtitle={t("tournaments.subtitle")}
        actions={
          <button className="btn btn-primary" onClick={() => setCreateOpen(true)}>
            <Plus size={16} /> Create tournament
          </button>
        }
      />

      <Tabs active={status} onChange={setStatus} tabs={STATUS_TABS} className="mb-5" />
      <ErrorText>{error}</ErrorText>

      {loading ? (
        <div className="text-ink-500 py-16 text-center">Loading tournaments…</div>
      ) : list.length === 0 ? (
        <EmptyState
          title={status === "scheduled" ? "No upcoming tournaments" : `No ${status} tournaments`}
          body={
            status === "scheduled"
              ? "Create the first one — it will appear here for everyone to join."
              : "Check back later or create your own."
          }
          action={
            <button className="btn btn-primary" onClick={() => setCreateOpen(true)}>
              <Plus size={16} /> Create
            </button>
          }
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {list.map((t) => (
            <Link
              key={t.id}
              href={`/tournaments/${t.slug}`}
              className="panel p-5 hover:border-ink-600 transition-colors flex flex-col"
            >
              <div className="flex items-start justify-between gap-2">
                <Badge tone={t.format === "knockout" ? "gold" : t.format === "arena" ? "emerald" : "blue"}>
                  {t.format}
                </Badge>
                <Badge tone={t.status === "running" ? "emerald" : "default"}>
                  {t.status === "running" && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-glow animate-pulse-soft mr-1 inline-block" />
                  )}
                  {t.status}
                </Badge>
              </div>
              <h3 className="font-display text-lg text-white mt-3">{t.name}</h3>
              {t.description && (
                <p className="text-sm text-ink-500 mt-1 line-clamp-2 flex-1">{t.description}</p>
              )}
              <div className="mt-4 pt-3 border-t border-ink-700 text-xs text-ink-500 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <Timer size={12} /> {t.timeControl} · {t.format}
                </div>
                <div className="flex items-center gap-1.5">
                  <Users size={12} /> {t.registered}
                  {t.maxPlayers ? ` / ${t.maxPlayers}` : ""} registered
                </div>
                <div className="flex items-center gap-1.5">
                  <CalendarDays size={12} />{" "}
                  {new Date(t.startsAt).toLocaleString(undefined, {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <CreateTournamentModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          setCreateOpen(false);
          setStatus("scheduled");
          void load();
          toast("Tournament created!", "success");
        }}
      />
    </div>
  );
}

function CreateTournamentModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState("");
  const [format, setFormat] = useState("arena");
  const [tc, setTc] = useState("3+0");
  const [minPlayers, setMinPlayers] = useState(4);
  const [maxPlayers, setMaxPlayers] = useState(16);
  const [startsInMin, setStartsInMin] = useState(10);
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/tournaments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          format,
          timeControl: tc,
          minPlayers: Number(minPlayers) || 4,
          maxPlayers: Number(maxPlayers) || null,
          startsAt: Date.now() + Number(startsInMin) * 60_000,
          description: description.trim() || null,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? "Failed to create.");
        return;
      }
      setName("");
      setDescription("");
      onCreated();
    } catch {
      setError("Failed to create.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Create tournament">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label">Name</label>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Friday Night Blitz"
            required
            maxLength={80}
          />
        </div>

        <div>
          <label className="label">Format</label>
          <div className="grid grid-cols-2 gap-2">
            {FORMATS.map((f) => (
              <button
                type="button"
                key={f.id}
                onClick={() => setFormat(f.id)}
                className={`text-left px-3 py-2.5 rounded-lg border text-sm transition-colors ${
                  format === f.id
                    ? "border-emerald-brand bg-emerald-brand/10"
                    : "border-ink-700 hover:border-ink-600"
                }`}
              >
                <span className="font-medium text-white block">{f.label}</span>
                <span className="text-xs text-ink-500">{f.desc}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Time control</label>
            <select className="input" value={tc} onChange={(e) => setTc(e.target.value)}>
              {TCS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Starts in</label>
            <select
              className="input"
              value={startsInMin}
              onChange={(e) => setStartsInMin(Number(e.target.value))}
            >
              {[1, 5, 10, 30, 60, 1440].map((m) => (
                <option key={m} value={m}>
                  {m < 60 ? `${m} min` : `${m / 60} h`}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Min players</label>
            <input
              type="number"
              className="input"
              min={2}
              max={128}
              value={minPlayers}
              onChange={(e) => setMinPlayers(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="label">Max players</label>
            <input
              type="number"
              className="input"
              min={0}
              max={512}
              value={maxPlayers}
              onChange={(e) => setMaxPlayers(Number(e.target.value))}
              placeholder="0 = unlimited"
            />
          </div>
        </div>

        <div>
          <label className="label">Description (optional)</label>
          <textarea
            className="input min-h-[70px]"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={400}
            placeholder="Friendly community arena — all welcome."
          />
        </div>

        <ErrorText>{error}</ErrorText>

        <div className="flex gap-3 justify-end pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? "Creating…" : (
              <>
                <Trophy size={15} /> Create
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
