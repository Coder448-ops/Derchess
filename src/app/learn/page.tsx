"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BookOpen, ChevronRight, GraduationCap } from "lucide-react";
import { useApp } from "@/components/providers";
import { PageHeader, Card, Badge, EmptyState, Stat } from "@/components/ui";

interface Lesson {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  category: string;
  level: string;
  minutes: number;
  completed?: boolean;
}

export default function LearnPage() {
  const { user } = useApp();
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [category, setCategory] = useState("all");

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/lessons");
        const json = await res.json();
        if (json.ok) setLessons(json.data.lessons ?? []);
      } catch {
        /* ignore */
      }
    })();
  }, []);

  const cats = ["all", ...Array.from(new Set(lessons.map((l) => l.category)))];
  const shown = category === "all" ? lessons : lessons.filter((l) => l.category === category);
  const done = lessons.filter((l) => l.completed).length;

  return (
    <div>
      <PageHeader
        title="Chess Academy"
        subtitle="Interactive lessons — tactics, strategy, endgames and openings with real positions on the board."
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Stat label="Lessons" value={lessons.length} />
        <Stat label="Completed" value={done} accent="emerald" />
        <Stat label="Categories" value={cats.length - 1} />
        <Stat
          label="Progress"
          value={lessons.length ? `${Math.round((done / lessons.length) * 100)}%` : "—"}
          accent="gold"
        />
      </div>

      <div className="flex flex-wrap gap-2 mb-5">
        {cats.map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            className={`btn btn-sm ${category === c ? "btn-primary" : "btn-ghost"}`}
          >
            {c === "all" ? "All" : c}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <EmptyState title="Loading lessons…" body="One moment while the curriculum loads." />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {shown.map((l) => {
            return (
              <Link
                key={l.id}
                href={`/learn/${l.slug}`}
                className="panel p-5 flex flex-col hover:border-ink-600 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <Badge
                    tone={l.level === "beginner" ? "emerald" : l.level === "advanced" ? "gold" : "blue"}
                  >
                    {l.level}
                  </Badge>
                  {l.completed ? (
                    <Badge tone="emerald">✓ done</Badge>
                  ) : (
                    <BookOpen size={16} className="text-ink-500" />
                  )}
                </div>
                <h3 className="font-display text-lg text-white mt-3">{l.title}</h3>
                <div className="flex items-center justify-between mt-4 text-xs text-ink-500">
                  <span className="capitalize">{l.category} · {l.minutes} min</span>
                  <span className="text-emerald-glow flex items-center gap-0.5">
                    Start <ChevronRight size={13} />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {!user && (
        <Card className="mt-6 flex items-center gap-4">
          <GraduationCap size={28} className="text-gold-light" />
          <div className="flex-1">
            <h3 className="font-display text-lg">Track your progress</h3>
            <p className="text-sm text-ink-500">Sign in to complete lessons and unlock achievements.</p>
          </div>
          <Link href="/login?next=/learn" className="btn btn-primary">
            Sign in
          </Link>
        </Card>
      )}
    </div>
  );
}
