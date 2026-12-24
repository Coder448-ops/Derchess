import { useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import Board from "../components/Board";
import DetailHeader from "../components/DetailHeader";
import { IconArrowRight, IconCheck, IconChevronRight } from "../components/Icons";
import { LESSONS, getLesson, getNextLessonId, type Lesson } from "../lib/lessons";
import { getReadLessons, markLessonRead } from "../lib/storage";

export default function LearnScreen({ id }: { id?: string }) {
  if (!id) return <LessonList />;
  const lesson = getLesson(id);
  if (!lesson) {
    return (
      <div className="screen detail-screen">
        <DetailHeader title="Lesson" backHref="#/learn" />
        <div className="empty-card">
          <h2>Lesson not found</h2>
          <p>This lesson does not exist.</p>
          <a className="btn btn-primary" href="#/learn">
            Back to lessons
          </a>
        </div>
      </div>
    );
  }
  return <LessonDetail key={lesson.id} lesson={lesson} />;
}

function LessonList() {
  const [read, setRead] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setRead(getReadLessons());
  }, []);

  const count = LESSONS.filter((lesson) => read[lesson.id]).length;

  return (
    <div className="screen">
      <header className="screen-head">
        <h1>Learn chess</h1>
        <p>Short lessons with clear diagrams. Read them anywhere, offline.</p>
      </header>
      <div className="progress-row">
        <div className="progress">
          <div
            className="progress-fill"
            style={{ width: `${(count / LESSONS.length) * 100}%` }}
          />
        </div>
        <span className="progress-label">
          {count} / {LESSONS.length} read
        </span>
      </div>
      <div className="list">
        {LESSONS.map((lesson, index) => {
          const done = Boolean(read[lesson.id]);
          return (
            <a
              key={lesson.id}
              className={`list-card ${done ? "is-done" : ""}`}
              href={`#/learn/${lesson.id}`}
            >
              <span className={`list-badge ${done ? "badge-done" : ""}`}>
                {done ? <IconCheck size={18} /> : String(index + 1).padStart(2, "0")}
              </span>
              <span className="list-main">
                <span className="list-title">{lesson.title}</span>
                <span className="list-meta">
                  {lesson.subtitle} · {lesson.minutes} min
                </span>
              </span>
              <IconChevronRight size={18} className="list-chevron" />
            </a>
          );
        })}
      </div>
    </div>
  );
}

function LessonDiagram({ fen, caption }: { fen: string; caption?: string }) {
  const board = useMemo(() => new Chess(fen).board(), [fen]);
  return (
    <figure className="lesson-diagram">
      <div className="board-wrap board-static">
        <Board
          board={board}
          orientation="w"
          interactive={false}
          showCoordinates
          label="Lesson diagram"
        />
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

function LessonDetail({ lesson }: { lesson: Lesson }) {
  useEffect(() => {
    markLessonRead(lesson.id);
  }, [lesson.id]);

  const nextId = getNextLessonId(lesson.id);

  return (
    <div className="screen detail-screen">
      <DetailHeader title="Lesson" backHref="#/learn" />
      <header className="lesson-head">
        <h1>{lesson.title}</h1>
        <p>{lesson.subtitle}</p>
        <div className="lesson-meta">
          <span className="chip chip-accent">{lesson.level}</span>
          <span className="chip">{lesson.minutes} min read</span>
        </div>
      </header>

      <div className="lesson-body">
        {lesson.sections.map((section, index) => (
          <section className="lesson-section" key={index}>
            {section.heading && <h2>{section.heading}</h2>}
            <p>{section.text}</p>
            {section.fen && <LessonDiagram fen={section.fen} caption={section.caption} />}
          </section>
        ))}
      </div>

      <div className="lesson-next">
        {nextId ? (
          <a className="btn btn-primary btn-block" href={`#/learn/${nextId}`}>
            Next lesson <IconArrowRight size={18} />
          </a>
        ) : (
          <a className="btn btn-primary btn-block" href="#/puzzles">
            Practice with puzzles <IconArrowRight size={18} />
          </a>
        )}
        <a className="btn btn-secondary btn-block" href="#/learn">
          All lessons
        </a>
      </div>
    </div>
  );
}
