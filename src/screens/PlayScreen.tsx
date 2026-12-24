import { useEffect, useState } from "react";
import type { Color } from "chess.js";
import GameView, { type PlayMode } from "./GameView";
import PieceImage from "../components/Piece";
import { IconArrowRight, IconCheck, IconCpu, IconUsers } from "../components/Icons";
import { DIFFICULTIES, type Difficulty } from "../lib/engine";
import { navigate } from "../lib/router";

type ColorChoice = "w" | "b" | "random";

interface PlayScreenProps {
  inGame: boolean;
  initialMode?: PlayMode;
  onImmersive: (value: boolean) => void;
}

interface Session {
  mode: PlayMode;
  playerColor: Color;
  difficulty: Difficulty;
  key: number;
}

const COLOR_OPTIONS: { id: ColorChoice; label: string }[] = [
  { id: "w", label: "White" },
  { id: "random", label: "Random" },
  { id: "b", label: "Black" },
];

export default function PlayScreen({ inGame, initialMode, onImmersive }: PlayScreenProps) {
  const [mode, setMode] = useState<PlayMode>(initialMode ?? "computer");
  const [colorChoice, setColorChoice] = useState<ColorChoice>("w");
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    if (initialMode) setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (inGame && !session) navigate("/play");
  }, [inGame, session]);

  useEffect(() => {
    onImmersive(inGame && session !== null);
    return () => onImmersive(false);
  }, [inGame, session, onImmersive]);

  function startGame(selectedMode: PlayMode) {
    const playerColor: Color =
      selectedMode === "local"
        ? "w"
        : colorChoice === "random"
          ? Math.random() < 0.5
            ? "w"
            : "b"
          : colorChoice;
    setSession({ mode: selectedMode, playerColor, difficulty, key: Date.now() });
    setMode(selectedMode);
    navigate("/play/game");
  }

  function exitGame() {
    setSession(null);
    navigate("/play");
  }

  if (inGame && session) {
    return (
      <GameView
        key={session.key}
        mode={session.mode}
        playerColor={session.playerColor}
        difficulty={session.difficulty}
        onExit={exitGame}
      />
    );
  }

  return (
    <div className="screen setup-screen">
      <header className="screen-head">
        <h1>New game</h1>
        <p>Play the computer or a friend on this phone. No internet needed.</p>
      </header>

      <div className="segmented segmented-2" role="tablist" aria-label="Game mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "computer"}
          className={mode === "computer" ? "active" : ""}
          onClick={() => setMode("computer")}
        >
          <IconCpu size={22} />
          <span>Play Computer</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "local"}
          className={mode === "local" ? "active" : ""}
          onClick={() => setMode("local")}
        >
          <IconUsers size={22} />
          <span>Two Players</span>
        </button>
      </div>

      {mode === "computer" ? (
        <>
          <section className="panel">
            <h2 className="panel-title">Your color</h2>
            <div className="segmented segmented-3" role="radiogroup" aria-label="Your color">
              {COLOR_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={colorChoice === option.id}
                  className={colorChoice === option.id ? "active" : ""}
                  onClick={() => setColorChoice(option.id)}
                >
                  {option.id === "random" ? (
                    <span className="color-random">
                      <PieceImage type="k" color="w" />
                      <PieceImage type="k" color="b" />
                    </span>
                  ) : (
                    <PieceImage type="k" color={option.id} className="color-piece" />
                  )}
                  <span>{option.label}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="panel">
            <h2 className="panel-title">Difficulty</h2>
            <div className="segmented segmented-3" role="radiogroup" aria-label="Difficulty">
              {(Object.keys(DIFFICULTIES) as Difficulty[]).map((level) => (
                <button
                  key={level}
                  type="button"
                  role="radio"
                  aria-checked={difficulty === level}
                  className={difficulty === level ? "active" : ""}
                  onClick={() => setDifficulty(level)}
                >
                  <span className="difficulty-label">{DIFFICULTIES[level].label}</span>
                  <span className="difficulty-blurb">{DIFFICULTIES[level].blurb}</span>
                </button>
              ))}
            </div>
            <p className="panel-note">
              <IconCheck size={14} />
              <span>The computer answers every move. The engine is built into the app.</span>
            </p>
          </section>

          <button
            type="button"
            className="btn btn-primary btn-block btn-large"
            onClick={() => startGame("computer")}
          >
            Start game <IconArrowRight size={18} />
          </button>
        </>
      ) : (
        <>
          <section className="panel">
            <h2 className="panel-title">Pass and play</h2>
            <p className="panel-text">
              Two players share this phone. White moves first. Use Flip to change the view.
            </p>
            <ul className="tick-list">
              <li>
                <IconCheck size={15} /> <span>Full chess rules: castling, en passant, promotion</span>
              </li>
              <li>
                <IconCheck size={15} /> <span>Undo and resign at any time</span>
              </li>
              <li>
                <IconCheck size={15} /> <span>Works offline</span>
              </li>
            </ul>
          </section>
          <button
            type="button"
            className="btn btn-primary btn-block btn-large"
            onClick={() => startGame("local")}
          >
            Start game <IconArrowRight size={18} />
          </button>
        </>
      )}
    </div>
  );
}
