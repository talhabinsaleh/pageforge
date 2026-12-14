CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,               -- Google account id (sub)
  email TEXT NOT NULL,
  name TEXT,
  picture TEXT,
  refresh_token_enc TEXT,            -- AES-GCM encrypted Google refresh token
  plan TEXT NOT NULL DEFAULT 'trial',-- trial | active | disabled
  trial_ends TEXT NOT NULL,
  paid_until TEXT,
  site TEXT,                         -- chosen Search Console property
  about TEXT,                        -- one line about the business, used in prompts
  per_week INTEGER NOT NULL DEFAULT 2,
  tone TEXT NOT NULL DEFAULT 'friendly',
  words INTEGER NOT NULL DEFAULT 1200,
  wp_url TEXT,
  wp_user TEXT,
  wp_pass_enc TEXT,                  -- AES-GCM encrypted WordPress application password
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  preset TEXT,
  mode TEXT NOT NULL DEFAULT 'template',  -- template | ai
  title_tpl TEXT NOT NULL DEFAULT '',
  slug_tpl TEXT NOT NULL DEFAULT '',
  meta_tpl TEXT NOT NULL DEFAULT '',
  body_tpl TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL DEFAULT '',          -- the table as CSV
  publish_as TEXT NOT NULL DEFAULT 'pages', -- pages | posts
  base_path TEXT NOT NULL DEFAULT '',     -- URL folder the pages live under (for links)
  related INTEGER NOT NULL DEFAULT 1,     -- add a Related pages block
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_projects_user ON projects (user_id);

CREATE TABLE IF NOT EXISTS pages (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  row_key TEXT NOT NULL,                  -- the slug, stable per row
  title TEXT,
  meta TEXT,
  content TEXT,
  status TEXT NOT NULL DEFAULT 'draft',   -- draft | approved | published | error
  wp_id INTEGER,
  url TEXT,
  error TEXT,
  clicks INTEGER,
  impressions INTEGER,
  position REAL,
  checked_at TEXT,
  published_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (project_id, row_key)
);
CREATE INDEX IF NOT EXISTS idx_pages_project ON pages (project_id);
