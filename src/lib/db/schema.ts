/**
 * Derchess database schema (SQLite dialect, executed on node:sqlite).
 * A Postgres/Supabase-compatible migration with row-level security
 * policies lives in supabase/migrations/0001_init.sql.
 */

export const SCHEMA_SQL = /* sql */ `
PRAGMA foreign_keys = ON;

-- ===================== accounts =====================
CREATE TABLE IF NOT EXISTS users (
  id             TEXT PRIMARY KEY,
  email          TEXT NOT NULL UNIQUE,
  password_hash  TEXT NOT NULL,
  email_verified INTEGER NOT NULL DEFAULT 0,
  verify_token   TEXT,
  reset_token    TEXT,
  reset_expires  INTEGER,
  created_at     INTEGER NOT NULL,
  last_login_at  INTEGER,
  is_admin       INTEGER NOT NULL DEFAULT 0,
  status         TEXT NOT NULL DEFAULT 'active',
  -- bumped on logout / password reset to revoke all existing session tokens
  session_version INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS profiles (
  user_id         TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  username        TEXT NOT NULL UNIQUE,
  display_name    TEXT NOT NULL,
  avatar_seed     TEXT NOT NULL DEFAULT 'derchess',
  country         TEXT,
  bio             TEXT,
  joined_at       INTEGER NOT NULL,
  is_online       INTEGER NOT NULL DEFAULT 0,
  last_seen_at    INTEGER,
  show_online     INTEGER NOT NULL DEFAULT 1,
  show_country    INTEGER NOT NULL DEFAULT 1,
  allow_challenges TEXT NOT NULL DEFAULT 'everyone',
  title           TEXT
);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id           TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  board_theme       TEXT NOT NULL DEFAULT 'emerald',
  piece_set         TEXT NOT NULL DEFAULT 'classic',
  sound_enabled     INTEGER NOT NULL DEFAULT 1,
  animation_enabled INTEGER NOT NULL DEFAULT 1,
  coordinates       INTEGER NOT NULL DEFAULT 1,
  confirm_moves     INTEGER NOT NULL DEFAULT 0,
  move_style        TEXT NOT NULL DEFAULT 'drag',
  language          TEXT NOT NULL DEFAULT 'en',
  theme             TEXT NOT NULL DEFAULT 'dark'
);

-- ===================== ratings =====================
CREATE TABLE IF NOT EXISTS ratings (
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category     TEXT NOT NULL,
  rating       REAL NOT NULL DEFAULT 1200,
  rd           REAL NOT NULL DEFAULT 350,
  volatility   REAL NOT NULL DEFAULT 0.06,
  games_played INTEGER NOT NULL DEFAULT 0,
  wins         INTEGER NOT NULL DEFAULT 0,
  draws        INTEGER NOT NULL DEFAULT 0,
  losses       INTEGER NOT NULL DEFAULT 0,
  peak_rating  INTEGER NOT NULL DEFAULT 1200,
  updated_at   INTEGER NOT NULL,
  PRIMARY KEY (user_id, category)
);

CREATE TABLE IF NOT EXISTS rating_history (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category   TEXT NOT NULL,
  old_rating REAL NOT NULL,
  new_rating REAL NOT NULL,
  delta      REAL NOT NULL,
  game_id    TEXT,
  reason     TEXT NOT NULL DEFAULT 'game',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rating_history_user ON rating_history(user_id, category, created_at);

-- ===================== games =====================
CREATE TABLE IF NOT EXISTS games (
  id                 TEXT PRIMARY KEY,
  type               TEXT NOT NULL,
  time_control       TEXT NOT NULL,
  tc_base_ms         INTEGER NOT NULL,
  tc_inc_ms          INTEGER NOT NULL,
  rated              INTEGER NOT NULL DEFAULT 1,
  status             TEXT NOT NULL DEFAULT 'playing',
  white_id           TEXT REFERENCES users(id) ON DELETE SET NULL,
  black_id           TEXT REFERENCES users(id) ON DELETE SET NULL,
  white_rating_start INTEGER,
  black_rating_start INTEGER,
  white_rating_change REAL,
  black_rating_change REAL,
  result             TEXT,
  winner             TEXT,
  end_reason         TEXT,
  pgn                TEXT NOT NULL DEFAULT '',
  fen                TEXT NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  initial_fen        TEXT NOT NULL DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  move_count         INTEGER NOT NULL DEFAULT 0,
  opening            TEXT,
  opening_eco        TEXT,
  tournament_id      TEXT,
  arena_score        INTEGER NOT NULL DEFAULT 0,
  white_clock_ms     INTEGER,
  black_clock_ms     INTEGER,
  turn               TEXT NOT NULL DEFAULT 'w',
  created_at         INTEGER NOT NULL,
  started_at         INTEGER,
  ended_at           INTEGER,
  last_move_at       INTEGER,
  rated_at           INTEGER,
  chat_enabled       INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_games_white ON games(white_id, created_at);
CREATE INDEX IF NOT EXISTS idx_games_black ON games(black_id, created_at);
CREATE INDEX IF NOT EXISTS idx_games_status ON games(status, type);
CREATE INDEX IF NOT EXISTS idx_games_tournament ON games(tournament_id);

CREATE TABLE IF NOT EXISTS game_moves (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id    TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  ply        INTEGER NOT NULL,
  san        TEXT NOT NULL,
  from_sq    TEXT NOT NULL,
  to_sq      TEXT NOT NULL,
  promotion  TEXT,
  fen_after  TEXT NOT NULL,
  clock_ms   INTEGER,
  created_at INTEGER NOT NULL,
  UNIQUE (game_id, ply)
);

CREATE TABLE IF NOT EXISTS game_participants (
  game_id  TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  color    TEXT NOT NULL,
  PRIMARY KEY (game_id, user_id)
);

CREATE TABLE IF NOT EXISTS game_analysis (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id      TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  analysis     TEXT NOT NULL,
  created_at   INTEGER NOT NULL,
  UNIQUE (game_id, user_id)
);

-- ===================== puzzles =====================
CREATE TABLE IF NOT EXISTS puzzles (
  id           TEXT PRIMARY KEY,
  fen          TEXT NOT NULL,
  solution     TEXT NOT NULL,          -- JSON array of UCI moves
  solution_san TEXT NOT NULL,          -- JSON array of SAN
  theme        TEXT NOT NULL,
  themes       TEXT NOT NULL DEFAULT '[]',
  difficulty   TEXT NOT NULL,          -- beginner|intermediate|advanced
  rating       REAL NOT NULL DEFAULT 1200,
  rating_rd    REAL NOT NULL DEFAULT 350,
  plays        INTEGER NOT NULL DEFAULT 0,
  solves       INTEGER NOT NULL DEFAULT 0,
  source       TEXT NOT NULL DEFAULT 'generated',
  explanation  TEXT,
  created_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_puzzles_theme ON puzzles(theme);
CREATE INDEX IF NOT EXISTS idx_puzzles_difficulty ON puzzles(difficulty);

CREATE TABLE IF NOT EXISTS puzzle_attempts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  puzzle_id   TEXT NOT NULL REFERENCES puzzles(id) ON DELETE CASCADE,
  solved      INTEGER NOT NULL,
  hints_used  INTEGER NOT NULL DEFAULT 0,
  attempts    INTEGER NOT NULL DEFAULT 1,
  rating_before REAL,
  rating_after  REAL,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_puzzle_attempts_user ON puzzle_attempts(user_id, created_at);

CREATE TABLE IF NOT EXISTS puzzle_streaks (
  user_id     TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  current_streak INTEGER NOT NULL DEFAULT 0,
  best_streak    INTEGER NOT NULL DEFAULT 0,
  last_solved_at INTEGER
);

-- ===================== lessons =====================
CREATE TABLE IF NOT EXISTS lessons (
  id          TEXT PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  title       TEXT NOT NULL,
  level       TEXT NOT NULL,           -- beginner|intermediate|advanced
  category    TEXT NOT NULL,
  order_index INTEGER NOT NULL,
  minutes     INTEGER NOT NULL DEFAULT 10,
  content     TEXT NOT NULL            -- JSON lesson steps
);

CREATE TABLE IF NOT EXISTS lesson_progress (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id   TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  step_index  INTEGER NOT NULL DEFAULT 0,
  completed   INTEGER NOT NULL DEFAULT 0,
  exercises_ok INTEGER NOT NULL DEFAULT 0,
  exercises_total INTEGER NOT NULL DEFAULT 0,
  updated_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, lesson_id)
);

-- ===================== social =====================
CREATE TABLE IF NOT EXISTS friendships (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, friend_id),
  CHECK (user_id <> friend_id)
);

CREATE TABLE IF NOT EXISTS friend_requests (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  from_user   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status      TEXT NOT NULL DEFAULT 'pending',
  created_at  INTEGER NOT NULL,
  responded_at INTEGER,
  UNIQUE (from_user, to_user)
);

CREATE TABLE IF NOT EXISTS messages (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  from_user   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body        TEXT NOT NULL,
  game_id     TEXT,
  read_at     INTEGER,
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_pair ON messages(from_user, to_user, created_at);
CREATE INDEX IF NOT EXISTS idx_messages_to ON messages(to_user, read_at);

CREATE TABLE IF NOT EXISTS notifications (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT,
  link       TEXT,
  read_at    INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read_at, created_at);

CREATE TABLE IF NOT EXISTS clubs (
  id          TEXT PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  avatar_seed TEXT NOT NULL,
  owner_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  INTEGER NOT NULL,
  member_count INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS club_members (
  club_id  TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role     TEXT NOT NULL DEFAULT 'member', -- owner|officer|member
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (club_id, user_id)
);

CREATE TABLE IF NOT EXISTS blocked_users (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, blocked_id)
);

CREATE TABLE IF NOT EXISTS reports (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id  TEXT,
  subject_type TEXT NOT NULL DEFAULT 'user',
  reason      TEXT NOT NULL,
  details     TEXT,
  status      TEXT NOT NULL DEFAULT 'open',
  created_at  INTEGER NOT NULL,
  resolved_at INTEGER
);

-- ===================== tournaments =====================
CREATE TABLE IF NOT EXISTS tournaments (
  id           TEXT PRIMARY KEY,
  slug         TEXT NOT NULL UNIQUE,
  name         TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  format       TEXT NOT NULL,           -- arena|swiss|roundrobin|knockout
  status       TEXT NOT NULL DEFAULT 'scheduled', -- scheduled|running|finished
  time_control TEXT NOT NULL DEFAULT '5+0',
  tc_base_ms   INTEGER NOT NULL DEFAULT 300000,
  tc_inc_ms    INTEGER NOT NULL DEFAULT 0,
  rated        INTEGER NOT NULL DEFAULT 1,
  max_players  INTEGER NOT NULL DEFAULT 64,
  rounds       INTEGER NOT NULL DEFAULT 7,
  starts_at    INTEGER NOT NULL,
  ends_at      INTEGER NOT NULL,
  created_by   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   INTEGER NOT NULL,
  started_at   INTEGER,
  finished_at  INTEGER,
  current_round INTEGER NOT NULL DEFAULT 0,
  tie_break    TEXT NOT NULL DEFAULT 'buchholz'
);

CREATE TABLE IF NOT EXISTS tournament_players (
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at     INTEGER NOT NULL,
  withdrawn     INTEGER NOT NULL DEFAULT 0,
  points        REAL NOT NULL DEFAULT 0,
  buchholz      REAL NOT NULL DEFAULT 0,
  wins          INTEGER NOT NULL DEFAULT 0,
  draws         INTEGER NOT NULL DEFAULT 0,
  losses        INTEGER NOT NULL DEFAULT 0,
  score         INTEGER NOT NULL DEFAULT 0,
  seed          INTEGER,
  eliminated    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tournament_id, user_id)
);

CREATE TABLE IF NOT EXISTS tournament_rounds (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  round         INTEGER NOT NULL,
  pairing       TEXT NOT NULL,          -- JSON [{white,black,gameId|null}]
  created_at    INTEGER NOT NULL,
  UNIQUE (tournament_id, round)
);

CREATE TABLE IF NOT EXISTS tournament_chat (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body          TEXT NOT NULL,
  created_at    INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tchat ON tournament_chat(tournament_id, created_at);

-- ===================== achievements =====================
CREATE TABLE IF NOT EXISTS achievements (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL,
  icon        TEXT NOT NULL DEFAULT 'trophy',
  tier        TEXT NOT NULL DEFAULT 'bronze',
  requirement TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_achievements (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at INTEGER NOT NULL,
  progress   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, achievement_id)
);

-- ===================== misc =====================
CREATE TABLE IF NOT EXISTS matchmaking_queue (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  time_control TEXT NOT NULL,
  rated       INTEGER NOT NULL DEFAULT 1,
  rating      REAL NOT NULL,
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    TEXT,
  action     TEXT NOT NULL,
  detail     TEXT,
  ip         TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key        TEXT PRIMARY KEY,
  count      INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL
);
`;

