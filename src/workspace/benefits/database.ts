import type { DatabaseSync } from 'node:sqlite'

export function migrateBenefits(database: DatabaseSync): void {
  database.exec(`
CREATE TABLE IF NOT EXISTS support_usage (
  id INTEGER PRIMARY KEY,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  month TEXT NOT NULL CHECK(month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
  minutes INTEGER NOT NULL CHECK(minutes > 0 AND minutes <= 1440),
  note TEXT NOT NULL,
  operator_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  idempotency_key TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE(team_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS support_usage_month
ON support_usage(team_id, month, created_at);

CREATE TABLE IF NOT EXISTS support_usage_delivery (
  entry_id INTEGER PRIMARY KEY REFERENCES support_usage(id) ON DELETE CASCADE,
  channel TEXT NOT NULL CHECK(channel IN ('voice','video','email'))
);
CREATE TABLE IF NOT EXISTS intro_calls (
  id INTEGER PRIMARY KEY,
  team_id INTEGER NOT NULL UNIQUE REFERENCES teams(id) ON DELETE CASCADE,
  ticket_id INTEGER REFERENCES support_tickets(id) ON DELETE SET NULL,
  requested_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK(status IN ('requested', 'scheduled', 'completed')),
  starts_at INTEGER,
  duration_minutes INTEGER CHECK(duration_minutes > 0 AND duration_minutes <= 480),
  meeting_url TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS priority_fulfillments (
  ticket_id INTEGER PRIMARY KEY REFERENCES support_tickets(id) ON DELETE CASCADE,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  issue_url TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('manual', 'verified', 'prioritized')),
  github_issue_id INTEGER,
  github_label TEXT,
  performed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  idempotency_key TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(team_id, idempotency_key)
);
`)
}
