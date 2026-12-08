// Turns pasted text into "blocks" (places) with coordinates.
// Shared by the browser (home counter + map page) and the Node tests.
//
// Rules:
//  - Blocks are separated by a blank line.
//  - Inside a block, any line may hold one or more coordinates; the other
//    lines are its description (before or after the coordinates).
//  - Supported: decimal "lat, lon" / "lat lon" and MGRS with any spacing.
import { toPoint } from './vendor/mgrs.esm.js';

// Decimal pair: two numbers with a fraction, separated by a comma and/or spaces.
// Lookarounds stop us from matching the middle of a longer number.
const DECIMAL_RE = /(?<![\d.])([-+]?\d{1,2}\.\d+)°?\s*[,\s]\s*([-+]?\d{1,3}\.\d+)°?(?![\d.])/g;

// MGRS: zone (1-2 digits) + band letter + 2-letter 100 km square + digits.
// Digits come either as one run ("0172740294") or two runs ("05036 39200").
// I and O are never used in MGRS letters, hence the gaps in the ranges.
const MGRS_RE = /(?<![\dA-Z])(\d{1,2})\s*([C-HJ-NP-X])\s*([A-HJ-NP-Z])\s*([A-HJ-NP-V])\s*(\d{1,10})(?:[ \t]+(\d{1,5}))?(?!\d)/gi;

// Cyrillic letters that look exactly like Latin ones. People typing on a
// Ukrainian/Russian layout often produce "37U СR" with a Cyrillic "С".
// Replacing them 1:1 keeps string indexes unchanged.
const HOMOGLYPHS = {
  А: 'A', В: 'B', С: 'C', Е: 'E', Н: 'H', К: 'K', М: 'M', Р: 'P', Т: 'T', Х: 'X',
  а: 'a', в: 'b', с: 'c', е: 'e', н: 'h', к: 'k', м: 'm', р: 'p', т: 't', х: 'x',
};
const latinize = (s) => s.replace(/[АВСЕНКМРТХавсенкмртх]/g, (ch) => HOMOGLYPHS[ch]);

// Convert one MGRS match into { lat, lon }, or null when it is not valid.
function mgrsToLatLon(zone, band, sq1, sq2, run1, run2) {
  let digits;
  if (run2 !== undefined) {
    if (run1.length !== run2.length) return null; // easting/northing must have equal precision
    digits = run1 + run2;
  } else {
    if (run1.length % 2 !== 0) return null; // one run must split evenly in half
    digits = run1;
  }
  if (Number(zone) < 1 || Number(zone) > 60) return null;
  try {
    const [lon, lat] = toPoint(`${zone}${band}${sq1}${sq2}${digits}`.toUpperCase());
    return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
  } catch {
    return null; // the library throws on impossible grid squares
  }
}

// Find every coordinate on a single line. Returns matches with their position,
// so the caller can cut them out and see what text is left.
export function findCoords(line) {
  const found = [];

  for (const m of line.matchAll(DECIMAL_RE)) {
    const lat = Number(m[1]);
    const lon = Number(m[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      found.push({ lat, lon, raw: m[0].trim(), start: m.index, end: m.index + m[0].length, kind: 'decimal' });
    }
  }

  for (const m of latinize(line).matchAll(MGRS_RE)) {
    const point = mgrsToLatLon(m[1], m[2], m[3], m[4], m[5], m[6]);
    if (point) {
      // Take `raw` from the original line, not the latinized copy.
      const raw = line.slice(m.index, m.index + m[0].length).trim();
      found.push({ ...point, raw, start: m.index, end: m.index + m[0].length, kind: 'mgrs' });
    }
  }

  return found.sort((a, b) => a.start - b.start);
}

// Strip separators people put around values: "- АВ;" -> "АВ".
const tidy = (s) => s.replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, '');

// Main entry point.
// Returns { blocks: [{ index, text, title, coords: [{ lat, lon, raw, kind, note, title }] }], count }
// A coord's `title` is the nearest description line above it (or, if the
// description comes after, the first one below), so a block like
// "Another item…\nсело Малий Бурлук\n37U CR …" labels the marker "село Малий Бурлук".
export function parseText(input) {
  const lines = String(input ?? '').replace(/\r\n?/g, '\n').split('\n');

  // Group consecutive non-blank lines into blocks.
  const groups = [];
  let current = [];
  for (const line of lines) {
    if (line.trim() === '') {
      if (current.length) groups.push(current);
      current = [];
    } else {
      current.push(line);
    }
  }
  if (current.length) groups.push(current);

  let count = 0;
  const blocks = groups.map((groupLines, index) => {
    const coords = [];
    let title = '';      // block title: first plain-text line
    let lastText = '';   // latest plain-text line seen so far
    const untitled = []; // coords that had no text above them yet

    for (const line of groupLines) {
      const found = findCoords(line);
      if (found.length === 0) {
        const text = tidy(line);
        if (!text) continue;
        if (!title) title = text;
        lastText = text;
        // Description written after the coordinates: give it to them.
        for (const c of untitled.splice(0)) c.title = text;
        continue;
      }
      // Text left on a coordinate line after removing the coordinates,
      // e.g. "49.99, 37.58 - АВ;" -> "АВ". Shown as a note on that marker.
      let rest = line;
      for (const f of [...found].reverse()) rest = rest.slice(0, f.start) + ' ' + rest.slice(f.end);
      const note = tidy(rest.replace(/\s+/g, ' '));
      for (const f of found) {
        const c = { lat: f.lat, lon: f.lon, raw: tidy(f.raw), kind: f.kind, note, title: lastText };
        if (!lastText) untitled.push(c);
        coords.push(c);
      }
    }

    count += coords.length;
    return { index, text: groupLines.join('\n'), title, coords };
  });

  return { blocks, count };
}
