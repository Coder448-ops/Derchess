export type PuzzleKind = "mate" | "tactic";
export type PuzzleLevel = "easy" | "medium" | "hard";

export interface Puzzle {
  id: string;
  title: string;
  goal: string;
  theme: string;
  level: PuzzleLevel;
  fen: string;
  orientation: "w" | "b";
  /** SAN moves from the starting position. The player plays moves 0, 2, 4... */
  line: string[];
  hint: string;
  kind: PuzzleKind;
}

export const PUZZLES: Puzzle[] = [
  {
    id: "back-rank-mate",
    title: "Back-rank mate",
    goal: "Mate in 1",
    theme: "Checkmate",
    level: "easy",
    fen: "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1",
    orientation: "w",
    line: ["Ra8#"],
    hint: "The black king is trapped behind its own pawns. Bring the rook to the back rank.",
    kind: "mate",
  },
  {
    id: "queen-and-king",
    title: "Queen finishes the job",
    goal: "Mate in 1",
    theme: "Endgame",
    level: "easy",
    fen: "k7/8/2K5/8/1Q6/8/8/8 w - - 0 1",
    orientation: "w",
    line: ["Qb7#"],
    hint: "Put the queen next to the black king. Your own king keeps her safe.",
    kind: "mate",
  },
  {
    id: "rook-finishes",
    title: "Rook finishes the job",
    goal: "Mate in 1",
    theme: "Endgame",
    level: "easy",
    fen: "k7/8/1K6/8/8/8/8/7R w - - 0 1",
    orientation: "w",
    line: ["Rh8#"],
    hint: "Bring the rook to the back rank. Your king guards the escape square.",
    kind: "mate",
  },
  {
    id: "scholars-mate",
    title: "Scholar's mate",
    goal: "Mate in 1",
    theme: "Attack the weak spot",
    level: "easy",
    fen: "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
    orientation: "w",
    line: ["Qxf7#"],
    hint: "The square f7 is close to the black king. Is it defended?",
    kind: "mate",
  },
  {
    id: "smothered-mate",
    title: "Smothered mate",
    goal: "Mate in 1",
    theme: "Knight tactics",
    level: "medium",
    fen: "6rk/6pp/8/6N1/8/8/8/7K w - - 0 1",
    orientation: "w",
    line: ["Nf7#"],
    hint: "The black king has no free squares. The knight can jump in and give check.",
    kind: "mate",
  },
  {
    id: "ladder-mate",
    title: "Ladder mate",
    goal: "Mate in 2",
    theme: "Two rooks",
    level: "medium",
    fen: "7k/R7/8/8/8/8/8/R6K w - - 0 1",
    orientation: "w",
    line: ["Rb7", "Kg8", "Ra8#"],
    hint: "Do not check right away. Cut the king off on the seventh rank first.",
    kind: "mate",
  },
  {
    id: "hanging-queen",
    title: "Win the queen",
    goal: "Win the queen",
    theme: "Loose pieces",
    level: "easy",
    fen: "rnb1kbnr/pppp1ppp/8/6q1/8/5N2/PPPPPPPP/RNBQKB1R w KQkq - 0 1",
    orientation: "w",
    line: ["Nxg5"],
    hint: "The black queen moved out too early. Look for an undefended piece.",
    kind: "tactic",
  },
  {
    id: "royal-fork",
    title: "Knight fork",
    goal: "Win the rook",
    theme: "Fork",
    level: "medium",
    fen: "r3k2r/pp3ppp/8/1N6/8/8/PPP2PPP/R3K2R w KQkq - 0 1",
    orientation: "w",
    line: ["Nc7+", "Kd8", "Nxa8"],
    hint: "Find a knight move that attacks the king and a rook at the same time.",
    kind: "tactic",
  },
  {
    id: "promote-to-win",
    title: "One step to a queen",
    goal: "Promote the pawn",
    theme: "Promotion",
    level: "easy",
    fen: "k7/6P1/8/8/8/8/8/K7 w - - 0 1",
    orientation: "w",
    line: ["g8=Q+"],
    hint: "A pawn on the seventh rank is one step from a new queen.",
    kind: "tactic",
  },
];

export function getPuzzle(id: string): Puzzle | undefined {
  return PUZZLES.find((puzzle) => puzzle.id === id);
}

export function getNextPuzzleId(id: string): string {
  const index = PUZZLES.findIndex((puzzle) => puzzle.id === id);
  return PUZZLES[(index + 1) % PUZZLES.length].id;
}
