/**
 * Lesson curriculum. Each lesson is a sequence of interactive steps:
 *  - explain: markdown-ish text (+ optional FEN to show)
 *  - play: user must play the expected UCI move(s) on an interactive board
 *  - quiz: multiple choice with explanation
 * All FENs and moves are validated by tests.
 */

export type LessonStep =
  | { type: "explain"; title?: string; text: string; fen?: string }
  | {
      type: "play";
      prompt: string;
      fen: string;
      expected: string[]; // UCI moves the user must play in order
      hint?: string;
    }
  | { type: "quiz"; question: string; options: string[]; correct: number; explain: string };

export interface LessonDef {
  slug: string;
  title: string;
  level: "beginner" | "intermediate" | "advanced";
  category: string;
  minutes: number;
  steps: LessonStep[];
}

export const LESSONS: LessonDef[] = [
  // ---------------- BEGINNER ----------------
  {
    slug: "meet-the-board",
    title: "Meet the Board",
    level: "beginner",
    category: "Basics",
    minutes: 8,
    steps: [
      {
        type: "explain",
        title: "Files, ranks, squares",
        text: "The board is 8×8 squares. Files are the vertical columns labeled a–h; ranks are the horizontal rows numbered 1–8. White starts on ranks 1–2, Black on ranks 7–8. Every square has a name like e4 or g8 — commentators and engines use these names for every move.",
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      },
      {
        type: "quiz",
        question: "Which of these squares belongs to the central four (d4, d5, e4, e5)?",
        options: ["a1", "h8", "e4", "a5"],
        correct: 2,
        explain: "The central four squares are d4, d5, e4 and e5 — e4 is the most famous of them.",
      },
      {
        type: "play",
        prompt: "Move White's king pawn two squares forward — the most common opening move.",
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        expected: ["e2e4"],
        hint: "The e-pawn starts on e2.",
      },
    ],
  },
  {
    slug: "how-pieces-move",
    title: "How the Pieces Move",
    level: "beginner",
    category: "Basics",
    minutes: 10,
    steps: [
      {
        type: "explain",
        title: "Movement",
        text: "Rooks move in straight lines, bishops on diagonals, queens combine both. Knights jump in an L-shape (two squares one way, one square sideways) and are the only pieces that can jump over others. Kings move one square in any direction; pawns move forward one square (two from their start) and capture diagonally.",
        fen: "4k3/8/8/8/8/8/8/4K3 w - - 0 1",
      },
      {
        type: "play",
        prompt: "The knight on b1 develops to f3 — the classic first knight move.",
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        expected: ["g1f3"],
        hint: "Knights jump: two squares forward, one to the side.",
      },
      {
        type: "play",
        prompt: "Develop the queen's knight to c3.",
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        expected: ["b1c3"],
        hint: "The b1 knight can jump to c3.",
      },
      {
        type: "quiz",
        question: "Which piece can jump over other pieces?",
        options: ["Rook", "Bishop", "Knight", "Queen"],
        correct: 2,
        explain: "Only the knight leaps over pieces — its L-shaped jump ignores everything in between.",
      },
    ],
  },
  {
    slug: "check-and-checkmate",
    title: "Check and Checkmate",
    level: "beginner",
    category: "Rules",
    minutes: 9,
    steps: [
      {
        type: "explain",
        title: "Check",
        text: "A king is in check when it is attacked. You must escape check immediately: move the king, block the attack, or capture the attacker. Checkmate is when the king is attacked and no legal escape exists — that ends the game.",
        fen: "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1",
      },
      {
        type: "play",
        prompt: "Deliver checkmate with the rook: move it to the back rank.",
        fen: "6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1",
        expected: ["a1a8"],
        hint: "The black king is boxed in by its own pawns.",
      },
      {
        type: "quiz",
        question: "Your king is attacked and you cannot escape. What is it called?",
        options: ["Stalemate", "Checkmate", "Draw", "Check"],
        correct: 1,
        explain: "Checkmate ends the game — the king is attacked with no legal defense.",
      },
    ],
  },
  {
    slug: "castling-rules",
    title: "Castling",
    level: "beginner",
    category: "Rules",
    minutes: 8,
    steps: [
      {
        type: "explain",
        title: "The king's leap to safety",
        text: "Castling connects the king toward the corner with a rook: the king moves two squares toward a rook, and the rook jumps to the other side. It is legal only when neither piece has moved, no pieces stand between them, the king is not in check, and the king does not pass through or land on an attacked square. You play it by moving the king two squares (e1→g1 or e1→c1).",
        fen: "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1",
      },
      {
        type: "play",
        prompt: "Castle kingside for White.",
        fen: "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1",
        expected: ["e1g1"],
        hint: "Move the king from e1 two squares to the right.",
      },
      {
        type: "play",
        prompt: "Now castle queenside for White.",
        fen: "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1",
        expected: ["e1c1"],
        hint: "Move the king from e1 two squares to the left.",
      },
      {
        type: "quiz",
        question: "When is castling NOT allowed?",
        options: [
          "The king has moved before",
          "The rook has moved before",
          "The king would pass through an attacked square",
          "All of the above",
        ],
        correct: 3,
        explain: "Any of those conditions — prior movement of either piece, or passing through/into check — makes castling illegal.",
      },
    ],
  },
  {
    slug: "en-passant-and-promotion",
    title: "En Passant & Promotion",
    level: "beginner",
    category: "Rules",
    minutes: 8,
    steps: [
      {
        type: "explain",
        title: "Two special rules",
        text: "En passant: when an opponent's pawn advances two squares and lands beside your pawn, you may capture it as if it had moved one square — the capture must be made immediately. Promotion: a pawn reaching the last rank becomes a queen, rook, bishop, or knight (underpromotion matters in some endgames!).",
        fen: "4k3/8/8/3pP3/8/8/8/4K3 w - - 0 1",
      },
      {
        type: "play",
        prompt: "Capture the black pawn en passant.",
        fen: "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1",
        expected: ["e5d6"],
        hint: "The capture square is d6 — behind where the black pawn landed.",
      },
      {
        type: "play",
        prompt: "Push the white pawn to the last rank and promote it to a queen.",
        fen: "8/4P3/k7/8/8/8/6K1/8 w - - 0 1",
        expected: ["e7e8q"],
        hint: "The pawn on e7 must promote — choose the queen on e8.",
      },
    ],
  },
  {
    slug: "basic-opening-principles",
    title: "Basic Opening Principles",
    level: "beginner",
    category: "Openings",
    minutes: 10,
    steps: [
      {
        type: "explain",
        title: "The first ten moves",
        text: "Control the center with pawns (e4/d4), develop knights and bishops before the queen, castle early to safety, and connect your rooks. Avoid moving the same piece repeatedly without a reason, and don't grab marginal pawns while your king sits in the center.",
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      },
      {
        type: "play",
        prompt: "Start by grabbing the center.",
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        expected: ["e2e4"],
      },
      {
        type: "play",
        prompt: "Develop the knight to its best square.",
        fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1",
        expected: ["g1f3"],
        hint: "f3 attacks the e5 pawn and prepares castling.",
      },
      {
        type: "quiz",
        question: "What is usually a mistake on move 3?",
        options: [
          "Developing a knight",
          "Castling",
          "Bringing the queen out early to grab a pawn",
          "Pushing a central pawn",
        ],
        correct: 2,
        explain: "Early queen raids get chased by developing pieces, losing tempo while your opponent develops.",
      },
    ],
  },

  // ---------------- INTERMEDIATE ----------------
  {
    slug: "tactical-patterns",
    title: "Tactical Patterns",
    level: "intermediate",
    category: "Tactics",
    minutes: 12,
    steps: [
      {
        type: "explain",
        title: "The core motifs",
        text: "Forks hit two pieces at once; pins freeze a piece against a more valuable one; skewers drive through a valuable piece to a lesser one behind it; discovered attacks unleash a piece by moving another. Every combination chains forcing moves: checks, captures, threats.",
        fen: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 1",
      },
      {
        type: "play",
        prompt: "Knight fork! Jump with check, then grab the queen.",
        fen: "4q1k1/5p1p/8/8/4N3/8/8/7K w - - 0 1",
        expected: ["e4f6"],
        hint: "From f6 the knight checks the king on g8 and hits the queen on e8 at the same time.",
      },
      {
        type: "quiz",
        question: "A rook attacks a knight; behind the knight stands the queen on the same line. What is this called?",
        options: ["Fork", "Skewer", "Pin", "Battery"],
        correct: 2,
        explain: "The knight cannot move without exposing the queen — it is pinned (here relative pin).",
      },
    ],
  },
  {
    slug: "opening-principles-intermediate",
    title: "Opening Principles, Deeper",
    level: "intermediate",
    category: "Openings",
    minutes: 12,
    steps: [
      {
        type: "explain",
        title: "Tempo, structure, plans",
        text: "Every move is a tempo. Chase an early queen to gain tempi while developing. Pawn structure decides your plans: doubled pawns are weak on open files but control squares; isolated central pawns give activity but become endgame targets. Learn one solid opening deeply rather than five superficially.",
        fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1",
      },
      {
        type: "play",
        prompt: "Develop with tempo: attack Black's e5 pawn.",
        fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1",
        expected: ["g1f3"],
      },
      {
        type: "quiz",
        question: "Why is 2.Qh5?! generally inferior for White?",
        options: [
          "The queen is trapped",
          "It violates development principles — the queen can be attacked, losing tempo",
          "It is an illegal move",
          "It allows an immediate checkmate",
        ],
        correct: 1,
        explain: "Black can play ...Nf6 or ...g6, hitting the queen and developing with tempo.",
      },
    ],
  },
  {
    slug: "pawn-structures",
    title: "Pawn Structures",
    level: "intermediate",
    category: "Strategy",
    minutes: 12,
    steps: [
      {
        type: "quiz",
        question: "Which pawn structure creates a long-term target on d5?",
        options: [
          "The IQP pawn on d4",
          "Connected pawns on e4/f4",
          "A pair of pawns on a2/b2",
          "Pawns only on the seventh rank",
        ],
        correct: 0,
        explain:
          "An isolated queen's pawn on d4 has no neighbor to defend it, so the d5 square in front of it becomes a permanent outpost for the opponent.",
      },
      {
        type: "explain",
        title: "The skeleton of the position",
        text: "Pawns can never move backward, so every pawn move weakens squares behind it. Isolated pawns (no friendly pawns on adjacent files) are classic targets. Hanging pawns on c4/d4 offer dynamic play but must advance or be defended. Rooks belong on open files; a rook on the seventh rank is worth its weight in gold.",
        fen: "r1bq1rk1/pp2bppp/2n1pn2/3p4/3P4/2N1PN2/PPQ1BPPP/R1B1K2R w KQ - 0 1",
      },
      {
        type: "quiz",
        question: "Which pawn is structurally weakest?",
        options: ["A pawn on e4 with pawns on d3 and f3", "An isolated pawn on d5 with no black pawns on c- or e-files", "A pawn chain e4-d5-c6", "A passed pawn on the 6th rank"],
        correct: 1,
        explain: "An isolated pawn cannot be defended by neighboring pawns and becomes a permanent target.",
      },
    ],
  },
  {
    slug: "king-safety",
    title: "King Safety",
    level: "intermediate",
    category: "Strategy",
    minutes: 10,
    steps: [
      {
        type: "explain",
        title: "The absolute priority",
        text: "A king in the center is a tactical target. Castle early, keep pawns in front of the king (avoid unnecessary h3/h6 hooks when the opponent can rip them open), and trade attackers when you are under pressure. Attacks on the wing are often answered by a strike in the center.",
        fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1",
      },
      {
        type: "play",
        prompt: "Get the king to safety.",
        fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1",
        expected: ["e1g1"],
      },
      {
        type: "quiz",
        question: "You are attacking on the kingside. Where should you strike if Black blocks the wing?",
        options: ["Nowhere — keep pushing pawns", "In the center with a pawn break", "With the queen alone", "By moving the king up"],
        correct: 1,
        explain: "A central counter-strike is the classic answer to a flank attack.",
      },
    ],
  },
  {
    slug: "basic-endgames",
    title: "Basic Endgames",
    level: "intermediate",
    category: "Endgames",
    minutes: 12,
    steps: [
      {
        type: "explain",
        title: "King and pawn fundamentals",
        text: "In the endgame the king becomes a fighting piece. Opposition decides many king+pawn endings: whoever must give way loses ground. Always calculate promotion squares — a passed pawn must be pushed and supported, while the defending king rushes to the promotion square.",
        fen: "8/8/4k3/8/4K3/4P3/8/8 w - - 0 1",
      },
      {
        type: "play",
        prompt: "Simplify to mate: bring the queen to b7 with checkmate.",
        fen: "k7/2Q5/1K6/8/8/8/8/8 w - - 0 1",
        expected: ["c7b7"],
        hint: "Qb7 attacks a8 and covers the escape squares, protected by your king.",
      },
      {
        type: "quiz",
        question: "Rook endgames are typically…",
        options: ["Always drawn", "Won by the more active rook and advancing pawns", "Decided by who has the queen", "Irrelevant"],
        correct: 1,
        explain: "Activity dominates rook endings — an active rook behind passed pawns outweighs a pawn's material edge.",
      },
    ],
  },
  {
    slug: "calculating-variations",
    title: "Calculating Variations",
    level: "intermediate",
    category: "Calculation",
    minutes: 14,
    steps: [
      {
        type: "explain",
        title: "Candidate moves",
        text: "Don't calculate everything — list 2–4 candidate moves (checks, captures, threats first), then verify each line. Use the 'checks and captures' discipline: forcing moves narrow the tree. Stop when the position stabilizes and compare the resulting evaluations.",
        fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P4/PPP2PPP/RNBQK1NR w KQkq - 0 1",
      },
      {
        type: "quiz",
        question: "Which move should you calculate FIRST?",
        options: ["A quiet rook shuffle", "A check", "A pawn edge move", "A queen retreat"],
        correct: 1,
        explain: "Checks are the most forcing moves — they dictate the opponent's reply and shrink the tree.",
      },
      {
        type: "play",
        prompt: "Count the attackers: win the loose bishop with the pawn.",
        fen: "rnbqkbnr/pppp1ppp/8/4p3/4P1b1/5P2/PPPP2PP/RNBQKBNR w KQkq - 0 1",
        expected: ["f3g4"],
        hint: "The f3 pawn attacks the undefended bishop on g4.",
      },
    ],
  },

  // ---------------- ADVANCED ----------------
  {
    slug: "strategic-planning",
    title: "Strategic Planning",
    level: "advanced",
    category: "Strategy",
    minutes: 15,
    steps: [
      {
        type: "explain",
        title: "When you have the better structure",
        text: "If your pawn structure is healthier, trade pieces but keep the pawn structure intact — every exchange increases the weight of your structural advantage in the endgame. Conversely, when you are cramped, seek piece activity and pawn breaks before simplification.",
      },
      {
        type: "explain",
        title: "Prophylaxis and plans",
        text: "Strong players ask 'what does my opponent want?' before executing their own plan (prophylaxis, Nimzowitsch). Identify the worst piece and improve it. Plan around pawn breaks: the moment a structure transforms, evaluate every piece's new scope. Trade pieces when ahead in material, keep tension when the opponent is cramped.",
        fen: "r1bq1rk1/pp2bppp/2n1pn2/3p4/3P4/2N1PN2/PPQ1BPPP/R1B1K2R w KQ - 0 1",
      },
      {
        type: "quiz",
        question: "Your opponent's bishop on a8 stares at nothing. What is the strategic principle?",
        options: [
          "Ignore it",
          "Trade your own worst piece and restrict that bishop further",
          "Sacrifice a pawn immediately",
          "Move your king to the queenside",
        ],
        correct: 1,
        explain: "Improving your worst piece while limiting the opponent's worst piece is core positional play.",
      },
    ],
  },
  {
    slug: "advanced-endgames",
    title: "Advanced Endgames",
    level: "advanced",
    category: "Endgames",
    minutes: 15,
    steps: [
      {
        type: "explain",
        title: "The opposition in one sentence",
        text: "The opposition is a king-versus-king duel: whoever does NOT have to move holds the advantage. In pawn endgames, gaining the opposition lets your king shoulder the enemy king aside and escort a pawn to promotion — count the tempi before you push any pawn.",
      },
      {
        type: "explain",
        title: "Lucena, Philidor, and conversion",
        text: "The Lucena position ('bridging') wins king+rook+pawn vs king+rook; the Philidor position draws by keeping the rook behind the pawn until the king approaches, then checking from behind. In minor-piece endings, the bishop pair and an outside passed pawn are decisive assets. Convert advantages by simplifying into won endings — but calculate the opposite when defending.",
        fen: "1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1",
      },
      {
        type: "quiz",
        question: "In the Philidor defense, the defending rook should stay…",
        options: ["On the 7th rank in front of the pawn", "Behind the passed pawn, checking from a distance when the king approaches", "Trading itself for the pawn", "On the promotion square"],
        correct: 1,
        explain: "Philidor: rook behind the pawn, checks from the rear once the king steps up — a classic drawing technique.",
      },
    ],
  },
  {
    slug: "positional-sacrifices",
    title: "Positional Sacrifices",
    level: "advanced",
    category: "Calculation",
    minutes: 14,
    steps: [
      {
        type: "quiz",
        question: "What must you check BEFORE sacrificing the exchange?",
        options: [
          "That the sacrifice looks brilliant",
          "That you have concrete compensation: activity, attack, or a persistent bind",
          "That your opponent is lower rated",
          "That the game is already won",
        ],
        correct: 1,
        explain:
          "Material must be justified by something concrete — a lasting initiative, a bind, or a direct attack. 'Maybe compensation' is how sacrifices become simply lost positions.",
      },
      {
        type: "explain",
        title: "Investing material",
        text: "A positional sacrifice gives material for long-term compensation: initiative, structure damage, or a bind. Unlike combination sacrifices, there is no forced refutation to find — judge the static compensation: piece activity, king safety, pawn weaknesses. Exchange sacrifices (R for N/B) are the most common: ruin the structure or remove a key defender.",
        fen: "r2q1rk1/pp2bppp/2n1pn2/3p4/3P4/2N1PN2/PPQ1BPPP/R1B2RK1 w - - 0 1",
      },
      {
        type: "quiz",
        question: "When is an exchange sacrifice most compelling?",
        options: [
          "When you get two pawns and nothing else",
          "When it removes a dominant enemy piece or shatters the pawn shield",
          "When the clock is low",
          "Never — it is always unsound",
        ],
        correct: 1,
        explain: "Compensation must be concrete: eliminating a monster knight or creating permanent weaknesses justifies the exchange.",
      },
    ],
  },
  {
    slug: "tournament-preparation",
    title: "Tournament Preparation",
    level: "advanced",
    category: "Tournaments",
    minutes: 12,
    steps: [
      {
        type: "explain",
        title: "The night before",
        text: "Sleep beats last-minute theory. Review your main lines only to confirm move orders, pack your notation sheet, and decide your first-move repertoire. Between rounds, eat, hydrate, and walk away from the hall — replaying a blunder in your head drains energy you need for the next game.",
      },
      {
        type: "explain",
        title: "Playing over the board",
        text: "Prepare a small, trusted opening repertoire: one main line vs1.e4 and one vs1.d4, with a fallback. In play: manage your clock (reserve time for critical moments), write each move immediately, and use the restroom before your opponent's time starts. After the game, note one lesson while it is fresh — then rest between rounds.",
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      },
      {
        type: "quiz",
        question: "Best practice between tournament rounds?",
        options: [
          "Analyze every game exhaustively for hours",
          "Quick review, note a lesson, then rest and hydrate",
          "Change your entire opening repertoire",
          "Play many fast online games",
        ],
        correct: 1,
        explain: "Short review + rest preserves energy and focus for the next round.",
      },
    ],
  },
];
