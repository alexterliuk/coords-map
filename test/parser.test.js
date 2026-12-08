import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseText, findCoords } from '../public/js/parser.js';

// The three examples from task.txt.
const EXAMPLE_1 = `ГОРЯНЕ
50.0827619, 37.3815457;
50.0827726, 37.3815617;
50.0827728 37.3815619;

ВЕЛИКИЙ БУРЛУК
50.0576202, 37.3903665;
`;
const EXAMPLE_2 = `ХАРКІВ
37 UCR 05036 39200,
37UCR0172740294
`;
const EXAMPLE_3 = `4.9 км півд. зах. НОВОУЖВИНІВКА
49.9967369, 37.5883332 - АВ;
lorem ipsum nominis parcetur

Another item is on the way,
село Малий Бурлук
37U CR 91857 55007
`;

const near = (a, b, eps = 1e-4) => Math.abs(a - b) < eps;

test('decimal coordinates, comma and space separated', () => {
  const { blocks, count } = parseText(EXAMPLE_1);
  assert.equal(count, 4);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].title, 'ГОРЯНЕ');
  assert.equal(blocks[0].coords.length, 3);
  assert.deepEqual([blocks[0].coords[2].lat, blocks[0].coords[2].lon], [50.0827728, 37.3815619]);
  assert.equal(blocks[1].title, 'ВЕЛИКИЙ БУРЛУК');
});

test('MGRS with and without spaces', () => {
  const { blocks, count } = parseText(EXAMPLE_2);
  assert.equal(count, 2);
  const [a, b] = blocks[0].coords;
  assert.ok(near(a.lat, 49.97325) && near(a.lon, 36.28093), `got ${a.lat}, ${a.lon}`);
  assert.ok(near(b.lat, 49.98199) && near(b.lon, 36.23427), `got ${b.lat}, ${b.lon}`);
  assert.equal(a.raw, '37 UCR 05036 39200');
});

test('description before and after, trailing note, nearest title', () => {
  const { blocks, count } = parseText(EXAMPLE_3);
  assert.equal(count, 2);
  assert.equal(blocks[0].coords[0].note, 'АВ');
  assert.equal(blocks[0].coords[0].title, '4.9 км півд. зах. НОВОУЖВИНІВКА');
  assert.equal(blocks[1].coords[0].title, 'село Малий Бурлук');
  assert.ok(near(blocks[1].coords[0].lat, 50.13743));
});

test('description that comes only after the coordinate', () => {
  const { blocks } = parseText('50.1, 37.2\nМіст через річку');
  assert.equal(blocks[0].coords[0].title, 'Міст через річку');
});

test('Cyrillic look-alike letters in MGRS', () => {
  const [c] = findCoords('37U СR 91857 55007'); // "С" is Cyrillic
  assert.ok(c && near(c.lat, 50.13743));
});

test('ignores numbers that are not coordinates', () => {
  assert.equal(findCoords('4.9 км півд. зах.').length, 0);
  assert.equal(findCoords('95.123, 37.1').length, 0); // latitude out of range
  assert.equal(findCoords('37UCR123').length, 0); // odd number of MGRS digits
  assert.equal(findCoords('37UCR 0503 39200').length, 0); // unequal MGRS halves
});

test('Windows line endings and several blank lines', () => {
  const { blocks } = parseText('A\r\n50.1, 37.2\r\n\r\n\r\nB\r\n50.3 37.4');
  assert.equal(blocks.length, 2);
  assert.equal(blocks[1].title, 'B');
});
