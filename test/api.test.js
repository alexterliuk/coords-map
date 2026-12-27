import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { createApp, TTL_MS } from '../src/app.js';

// In-memory DB and a clock we can move forward to test expiry.
let clock = Date.parse('2026-11-28T12:00:00Z');
const db = openDb(':memory:');
const app = createApp({ db, now: () => clock });
let server, base;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); db.close(); });

const post = (body) => fetch(`${base}/api/maps`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

test('create and read a map, keeping UTF-8 text intact', async () => {
  const text = 'ГОРЯНЕ\n50.0827619, 37.3815457;';
  const res = await post({ text });
  assert.equal(res.status, 201);
  const { id, expiresAt } = await res.json();
  assert.match(id, /^[A-Za-z0-9]{8}$/);
  assert.equal(expiresAt, clock + TTL_MS);

  const got = await (await fetch(`${base}/api/maps/${id}`)).json();
  assert.equal(got.text, text);
});

test('rejects empty text', async () => {
  assert.equal((await post({ text: '   ' })).status, 400);
  assert.equal((await post({})).status, 400);
});

test('rejects too long text with the same JSON error, even over the body limit', async () => {
  // 100_001 chars hits our length check; 150_000 Cyrillic chars (~300 KB) hits express.json's limit.
  for (const text of ['a'.repeat(100_001), 'я'.repeat(150_000)]) {
    const res = await post({ text });
    assert.equal(res.status, 413);
    assert.match((await res.json()).error, /текст довший/);
  }
});

test('unknown id is 404', async () => {
  const res = await fetch(`${base}/api/maps/zzzzzzzz`);
  assert.equal(res.status, 404);
});

test('map disappears after 72 hours and is purged', async () => {
  const { id } = await (await post({ text: '50.1, 37.2' })).json();

  clock += TTL_MS - 1000;
  assert.equal((await fetch(`${base}/api/maps/${id}`)).status, 200);

  clock += 2000;
  assert.equal((await fetch(`${base}/api/maps/${id}`)).status, 404);
  assert.ok(db.purgeExpired(clock) >= 1);
});

test('/maps serves the map page', async () => {
  const res = await fetch(`${base}/maps`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /id="map-view"/);
});
