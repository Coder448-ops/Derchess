"use client";

/**
 * Interactive lesson player for the content schema:
 *  explain (read + optional board) · play (execute a move sequence) · quiz.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Chess } from "chess.js";
import { ChessBoard } from "@/components/chess/ChessBoard";
import { useApp } from "@/components/providers";
import { Badge } from "@/components/ui";
import { playSound } from "@/components/chess/sounds";
import { ChevronLeft, ChevronRight, CheckCircle2, XCircle, BookOpen, Trophy, Lightbulb } from "lucide-react";

type Step =
  | { type: "explain"; title?: string; text: string; fen?: string }
  | { type: "play"; prompt: string; fen: string; expected: string[]; hint?: string }
  | { type: "quiz"; question: string; options: string[]; correct: number; explain: string };

interface LessonData {
  id: string;
  slug: string;
  title: string;
  level: string;
  category: string;
  minutes: number;
  content: Step[];
  progress: { step_index?: number; completed?: number } | null;
}

export default function LessonPlayer() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const { user, refresh, toast } = useApp();

  const [lesson, setLesson] = useState<LessonData | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [quizPick, setQuizPick] = useState<number | null>(null);
  const [playedCount, setPlayedCount] = useState(0); // for play steps
  const [wrongFlash, setWrongFlash] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [error, setError] = useState("");
  const [finished, setFinished] = useState(false);
  const [completing, setCompleting] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch(`/api/lessons/${slug}`);
        const json = await res.json();
        if (!json.ok) {
          setError(json.error ?? "Lesson not found.");
          return;
        }
        const data: LessonData = json.data.lesson;
        const progress = json.data.progress as { step_index?: number; completed?: number } | null;
        setLesson(data);
        setStepIndex(progress && !progress.completed ? progress.step_index ?? 0 : 0);
      } catch {
        setError("Failed to load lesson.");
      }
    })();
  }, [slug, user]);

  const step = lesson?.content?.[stepIndex];
  const playDone = !step || step.type !== "play" || playedCount >= step.expected.length;

  const canAdvance = useMemo(() => {
    if (!step) return false;
    if (step.type === "quiz") return quizPick != null;
    if (step.type === "play") return playedCount >= step.expected.length;
    return true;
  }, [step, quizPick, playedCount]);

  const markComplete = useCallback(async () => {
    if (!lesson || completing) return;
    setCompleting(true);
    try {
      const res = await fetch("/api/lessons", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug: lesson.slug, stepIndex: lesson.content.length, completed: true }),
      });
      const json = await res.json().catch(() => ({ ok: false }));
      if (json.ok && json.data?.unlocked?.length) {
        toast(`Achievement unlocked: ${json.data.unlocked.join(", ")}`, "success");
      }
      setFinished(true);
      toast("Lesson completed!", "success");
      playSound("win");
      void refresh();
    } catch {
      setFinished(true);
    } finally {
      setCompleting(false);
    }
  }, [lesson, completing, refresh, toast]);

  const goNext = useCallback(() => {
    if (!lesson) return;
    // save step progress
    void fetch("/api/lessons", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slug: lesson.slug, stepIndex: stepIndex + 1, completed: false }),
    }).catch(() => {});
    setQuizPick(null);
    setPlayedCount(0);
    setShowHint(false);
    if (stepIndex >= lesson.content.length - 1) {
      void markComplete();
      return;
    }
    setStepIndex((i) => i + 1);
  }, [lesson, stepIndex, markComplete]);

  const goPrev = useCallback(() => {
    setQuizPick(null);
    setPlayedCount(0);
    setShowHint(false);
    setStepIndex((i) => Math.max(0, i - 1));
  }, []);

  // board fen for play steps (replay expected moves up to playedCount)
  const boardFen = useMemo(() => {
    if (!step) return "";
    const base =
      step.type === "play"
        ? step.fen
        : step.type === "explain" && step.fen
          ? step.fen
          : null;
    if (!base) return "";
    try {
      const c = new Chess(base);
      if (step.type === "play") {
        for (let i = 0; i < playedCount; i++) {
          const u = step.expected[i];
          c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.slice(4) || undefined });
        }
      }
      return c.fen();
    } catch {
      return base;
    }
  }, [step, playedCount]);

  const lastMove = useMemo(() => {
    if (step?.type !== "play" || playedCount === 0) return null;
    const u = step.expected[playedCount - 1];
    return { from: u.slice(0, 2), to: u.slice(2, 4) };
  }, [step, playedCount]);

  const onMove = useCallback(
    (from: string, to: string, promotion?: string): boolean => {
      if (step?.type !== "play" || playedCount >= step.expected.length) return false;
      try {
        const c = new Chess(boardFen);
        const m = c.move({ from, to, promotion: promotion || undefined });
        if (!m) {
          playSound("illegal");
          return false;
        }
        const uci = `${m.from}${m.to}${m.promotion ?? ""}`;
        const expected = step.expected[playedCount];
        const matches = uci === expected || (expected.length === 4 && uci.startsWith(expected));
        if (matches) {
          setPlayedCount((n) => n + 1);
          playSound(playedCount === 0 ? "move" : "capture");
          return true;
        }
        // wrong move — reject visually (return false keeps board unchanged)
        setWrongFlash(true);
        playSound("illegal");
        setTimeout(() => setWrongFlash(false), 700);
        return false;
      } catch {
        playSound("illegal");
        return false;
      }
    },
    [step, playedCount, boardFen]
  );

  if (error) {
    return (
      <div className="max-w-md mx-auto py-20 text-center">
        <h1 className="font-display text-2xl mb-2">Lesson unavailable</h1>
        <p className="text-ink-500 text-sm mb-6">{error}</p>
        <Link href="/learn" className="btn btn-primary">
          Back to Academy
        </Link>
      </div>
    );
  }
  if (!lesson || !step) {
    return <div className="min-h-[50vh] flex items-center justify-center text-ink-500">Loading lesson…</div>;
  }

  if (finished) {
    return (
      <div className="max-w-lg mx-auto py-16 text-center animate-fade-up">
        <Trophy size={48} className="mx-auto text-gold-light mb-4" />
        <h1 className="font-display text-3xl text-white">{lesson.title}</h1>
        <p className="text-ink-500 mt-2">Lesson complete — nice work!</p>
        <div className="flex gap-3 justify-center mt-8">
          <Link href="/learn" className="btn btn-ghost">
            <BookOpen size={15} /> More lessons
          </Link>
          <Link href="/puzzles" className="btn btn-primary">
            Practice puzzles
          </Link>
        </div>
      </div>
    );
  }

  const progress = ((stepIndex + 1) / lesson.content.length) * 100;
  const showBoard = step.type === "play" || (step.type === "explain" && Boolean(step.fen));

  return (
    <div className="max-w-[1200px]">
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Link href="/learn" className="btn btn-sm btn-ghost">
          <ChevronLeft size={15} /> Academy
        </Link>
        <Badge tone={lesson.level === "beginner" ? "emerald" : lesson.level === "advanced" ? "gold" : "blue"}>
          {lesson.level}
        </Badge>
        <span className="text-xs text-ink-500 capitalize">
          {lesson.category} · {lesson.minutes} min
        </span>
        <span className="ml-auto text-xs text-ink-500">
          Step {stepIndex + 1} / {lesson.content.length}
        </span>
      </div>

      <div className="h-1.5 bg-ink-850 rounded-full overflow-hidden mb-6">
        <div
          className="h-full bg-gradient-to-r from-emerald-brand to-gold-brand transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="mb-5">
        <h1 className="font-display text-2xl sm:text-3xl text-white">{lesson.title}</h1>
      </div>

      <div
        className={`grid ${showBoard ? "lg:grid-cols-[minmax(0,1fr)_400px]" : "lg:grid-cols-1"} gap-6`}
      >
        {showBoard && (
          <div className="relative">
            <ChessBoard
              fen={boardFen}
              orientation={step.type === "play" ? new Chess(step.fen).turn() : "w"}
              interactive={step.type === "play" && playedCount < step.expected.length}
              onMove={onMove}
              lastMove={lastMove}
              boardTheme={(user?.settings?.board_theme as string) ?? "emerald"}
              pieceSet={(user?.settings?.piece_set as string) ?? "classic"}
              showCoordinates
            />
            {wrongFlash && (
              <div className="absolute inset-0 bg-red-500/25 rounded-lg pointer-events-none animate-fade-up flex items-center justify-center z-10">
                <span className="text-white font-semibold bg-black/50 px-4 py-2 rounded-lg">
                  Not that move — try again
                </span>
              </div>
            )}
            {step.type === "play" && playDone && (
              <div className="absolute inset-0 bg-emerald-brand/20 rounded-lg pointer-events-none flex items-center justify-center z-10">
                <span className="text-white font-semibold bg-black/50 px-4 py-2 rounded-lg flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-glow" /> Sequence complete!
                </span>
              </div>
            )}
            {step.type === "play" && (
              <div className="mt-3 text-xs text-ink-500 font-mono">
                {playedCount}/{step.expected.length} moves played
              </div>
            )}
          </div>
        )}

        <div className="panel p-6">
          {step.type === "quiz" ? (
            <>
              <p className="text-white text-[15px] leading-relaxed mb-4">{step.question}</p>
              <div className="flex flex-col gap-2">
                {step.options.map((opt, i) => {
                  const picked = quizPick === i;
                  const isCorrect = step.correct === i;
                  return (
                    <button
                      key={i}
                      className={`btn justify-start text-left h-auto py-3 ${
                        picked
                          ? isCorrect
                            ? "border-emerald-brand bg-emerald-brand/10 text-emerald-glow"
                            : "border-red-500/60 bg-red-500/10 text-red-200"
                          : quizPick != null && isCorrect
                            ? "border-emerald-brand/60 text-emerald-glow"
                            : "btn-ghost"
                      }`}
                      onClick={() => {
                        if (quizPick != null) return;
                        setQuizPick(i);
                        if (isCorrect) playSound("check");
                        else playSound("illegal");
                      }}
                    >
                      <span className="font-mono text-xs text-ink-500 mr-2">
                        {String.fromCharCode(65 + i)}.
                      </span>
                      {opt}
                      {quizPick != null && isCorrect && <CheckCircle2 size={16} className="ml-auto" />}
                      {picked && !isCorrect && <XCircle size={16} className="ml-auto" />}
                    </button>
                  );
                })}
              </div>
              {quizPick != null && (
                <div
                  className={`mt-4 text-sm animate-fade-up ${
                    quizPick === step.correct ? "text-emerald-glow" : "text-amber-200"
                  }`}
                >
                  {quizPick === step.correct ? "Correct! " : "Not quite — "}
                  {step.explain}
                </div>
              )}
            </>
          ) : step.type === "play" ? (
            <>
              <div className="text-[15px] leading-relaxed text-white">{step.prompt}</div>
              <p className="text-sm text-ink-500 mt-3">
                {playDone
                  ? "Perfect — continue when ready."
                  : "Play the indicated moves on the board."}
              </p>
              {step.hint && (
                <button
                  type="button"
                  className="btn btn-sm btn-ghost mt-3"
                  onClick={() => setShowHint(true)}
                >
                  <Lightbulb size={14} /> Hint
                </button>
              )}
              {showHint && step.hint && (
                <div className="mt-2 text-sm bg-gold-brand/10 border border-gold-brand/30 rounded-lg px-3 py-2 text-gold-light animate-fade-up">
                  {step.hint}
                </div>
              )}
            </>
          ) : (
            <>
              {step.title && <h2 className="font-display text-xl text-white mb-3">{step.title}</h2>}
              <div className="text-[15px] leading-relaxed text-ink-300 whitespace-pre-line">
                {step.text}
              </div>
            </>
          )}

          <div className="flex items-center justify-between mt-8 pt-5 border-t border-ink-700">
            <button className="btn btn-ghost" onClick={goPrev} disabled={stepIndex === 0}>
              <ChevronLeft size={15} /> Back
            </button>
            <span className="flex-1" />
            <button className="btn btn-primary" onClick={goNext} disabled={!canAdvance}>
              {stepIndex >= lesson.content.length - 1 ? "Finish lesson" : "Continue"}{" "}
              <ChevronRight size={15} />
            </button>
          </div>
          {!canAdvance && step.type === "quiz" && quizPick == null && (
            <p className="text-xs text-ink-500 text-center mt-2">Choose an answer to continue.</p>
          )}
          {!canAdvance && step.type === "play" && (
            <p className="text-xs text-ink-500 text-center mt-2">
              Play all {step.expected.length} moves to continue.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
