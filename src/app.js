// Express app: JSON API + static frontend. Kept separate from server.js
// so tests can create an app with an in-memory DB and a fake clock.
import express from 'express';
import { randomInt } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TTL_MS = 72 * 60 * 60 * 1000; // maps live 72 hours
export const MAX_TEXT_LENGTH = 100_000;

const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const ID_ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no look-alikes (0/O, 1/l/I)
const ID_LENGTH = 8; // 56^8 ≈ 9.7e13 ids: impossible to guess by scanning
const ID_RE = new RegExp(`^[${ID_ALPHABET}]{${ID_LENGTH}}$`);

function newId() {
  let id = '';
  for (let i = 0; i < ID_LENGTH; i++) id += ID_ALPHABET[randomInt(ID_ALPHABET.length)];
  return id;
}

export function createApp({ db, now = Date.now }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  const tooLong = (res) =>
    res.status(413).json({ error: `текст довший за ${MAX_TEXT_LENGTH} символів` });

  // Create a map from pasted text; respond with its id and expiry time.
  app.post('/api/maps', (req, res) => {
    const text = req.body?.text;
    if (typeof text !== 'string' || text.trim() === '') {
      return res.status(400).json({ error: 'введіть текст' });
    }
    if (text.length > MAX_TEXT_LENGTH) {
      return tooLong(res);
    }

    const createdAt = now();
    const expiresAt = createdAt + TTL_MS;
    // A collision is astronomically unlikely, but retrying is cheap.
    for (let attempt = 0; attempt < 5; attempt++) {
      const id = newId();
      try {
        db.insertMap({ id, text, createdAt, expiresAt });
        return res.status(201).json({ id, createdAt, expiresAt });
      } catch (err) {
        if (err.code !== 'SQLITE_CONSTRAINT_PRIMARYKEY') throw err;
      }
    }
    res.status(500).json({ error: 'не вдалося згенерувати id, спробуйте ще раз' });
  });

  // Read a map. Unknown and expired ids both give 404: the frontend then
  // shows "The map with id … has been removed".
  app.get('/api/maps/:id', (req, res) => {
    const { id } = req.params;
    const map = ID_RE.test(id) ? db.getMap(id, now()) : undefined;
    if (!map) return res.status(404).json({ error: 'Not found', id });
    res.set('Cache-Control', 'no-store').json(map);
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  // A body over the express.json limit fails before the length check above, and
  // Express would answer with HTML. Send the same JSON error the form expects.
  app.use('/api', (err, req, res, next) => {
    if (err.type === 'entity.too.large') return tooLong(res);
    next(err); // anything else: Express's default handler
  });

  // /maps is one page; the id lives in the URL hash (/maps#<id>), which the
  // browser never sends to the server, so the page reads it and calls the API.
  app.get('/maps', (req, res) => res.sendFile(join(PUBLIC_DIR, 'maps.html')));
  app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

  return app;
}
