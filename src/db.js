// SQLite storage for maps. One row per map: the original pasted text plus
// timestamps (milliseconds since epoch). Parsing happens in the browser,
// so the server only stores and returns text.
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openDb(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });

  const db = new Database(file);
  db.pragma('journal_mode = WAL'); // readers don't block the writer

  db.exec(`
    CREATE TABLE IF NOT EXISTS maps (
      id         TEXT PRIMARY KEY,
      text       TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS maps_expires_at ON maps (expires_at);
  `);

  const insertStmt = db.prepare('INSERT INTO maps (id, text, created_at, expires_at) VALUES (?, ?, ?, ?)');
  // `expires_at > now` hides expired rows even before the cleanup job removes them.
  const getStmt = db.prepare('SELECT id, text, created_at, expires_at FROM maps WHERE id = ? AND expires_at > ?');
  const purgeStmt = db.prepare('DELETE FROM maps WHERE expires_at <= ?');

  return {
    insertMap({ id, text, createdAt, expiresAt }) {
      insertStmt.run(id, text, createdAt, expiresAt);
    },
    getMap(id, now) {
      const row = getStmt.get(id, now);
      return row && { id: row.id, text: row.text, createdAt: row.created_at, expiresAt: row.expires_at };
    },
    // Returns how many rows were deleted.
    purgeExpired(now) {
      return purgeStmt.run(now).changes;
    },
    close() {
      db.close();
    },
  };
}
