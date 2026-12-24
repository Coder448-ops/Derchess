export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage may be full or blocked; progress is optional
  }
}

const PUZZLE_KEY = "derchess:puzzle-progress";
const LESSON_KEY = "derchess:lesson-progress";

export function getSolvedPuzzles(): Record<string, boolean> {
  return loadJson<Record<string, boolean>>(PUZZLE_KEY, {});
}

export function markPuzzleSolved(id: string): void {
  const solved = getSolvedPuzzles();
  solved[id] = true;
  saveJson(PUZZLE_KEY, solved);
}

export function getReadLessons(): Record<string, boolean> {
  return loadJson<Record<string, boolean>>(LESSON_KEY, {});
}

export function markLessonRead(id: string): void {
  const read = getReadLessons();
  read[id] = true;
  saveJson(LESSON_KEY, read);
}
