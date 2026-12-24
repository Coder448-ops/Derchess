export interface LessonSection {
  heading?: string;
  text: string;
  fen?: string;
  caption?: string;
}

export interface Lesson {
  id: string;
  title: string;
  subtitle: string;
  minutes: number;
  level: string;
  sections: LessonSection[];
}

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export const LESSONS: Lesson[] = [
  {
    id: "the-board",
    title: "Meet the board",
    subtitle: "Files, ranks and coordinates",
    minutes: 2,
    level: "Beginner",
    sections: [
      {
        heading: "64 squares",
        text: "A chess board has 8 rows and 8 columns. The columns are called files and use the letters a to h. The rows are called ranks and use the numbers 1 to 8. White always starts at the bottom.",
        fen: START,
        caption: "Files are letters. Ranks are numbers.",
      },
      {
        heading: "Name every square",
        text: "Each square has a name: its file letter and its rank number. The white king starts on e1. The black king starts on e8. The white queen starts on d1. The black queen starts on d8. Remember: the light square goes to the right for each player.",
      },
      {
        heading: "Light and dark",
        text: "The squares change color. a1 is a dark square and h1 is a light square. In the starting position, both queens stand on their own color: white queen on a light square, black queen on a dark square.",
      },
    ],
  },
  {
    id: "the-pieces",
    title: "How the pieces move",
    subtitle: "King, queen, rook, bishop, knight, pawn",
    minutes: 4,
    level: "Beginner",
    sections: [
      {
        heading: "King and queen",
        text: "The king moves one square in any direction: up, down, left, right or diagonally. The king can never move to a square that an enemy piece attacks. The queen moves any number of squares in a straight line: horizontally, vertically or diagonally. She is the strongest piece.",
        fen: START,
        caption: "The starting position: each piece has its own place.",
      },
      {
        heading: "Rook and bishop",
        text: "The rook moves any number of squares along a file or a rank. The bishop moves any number of squares diagonally. Each player starts with one bishop on a light square and one on a dark square. A bishop stays on its own color for the whole game.",
      },
      {
        heading: "Knight",
        text: "The knight moves in an L shape: two squares in one direction, then one square to the side. The knight is the only piece that jumps over other pieces. A knight on a light square always lands on a dark square, and the other way around.",
      },
      {
        heading: "Pawn",
        text: "A pawn moves forward one square. On its first move, a pawn can move forward two squares. A pawn captures one square diagonally forward. Pawns cannot move backward. When a pawn reaches the last rank, it promotes to a queen, rook, bishop or knight.",
      },
    ],
  },
  {
    id: "special-moves",
    title: "Special moves",
    subtitle: "Castling, en passant and promotion",
    minutes: 3,
    level: "Beginner",
    sections: [
      {
        heading: "Castling",
        text: "Castling moves the king two squares toward a rook, and the rook jumps to the other side of the king. You can castle only when the king and that rook have not moved, no piece stands between them, the king is not in check, and the king does not pass through a square that an enemy piece attacks.",
        fen: "r3k2r/pppq1ppp/2npbn2/4p3/4P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 0 1",
        caption: "Both sides can still castle in this position.",
      },
      {
        heading: "En passant",
        text: "Sometimes a pawn captures a pawn that passes next to it. If a pawn moves forward two squares and lands beside an enemy pawn, that enemy pawn can take it as if it had moved only one square. This must happen right away, on the very next move.",
      },
      {
        heading: "Promotion",
        text: "A pawn that reaches the last rank must change into another piece. Most players choose a queen. You can also choose a rook, a bishop or a knight. In our puzzles, the promote pawn to panel lets you pick the new piece.",
      },
    ],
  },
  {
    id: "check-and-mate",
    title: "Check, checkmate and draws",
    subtitle: "How a game ends",
    minutes: 3,
    level: "Beginner",
    sections: [
      {
        heading: "Check",
        text: "When a piece attacks the enemy king, the king is in check. The player in check must make the king safe on the next move: move the king away, block the attack, or capture the attacking piece. You may never leave your own king in check.",
      },
      {
        heading: "Checkmate",
        text: "Checkmate ends the game. The king is in check and there is no legal move that makes it safe. The player who gives checkmate wins. Look at this famous short game: White's queen on f7 gives checkmate.",
        fen: "r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4",
        caption: "Checkmate: the black king cannot move, block or capture.",
      },
      {
        heading: "Stalemate and draws",
        text: "Stalemate is a draw. The player to move is not in check but has no legal move. Other draws are: both sides have too little material to checkmate, the same position appears three times, or 50 moves pass without a pawn move or a capture.",
      },
    ],
  },
  {
    id: "opening-principles",
    title: "Opening principles",
    subtitle: "A good start to every game",
    minutes: 3,
    level: "Beginner",
    sections: [
      {
        heading: "Fight for the center",
        text: "The center squares d4, d5, e4 and e5 are important. Pieces in the center control more squares. Start with a center pawn move, for example 1.e4 or 1.d4.",
        fen: "r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4",
        caption: "The Italian Game: both sides fight for the center.",
      },
      {
        heading: "Develop your pieces",
        text: "Bring your knights and bishops out early. Put them on active squares. Do not move the same piece many times in the opening. Do not bring your queen out too early, because the enemy can attack her with tempo.",
      },
      {
        heading: "Castle early",
        text: "Castle in the first ten moves when you can. Your king becomes safe, and your rook joins the game. Then connect your rooks and bring them to open files.",
      },
    ],
  },
  {
    id: "endgame-basics",
    title: "Endgame basics",
    subtitle: "King and queen against king",
    minutes: 3,
    level: "Beginner",
    sections: [
      {
        heading: "The king is a fighter",
        text: "In the endgame, the king becomes a strong piece. Move the king toward the enemy king to take away escape squares. A queen alone cannot checkmate. She needs the help of her king.",
        fen: "k7/8/2K5/8/1Q6/8/8/8 w - - 0 1",
        caption: "White plays Qb7#. The white king protects the queen.",
      },
      {
        heading: "Push passed pawns",
        text: "A passed pawn has no enemy pawns in front of it. Passed pawns are very strong. Move them forward and promote them to a queen. In the endgame, every tempo counts.",
      },
      {
        heading: "Practice",
        text: "Try the Endgame and Checkmate puzzles. If you get stuck, use the hint button. Every puzzle works offline, so you can train anywhere.",
      },
    ],
  },
];

export function getLesson(id: string): Lesson | undefined {
  return LESSONS.find((lesson) => lesson.id === id);
}

export function getNextLessonId(id: string): string | null {
  const index = LESSONS.findIndex((lesson) => lesson.id === id);
  if (index < 0 || index >= LESSONS.length - 1) return null;
  return LESSONS[index + 1].id;
}
