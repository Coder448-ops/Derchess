import { useEffect, useState, type ReactNode } from "react";
import HomeScreen from "./screens/HomeScreen";
import PlayScreen from "./screens/PlayScreen";
import PuzzlesScreen from "./screens/PuzzlesScreen";
import LearnScreen from "./screens/LearnScreen";
import AnalysisScreen from "./screens/AnalysisScreen";
import { IconBook, IconHome, IconPlay, IconPuzzle } from "./components/Icons";
import { parseRoute, type Route } from "./lib/router";

type NavTab = "home" | "play" | "puzzles" | "learn";

const NAV_ITEMS: { id: NavTab; label: string; href: string; icon: ReactNode }[] = [
  { id: "home", label: "Home", href: "/", icon: <IconHome size={22} /> },
  { id: "play", label: "Play", href: "/play", icon: <IconPlay size={22} /> },
  { id: "puzzles", label: "Puzzles", href: "/puzzles", icon: <IconPuzzle size={22} /> },
  { id: "learn", label: "Learn", href: "/learn", icon: <IconBook size={22} /> },
];

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  const [immersive, setImmersive] = useState(false);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseRoute(window.location.hash));
      setImmersive(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const isDetail = route.name === "puzzle" || route.name === "lesson" || route.name === "analysis";
  const hideNav = immersive || isDetail;

  const activeTab: NavTab =
    route.name === "play"
      ? "play"
      : route.name === "puzzles" || route.name === "puzzle"
        ? "puzzles"
        : route.name === "learn" || route.name === "lesson"
          ? "learn"
          : "home";

  let screen: ReactNode = null;
  switch (route.name) {
    case "home":
      screen = <HomeScreen />;
      break;
    case "play":
      screen = (
        <PlayScreen
          inGame={route.inGame}
          initialMode={route.initialMode}
          onImmersive={setImmersive}
        />
      );
      break;
    case "puzzles":
      screen = <PuzzlesScreen />;
      break;
    case "puzzle":
      screen = <PuzzlesScreen key={route.id} id={route.id} />;
      break;
    case "learn":
      screen = <LearnScreen />;
      break;
    case "lesson":
      screen = <LearnScreen key={route.id} id={route.id} />;
      break;
    case "analysis":
      screen = <AnalysisScreen />;
      break;
  }

  return (
    <div className={`app ${hideNav ? "" : "has-nav"}`}>
      {screen}
      {!hideNav && (
        <nav className="bottom-nav" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.id}
              href={`#${item.href}`}
              className={`nav-item ${activeTab === item.id ? "active" : ""}`}
              aria-current={activeTab === item.id ? "page" : undefined}
            >
              {item.icon}
              <span>{item.label}</span>
            </a>
          ))}
        </nav>
      )}
    </div>
  );
}
