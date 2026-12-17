import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// On Vercel serverless functions, only /tmp is writable; locally use backend/data
const dataDir = process.env.VERCEL
  ? path.join(os.tmpdir(), 'bugbuster-lab-data')
  : path.resolve(__dirname, '../data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'bugbuster.db');
const db = new Database(dbPath);

// Enable WAL mode and foreign keys for reliable concurrent reads/writes
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Core schema (Website Tester + Shared Auth + GitHub Doctor + Monitors + API Keys)
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT,
    provider TEXT NOT NULL DEFAULT 'local',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS saved_sites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    domain TEXT NOT NULL,
    latest_score INTEGER NOT NULL DEFAULT 82,
    uptime_status TEXT NOT NULL DEFAULT 'up',
    score_history TEXT NOT NULL DEFAULT '[]',
    last_tested_at TEXT NOT NULL DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(user_id, domain)
  );

  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    share_token TEXT UNIQUE NOT NULL,
    domain TEXT NOT NULL,
    overall_score INTEGER NOT NULL,
    category_scores TEXT NOT NULL,
    issues TEXT NOT NULL,
    metrics TEXT NOT NULL,
    is_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS daily_usage (
    subject_key TEXT NOT NULL,
    usage_date TEXT NOT NULL,
    checks_used INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (subject_key, usage_date)
  );

  CREATE TABLE IF NOT EXISTS github_cache (
    cache_key TEXT PRIMARY KEY,
    etag TEXT,
    payload TEXT NOT NULL,
    status_code INTEGER NOT NULL DEFAULT 200,
    cached_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS github_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    share_token TEXT UNIQUE NOT NULL,
    username TEXT NOT NULL,
    scan_level TEXT NOT NULL DEFAULT 'quick',
    is_public INTEGER NOT NULL DEFAULT 1,
    overall_score INTEGER NOT NULL,
    grade TEXT NOT NULL DEFAULT 'B',
    developer_level TEXT NOT NULL DEFAULT 'Growing',
    sub_scores TEXT NOT NULL,
    report_json TEXT NOT NULL,
    is_sample INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS saved_github_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    username TEXT NOT NULL,
    latest_score INTEGER NOT NULL DEFAULT 0,
    score_history TEXT NOT NULL DEFAULT '[]',
    last_scanned_at TEXT NOT NULL DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(user_id, username)
  );

  CREATE TABLE IF NOT EXISTS github_oauth_tokens (
    user_id INTEGER PRIMARY KEY,
    github_user_id TEXT,
    github_login TEXT NOT NULL,
    encrypted_token TEXT NOT NULL,
    scopes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS oauth_states (
    state TEXT PRIMARY KEY,
    code_verifier TEXT NOT NULL,
    user_id INTEGER,
    redirect_path TEXT,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    action TEXT NOT NULL,
    target TEXT NOT NULL,
    details TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS api_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    key_hash TEXT UNIQUE NOT NULL,
    key_prefix TEXT NOT NULL,
    last_used_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS monitors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    mode TEXT NOT NULL DEFAULT 'website',
    target TEXT NOT NULL,
    frequency TEXT NOT NULL DEFAULT 'weekly',
    alert_threshold INTEGER NOT NULL DEFAULT 70,
    email_alerts INTEGER NOT NULL DEFAULT 1,
    last_score INTEGER,
    last_status TEXT DEFAULT 'ok',
    last_checked_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(user_id, mode, target)
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'info',
    is_read INTEGER NOT NULL DEFAULT 0,
    link TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS secret_findings (
    id TEXT PRIMARY KEY,
    report_token TEXT NOT NULL,
    username TEXT NOT NULL,
    repo TEXT NOT NULL,
    file_path TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'Generic',
    secret_type TEXT NOT NULL,
    severity TEXT NOT NULL,
    confidence TEXT NOT NULL DEFAULT 'High',
    rule_name TEXT NOT NULL DEFAULT 'pattern-match',
    masked_preview TEXT NOT NULL,
    line_number INTEGER,
    days_public INTEGER NOT NULL DEFAULT 0,
    commit_count INTEGER NOT NULL DEFAULT 1,
    repo_stars INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    false_positive_reason TEXT,
    steps_done TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS roadmap_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    username TEXT NOT NULL,
    report_token TEXT,
    task_key TEXT NOT NULL,
    week INTEGER NOT NULL DEFAULT 1,
    title TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    auto_verified INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(username, task_key)
  );

  CREATE TABLE IF NOT EXISTS badge_opt_ins (
    username TEXT PRIMARY KEY,
    user_id INTEGER,
    opt_in INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS leaderboards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    college TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'Full-stack',
    seniority TEXT NOT NULL DEFAULT 'Junior',
    latest_score INTEGER NOT NULL DEFAULT 0,
    initial_score INTEGER NOT NULL DEFAULT 0,
    monthly_delta INTEGER NOT NULL DEFAULT 0,
    month_key TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

function addColumnIfMissing(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

addColumnIfMissing('users', 'plan', "TEXT NOT NULL DEFAULT 'free'");
addColumnIfMissing('users', 'email_verified', 'INTEGER NOT NULL DEFAULT 0');
addColumnIfMissing('users', 'verify_token_hash', 'TEXT');
addColumnIfMissing('users', 'reset_token_hash', 'TEXT');
addColumnIfMissing('users', 'reset_expires_at', 'TEXT');
addColumnIfMissing('users', 'github_login', 'TEXT');
addColumnIfMissing('users', 'language', "TEXT NOT NULL DEFAULT 'en'");
addColumnIfMissing('users', 'digest_opt_in', 'INTEGER NOT NULL DEFAULT 0');
addColumnIfMissing('users', 'digest_unsub_token', 'TEXT');

addColumnIfMissing('reports', 'is_public', 'INTEGER NOT NULL DEFAULT 1');

addColumnIfMissing('github_reports', 'target_roles', "TEXT NOT NULL DEFAULT '[\"Full-stack\"]'");
addColumnIfMissing('github_reports', 'seniority', "TEXT NOT NULL DEFAULT 'Junior'");
addColumnIfMissing('github_reports', 'recruiter_view_json', 'TEXT');

export default db;
