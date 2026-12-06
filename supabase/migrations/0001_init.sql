-- ============================================================================
-- Derchess — initial schema (PostgreSQL / Supabase compatible)
--
-- Mirrors the SQLite schema used by the Node server (src/lib/db/schema.ts).
-- Timestamps are epoch milliseconds (BIGINT) to match the application layer.
--
-- Access model:
--   * The Derchess server is authoritative. All reads/writes go through the
--     server using a database connection with BYPASSRLS (service role).
--   * RLS is enabled on every table with no anon/auth policies: the public
--     anon and authenticated keys are denied by default. Clients never talk
--     to Postgres directly — only through the Derchess HTTP/WS API.
--   * If you later add Supabase Auth alongside, add narrowly-scoped policies
--     per table; do not grant blanket access.
-- ============================================================================

-- ============================ accounts ============================

CREATE TABLE IF NOT EXISTS users (
  id             TEXT PRIMARY KEY,
  email          TEXT NOT NULL UNIQUE,
  password_hash  TEXT NOT NULL,
  email_verified INTEGER NOT NULL DEFAULT 0,
  verify_token   TEXT,
  reset_token    TEXT,
  reset_expires  BIGINT,
  created_at     BIGINT NOT NULL,
  last_login_at  BIGINT,
  is_admin       INTEGER NOT NULL DEFAULT 0,
  status         TEXT NOT NULL DEFAULT 'active'
);

CREATE TABLE IF NOT EXISTS profiles (
  user_id         TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  username        TEXT NOT NULL UNIQUE,
  display_name    TEXT NOT NULL,
  avatar_seed     TEXT NOT NULL DEFAULT 'derchess',
  country         TEXT,
  bio             TEXT,
  joined_at       BIGINT NOT NULL,
  is_online       INTEGER NOT NULL DEFAULT 0,
  last_seen_at    BIGINT,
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

-- ============================ ratings ============================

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
  updated_at   BIGINT NOT NULL,
  PRIMARY KEY (user_id, category)
);

