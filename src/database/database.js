const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");


// Store the database in the project data directory
const dataDirectory = path.join(__dirname, "../../data");

if (!fs.existsSync(dataDirectory)) {
fs.mkdirSync(dataDirectory, { recursive: true });
}

const databasePath = path.join(dataDirectory, "pointzero.db");

const db = new Database(databasePath);

// SQLite configuration
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// Create database tables
db.exec(`
CREATE TABLE IF NOT EXISTS webhook_events (
event_id TEXT PRIMARY KEY,
delivery_id TEXT,
event_type TEXT NOT NULL,
payment_id TEXT,
payload_json TEXT NOT NULL,
received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
processed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_webhook_events_payment_id
ON webhook_events(payment_id);

CREATE TABLE IF NOT EXISTS payments (
payment_id TEXT PRIMARY KEY,
status TEXT NOT NULL,
payment_method TEXT NOT NULL,
amount INTEGER NOT NULL,
currency TEXT NOT NULL,
payer_country TEXT,
next_action_json TEXT,
failure_reason TEXT,
failure_code TEXT,
created_at TEXT,
updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS payment_links (
link_id TEXT PRIMARY KEY,
status TEXT NOT NULL,
amount INTEGER NOT NULL,
currency TEXT NOT NULL,
payer_country TEXT,
reference TEXT,
description TEXT,
checkout_url TEXT,
qr_code_content TEXT,
failed_attempts INTEGER DEFAULT 0,
max_failed_attempts INTEGER,
active_attempt_id TEXT,
completed_payment_id TEXT,
expires_at TEXT,
metadata_json TEXT,
created_at TEXT,
updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_payment_links_status
ON payment_links(status);
`);

// Migration: add link_id to webhook_events if it does not exist
const webhookColumns = db.pragma("table_info(webhook_events)");

if (!webhookColumns.some(column => column.name === "link_id")) {
  db.exec("ALTER TABLE webhook_events ADD COLUMN link_id TEXT");
}

db.exec(`
  CREATE INDEX IF NOT EXISTS idx_webhook_events_link_id
  ON webhook_events(link_id);
`);

console.log("SQLite database initialized.");

module.exports = db;