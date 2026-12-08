// Entry point: opens the DB, starts the HTTP server and the cleanup job.
import { openDb } from './db.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT) || 3000;
const DB_PATH = process.env.DB_PATH || 'data/maps.db';
const CLEANUP_EVERY_MS = 10 * 60 * 1000;

const db = openDb(DB_PATH);
const app = createApp({ db });

// Expired rows are already hidden by the read query; this physically deletes them.
function cleanup() {
  const removed = db.purgeExpired(Date.now());
  if (removed) console.log(`cleanup: removed ${removed} expired map(s)`);
}
cleanup();
setInterval(cleanup, CLEANUP_EVERY_MS).unref();

const server = app.listen(PORT, () => {
  console.log(`coords-map listening on http://localhost:${PORT} (db: ${DB_PATH})`);
});

// Close cleanly on Ctrl+C or when the host stops the container.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  });
}
