import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { configuredDirectory, deploymentDefaults } from './deployment.js'

export interface PortalDatabaseOptions {
  dataDirectory?: string
  now?: () => number
}

export class PortalDatabase {
  private database?: DatabaseSync
  readonly now: () => number
  private readonly dataDirectory: string

  constructor(options: PortalDatabaseOptions = {}) {
    this.dataDirectory =
      options.dataDirectory === undefined
        ? configuredDirectory(
            process.env.FREEFLOW_DATA_DIR,
            deploymentDefaults.workspaceDataDirectory,
            process.cwd(),
            'FREEFLOW_DATA_DIR',
          )
        : configuredDirectory(
            options.dataDirectory,
            options.dataDirectory,
            process.cwd(),
            'Workspace data directory',
          )
    this.now = options.now ?? Date.now
  }

  get connection(): DatabaseSync {
    if (this.database) return this.database
    const database =
      this.dataDirectory === ':memory:'
        ? new DatabaseSync(':memory:')
        : this.openFileDatabase()
    database.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;')
    applyMigrations(database)
    this.database = database
    return database
  }

  private openFileDatabase(): DatabaseSync {
    mkdirSync(this.dataDirectory, { recursive: true })
    return new DatabaseSync(resolve(this.dataDirectory, 'workspace.sqlite'))
  }

  close(): void {
    this.database?.close()
    this.database = undefined
  }
}

function applyMigrations(database: DatabaseSync): void {
  const row = database.prepare('PRAGMA user_version').get() as
    { user_version: number } | undefined
  const current = row?.user_version ?? 0
  if (current >= MIGRATIONS.length) return
  database.exec('BEGIN IMMEDIATE')
  try {
    for (let version = current; version < MIGRATIONS.length; version += 1) {
      database.exec(MIGRATIONS[version])
      database.exec(`PRAGMA user_version = ${version + 1}`)
    }
    database.exec('COMMIT')
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }
}

const MIGRATIONS: readonly string[] = [
  `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS teams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seat_limit INTEGER NOT NULL CHECK(seat_limit > 0),
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS team_members (
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('owner', 'member')),
  PRIMARY KEY(team_id, user_id)
);
CREATE TABLE IF NOT EXISTS invitations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  invited_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS support_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('technical', 'priority_issue', 'intro_call')),
  github_issue_url TEXT,
  requested_channel TEXT CHECK(requested_channel IS NULL OR requested_channel IN ('voice','video')),
  status TEXT NOT NULL CHECK(status IN ('open', 'pending', 'closed')),
  priority INTEGER NOT NULL CHECK(priority BETWEEN 0 AND 3),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS support_replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS billing_state (
  team_id INTEGER PRIMARY KEY REFERENCES teams(id) ON DELETE CASCADE,
  customer_id TEXT,
  subscription_id TEXT,
  plan TEXT NOT NULL,
  status TEXT NOT NULL,
  seat_limit INTEGER NOT NULL CHECK(seat_limit > 0),
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS billing_events (
  event_id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS auth_tokens (
  token_hash TEXT PRIMARY KEY,
  purpose TEXT NOT NULL CHECK(purpose IN ('signin', 'password_reset')),
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  browser_hash TEXT,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE TABLE IF NOT EXISTS oidc_states (
  state_hash TEXT PRIMARY KEY,
  verifier TEXT NOT NULL,
  nonce TEXT NOT NULL,
  browser_hash TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  return_to TEXT NOT NULL,
  session_hash TEXT,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS oauth_states (
  state_hash TEXT PRIMARY KEY,
  verifier TEXT NOT NULL,
  browser_hash TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  return_to TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS oauth_identities (
  provider TEXT NOT NULL,
  provider_subject TEXT NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY(provider, provider_subject),
  UNIQUE(provider, user_id)
);
CREATE TABLE IF NOT EXISTS mail_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recipient TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  sent_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS billing_customer_team
ON billing_state(customer_id) WHERE customer_id IS NOT NULL;
`,
]
