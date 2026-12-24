export type Route =
  | { name: "home" }
  | { name: "play"; inGame: boolean; initialMode?: "computer" | "local" }
  | { name: "puzzles" }
  | { name: "puzzle"; id: string }
  | { name: "learn" }
  | { name: "lesson"; id: string }
  | { name: "analysis" };

export function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#/, "") || "/";
  const path = raw.split("?")[0];
  const parts = path
    .split("/")
    .filter(Boolean)
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    });

  if (parts.length === 0) return { name: "home" };
  if (parts[0] === "play") {
    if (parts[1] === "game") return { name: "play", inGame: true };
    if (parts[1] === "local") return { name: "play", inGame: false, initialMode: "local" };
    return { name: "play", inGame: false };
  }
  if (parts[0] === "puzzles") return { name: "puzzles" };
  if (parts[0] === "puzzle" && parts[1]) return { name: "puzzle", id: parts[1] };
  if (parts[0] === "learn") {
    return parts[1] ? { name: "lesson", id: parts[1] } : { name: "learn" };
  }
  if (parts[0] === "analysis") return { name: "analysis" };
  return { name: "home" };
}

export function navigate(to: string): void {
  const target = `#${to}`;
  if (window.location.hash === target) return;
  window.location.hash = target;
}