export const ACHIEVEMENTS: Array<{
  id: string;
  name: string;
  description: string;
  icon: string;
  tier: string;
  requirement: string;
}> = [
  { id: "first_game", name: "First Steps", description: "Complete your first game.", icon: "flag", tier: "bronze", requirement: "games:1" },
  { id: "first_victory", name: "First Victory", description: "Win your first game.", icon: "trophy", tier: "bronze", requirement: "wins:1" },
  { id: "first_checkmate", name: "Checkmate!", description: "Win by checkmate.", icon: "crown", tier: "bronze", requirement: "checkmate_wins:1" },
  { id: "games_10", name: "Regular", description: "Play 10 games.", icon: "grid", tier: "silver", requirement: "games:10" },
  { id: "games_50", name: "Veteran", description: "Play 50 games.", icon: "grid", tier: "gold", requirement: "games:50" },
  { id: "wins_10", name: "Collector of Wins", description: "Win 10 games.", icon: "medal", tier: "silver", requirement: "wins:10" },
  { id: "streak_3", name: "On Fire", description: "Win 3 games in a row.", icon: "flame", tier: "silver", requirement: "win_streak:3" },
  { id: "streak_5", name: "Unstoppable", description: "Win 5 games in a row.", icon: "flame", tier: "gold", requirement: "win_streak:5" },
  { id: "puzzle_first", name: "Tactician", description: "Solve your first puzzle.", icon: "puzzle", tier: "bronze", requirement: "puzzles_solved:1" },
  { id: "puzzle_25", name: "Puzzle Solver", description: "Solve 25 puzzles.", icon: "puzzle", tier: "silver", requirement: "puzzles_solved:25" },
  { id: "puzzle_100", name: "Puzzle Master", description: "Solve 100 puzzles.", icon: "puzzle", tier: "gold", requirement: "puzzles_solved:100" },
  { id: "puzzle_streak_10", name: "Combination King", description: "Reach a 10 puzzle streak.", icon: "zap", tier: "silver", requirement: "puzzle_streak:10" },
  { id: "lesson_first", name: "Student", description: "Complete your first lesson.", icon: "book", tier: "bronze", requirement: "lessons_completed:1" },
  { id: "lesson_10", name: "Scholar", description: "Complete 10 lessons.", icon: "book", tier: "silver", requirement: "lessons_completed:10" },
  { id: "tournament_join", name: "Contender", description: "Play in a tournament.", icon: "swords", tier: "bronze", requirement: "tournaments_played:1" },
  { id: "tournament_win", name: "Champion", description: "Win a tournament.", icon: "crown", tier: "gold", requirement: "tournaments_won:1" },
  { id: "rating_1400", name: "Rising Star", description: "Reach a 1400 rating.", icon: "trending-up", tier: "bronze", requirement: "rating:1400" },
  { id: "rating_1600", name: "Club Player", description: "Reach a 1600 rating.", icon: "trending-up", tier: "silver", requirement: "rating:1600" },
  { id: "rating_1800", name: "Strong Player", description: "Reach an 1800 rating.", icon: "trending-up", tier: "gold", requirement: "rating:1800" },
  { id: "rating_2000", name: "Master Class", description: "Reach a 2000 rating.", icon: "star", tier: "gold", requirement: "rating:2000" },
  { id: "opening_explorer", name: "Opening Explorer", description: "Study 5 opening lines.", icon: "compass", tier: "bronze", requirement: "openings_studied:5" },
  { id: "daily_player", name: "Daily Devotee", description: "Win a daily chess game.", icon: "calendar", tier: "bronze", requirement: "daily_wins:1" },
  { id: "analyst", name: "Analyst", description: "Analyze one of your games.", icon: "line-chart", tier: "bronze", requirement: "analyses:1" },
  { id: "friend_first", name: "Social", description: "Add your first friend.", icon: "users", tier: "bronze", requirement: "friends:1" },
];
