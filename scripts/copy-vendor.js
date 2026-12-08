// Copies browser libraries out of node_modules into public/, so the site
// serves them itself (no CDN) and the parser can import mgrs by a relative
// path that works both in the browser and in Node tests.
import { cpSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nm = join(root, 'node_modules');

mkdirSync(join(root, 'public/js/vendor'), { recursive: true });
cpSync(join(nm, 'mgrs/dist/mgrs.esm.js'), join(root, 'public/js/vendor/mgrs.esm.js'));
cpSync(join(nm, 'leaflet/dist'), join(root, 'public/vendor/leaflet'), { recursive: true });

console.log('vendor files copied to public/');