CREATE TABLE IF NOT EXISTS rating_history (
  id         BIGSERIAL PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category   TEXT NOT NULL,
  old_rating REAL NOT NULL,
  new_rating REAL NOT NULL,
  delta      REAL NOT NULL,
  game_id    TEXT,
  reason     TEXT NOT NULL DEFAULT 'game',
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rating_history_user ON rating_history(user_id, category, created_at);

-- ============================ games ============================

CREATE TABLE IF NOT EXISTS games (
  id                 TEXT PRIMARY KEY,
  type               TEXT NOT NULL,               -- live|casual|computer|daily|tournament
  time_control       TEXT NOT NULL,
  tc_base_ms         BIGINT NOT NULL,
  tc_inc_ms          BIGINT NOT NULL,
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
  white_clock_ms     BIGINT,
  black_clock_ms     BIGINT,
  turn               TEXT NOT NULL DEFAULT 'w',
  created_at         BIGINT NOT NULL,
  started_at         BIGINT,
  ended_at           BIGINT,
  last_move_at       BIGINT,
  rated_at           BIGINT,
  chat_enabled       INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_games_white ON games(white_id, created_at);
CREATE INDEX IF NOT EXISTS idx_games_black ON games(black_id, created_at);
CREATE INDEX IF NOT EXISTS idx_games_status ON games(status, type);
CREATE INDEX IF NOT EXISTS idx_games_tournament ON games(tournament_id);

CREATE TABLE IF NOT EXISTS game_moves (
  id         BIGSERIAL PRIMARY KEY,
  game_id    TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  ply        INTEGER NOT NULL,
  san        TEXT NOT NULL,
  from_sq    TEXT NOT NULL,
  to_sq      TEXT NOT NULL,
  promotion  TEXT,
  fen_after  TEXT NOT NULL,
  clock_ms   BIGINT,
  created_at BIGINT NOT NULL,
  UNIQUE (game_id, ply)
);

CREATE TABLE IF NOT EXISTS game_participants (
  game_id  TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  color    TEXT NOT NULL,
  PRIMARY KEY (game_id, user_id)
);

CREATE TABLE IF NOT EXISTS game_analysis (
  id           BIGSERIAL PRIMARY KEY,
  game_id      TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  analysis     TEXT NOT NULL,
  created_at   BIGINT NOT NULL,
  UNIQUE (game_id, user_id)
);

-- ============================ puzzles ============================

CREATE TABLE IF NOT EXISTS puzzles (
  id           TEXT PRIMARY KEY,
  fen          TEXT NOT NULL,
  solution     TEXT NOT NULL,                      -- JSON array of UCI moves
  solution_san TEXT NOT NULL,                      -- JSON array of SAN
  theme        TEXT NOT NULL,
  themes       TEXT NOT NULL DEFAULT '[]',
  difficulty   TEXT NOT NULL,                      -- beginner|intermediate|advanced
  rating       REAL NOT NULL DEFAULT 1200,
  rating_rd    REAL NOT NULL DEFAULT 350,
  plays        INTEGER NOT NULL DEFAULT 0,
  solves       INTEGER NOT NULL DEFAULT 0,
  source       TEXT NOT NULL DEFAULT 'generated',
  explanation  TEXT,
  created_at   BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_puzzles_theme ON puzzles(theme);
CREATE INDEX IF NOT EXISTS idx_puzzles_difficulty ON puzzles(difficulty);

CREATE TABLE IF NOT EXISTS puzzle_attempts (
  id            BIGSERIAL PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  puzzle_id     TEXT NOT NULL REFERENCES puzzles(id) ON DELETE CASCADE,
  solved        INTEGER NOT NULL,
  hints_used    INTEGER NOT NULL DEFAULT 0,
  attempts      INTEGER NOT NULL DEFAULT 1,
  rating_before REAL,
  rating_after  REAL,
  created_at    BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_puzzle_attempts_user ON puzzle_attempts(user_id, created_at);

CREATE TABLE IF NOT EXISTS puzzle_streaks (
  user_id         TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  current_streak  INTEGER NOT NULL DEFAULT 0,
  best_streak     INTEGER NOT NULL DEFAULT 0,
  last_solved_at  BIGINT
);

-- ============================ lessons ============================

CREATE TABLE IF NOT EXISTS lessons (
  id          TEXT PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  title       TEXT NOT NULL,
  level       TEXT NOT NULL,
  category    TEXT NOT NULL,
  order_index INTEGER NOT NULL,
  minutes     INTEGER NOT NULL DEFAULT 10,
  content     TEXT NOT NULL                       -- JSON lesson steps
);

CREATE TABLE IF NOT EXISTS lesson_progress (
  user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id        TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  step_index       INTEGER NOT NULL DEFAULT 0,
  completed        INTEGER NOT NULL DEFAULT 0,
  exercises_ok     INTEGER NOT NULL DEFAULT 0,
  exercises_total  INTEGER NOT NULL DEFAULT 0,
  updated_at       BIGINT NOT NULL,
  PRIMARY KEY (user_id, lesson_id)
);

-- ============================ social ============================

CREATE TABLE IF NOT EXISTS friendships (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, friend_id),
  CHECK (user_id <> friend_id)
);

CREATE TABLE IF NOT EXISTS friend_requests (
  id           BIGSERIAL PRIMARY KEY,
  from_user    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'pending',
  created_at   BIGINT NOT NULL,
  responded_at BIGINT,
  UNIQUE (from_user, to_user)
);

CREATE TABLE IF NOT EXISTS messages (
  id         BIGSERIAL PRIMARY KEY,
  from_user  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body       TEXT NOT NULL,
  game_id    TEXT,
  read_at    BIGINT,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_pair ON messages(from_user, to_user, created_at);
CREATE INDEX IF NOT EXISTS idx_messages_to ON messages(to_user, read_at);

CREATE TABLE IF NOT EXISTS notifications (
  id         BIGSERIAL PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT,
  link       TEXT,
  read_at    BIGINT,
  created_at BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read_at, created_at);

CREATE TABLE IF NOT EXISTS clubs (
  id           TEXT PRIMARY KEY,
  slug         TEXT NOT NULL UNIQUE,
  name         TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  avatar_seed  TEXT NOT NULL,
  owner_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   BIGINT NOT NULL,
  member_count INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS club_members (
  club_id   TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role      TEXT NOT NULL DEFAULT 'member',
  joined_at BIGINT NOT NULL,
  PRIMARY KEY (club_id, user_id)
);

CREATE TABLE IF NOT EXISTS blocked_users (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, blocked_id)
);

CREATE TABLE IF NOT EXISTS reports (
  id           BIGSERIAL PRIMARY KEY,
  reporter_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id   TEXT,
  subject_type TEXT NOT NULL DEFAULT 'user',
  reason       TEXT NOT NULL,
  details      TEXT,
  status       TEXT NOT NULL DEFAULT 'open',
  created_at   BIGINT NOT NULL,
  resolved_at  BIGINT
);

-- ============================ tournaments ============================

CREATE TABLE IF NOT EXISTS tournaments (
  id            TEXT PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  format        TEXT NOT NULL,                    -- arena|swiss|roundrobin|knockout
  status        TEXT NOT NULL DEFAULT 'scheduled',
  time_control  TEXT NOT NULL DEFAULT '5+0',
  tc_base_ms    BIGINT NOT NULL DEFAULT 300000,
  tc_inc_ms     BIGINT NOT NULL DEFAULT 0,
  rated         INTEGER NOT NULL DEFAULT 1,
  max_players   INTEGER NOT NULL DEFAULT 64,
  rounds        INTEGER NOT NULL DEFAULT 7,
  starts_at     BIGINT NOT NULL,
  ends_at       BIGINT NOT NULL,
  created_by    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at    BIGINT NOT NULL,
  started_at    BIGINT,
  finished_at   BIGINT,
  current_round INTEGER NOT NULL DEFAULT 0,
  tie_break     TEXT NOT NULL DEFAULT 'buchholz'
);

CREATE TABLE IF NOT EXISTS tournament_players (
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at     BIGINT NOT NULL,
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
  id            BIGSERIAL PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  round         INTEGER NOT NULL,
  pairing       TEXT NOT NULL,                    -- JSON [{white,black,gameId|null}]
  created_at    BIGINT NOT NULL,
  UNIQUE (tournament_id, round)
);

CREATE TABLE IF NOT EXISTS tournament_chat (
  id            BIGSERIAL PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body          TEXT NOT NULL,
  created_at    BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tchat ON tournament_chat(tournament_id, created_at);

-- ============================ achievements ============================

CREATE TABLE IF NOT EXISTS achievements (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL,
  icon        TEXT NOT NULL DEFAULT 'trophy',
  tier        TEXT NOT NULL DEFAULT 'bronze',
  requirement TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_achievements (
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
  unlocked_at    BIGINT NOT NULL,
  progress       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, achievement_id)
);

-- ============================ misc ============================

CREATE TABLE IF NOT EXISTS matchmaking_queue (
  id           BIGSERIAL PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  time_control TEXT NOT NULL,
  rated        INTEGER NOT NULL DEFAULT 1,
  rating       REAL NOT NULL,
  created_at   BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id         BIGSERIAL PRIMARY KEY,
  user_id    TEXT,
  action     TEXT NOT NULL,
  detail     TEXT,
  ip         TEXT,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key          TEXT PRIMARY KEY,
  count        INTEGER NOT NULL DEFAULT 0,
  window_start BIGINT NOT NULL
);

-- ============================================================================
-- Row-level security: deny-by-default. The Derchess server connects with the
-- service-role key (BYPASSRLS). Browsers never query these tables directly.
-- ============================================================================

DO $$
DECLARE
  t TEXT;
BEGIN
  FOR t IN
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename NOT LIKE 'pg_%'
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- No policies are granted to anon/authenticated. Service role bypasses RLS.
-- If Supabase Auth users must read their own rows someday, add per-table
-- policies here — never a blanket USING (true).
