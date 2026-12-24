import { useEffect, useState } from "react";
import {
  IconArrowRight,
  IconBook,
  IconChart,
  IconCheck,
  IconCpu,
  IconPuzzle,
  IconUsers,
} from "../components/Icons";
import { PUZZLES } from "../lib/puzzles";
import { LESSONS } from "../lib/lessons";
import { getReadLessons, getSolvedPuzzles } from "../lib/storage";

function logoSrc(): string {
  const env = (import.meta as unknown as { env?: { BASE_URL?: string } }).env;
  const raw = env?.BASE_URL ?? "/";
  const base = raw.endsWith("/") ? raw : `${raw}/`;
  return `${base}logo.svg`;
}

export default function HomeScreen() {
  const [solved, setSolved] = useState<Record<string, boolean>>({});
  const [read, setRead] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setSolved(getSolvedPuzzles());
    setRead(getReadLessons());
  }, []);

  const solvedCount = PUZZLES.filter((puzzle) => solved[puzzle.id]).length;
  const readCount = LESSONS.filter((lesson) => read[lesson.id]).length;

  return (
    <div className="screen home-screen">
      <header className="home-header">
        <div className="brand">
          <span className="brand-mark">
            <img src={logoSrc()} alt="Derchess logo" className="brand-logo" />
          </span>
          <div>
            <div className="brand-name">Derchess</div>
            <div className="brand-tag">Chess that works offline</div>
          </div>
        </div>
      </header>

      <section className="hero-card">
        <div className="hero-eyebrow">
          <IconCpu size={14} /> PLAY OFFLINE
        </div>
        <h1 className="hero-title">Play chess against the computer</h1>
        <p className="hero-text">
          Pick your color and level. The engine is in the app, so it works without internet.
        </p>
        <a className="btn btn-primary btn-block" href="#/play">
          Start a game <IconArrowRight size={18} />
        </a>
        <div className="hero-chips">
          <span className="chip">
            <IconCheck size={13} /> 3 levels
          </span>
          <span className="chip">
            <IconCheck size={13} /> No internet needed
          </span>
        </div>
      </section>

      <section className="quick-grid" aria-label="More ways to play">
        <a className="quick-card" href="#/play/local">
          <span className="quick-icon">
            <IconUsers size={21} />
          </span>
          <span className="quick-title">Two Players</span>
          <span className="quick-text">Pass and play on one phone</span>
        </a>
        <a className="quick-card" href="#/puzzles">
          <span className="quick-icon">
            <IconPuzzle size={21} />
          </span>
          <span className="quick-title">Puzzles</span>
          <span className="quick-text">
            {solvedCount} of {PUZZLES.length} solved
          </span>
        </a>
        <a className="quick-card" href="#/learn">
          <span className="quick-icon">
            <IconBook size={21} />
          </span>
          <span className="quick-title">Learn</span>
          <span className="quick-text">
            {LESSONS.length} short lessons · {readCount} read
          </span>
        </a>
        <a className="quick-card" href="#/analysis">
          <span className="quick-icon">
            <IconChart size={21} />
          </span>
          <span className="quick-title">Analysis</span>
          <span className="quick-text">Move pieces and see the engine's view</span>
        </a>
      </section>
    </div>
  );
}
