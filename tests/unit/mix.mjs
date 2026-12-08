// "New mix" (src/shared/mix.ts), without the app: another list each time, the seed first, close
// to the seed's own radio, a few songs per artist at most.
//   node tests/unit/mix.mjs
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'chud-mix-'));
const file = join(dir, 'mix.mjs');
writeFileSync(file, stripTypeScriptTypes(readFileSync(new URL('../../src/shared/mix.ts', import.meta.url), 'utf8')));
const { drawMix, MAX_PER_ARTIST } = await import(pathToFileURL(file).href);
rmSync(dir, { recursive: true, force: true });

let failed = 0;
let count = 0;
const check = (label, ok, detail = '') => {
  count++;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
};

const t = (id, artist) => ({ videoId: id, artist });
const seed = t('seed', 'Band');
// the seed's radio: 6 songs by the seed's band (like YouTube does), 44 by 22 others
const near = [seed, ...Array.from({ length: 6 }, (_, i) => t(`b${i}`, 'Band')), ...Array.from({ length: 44 }, (_, i) => t(`n${i}`, `A${i % 22}`))];
// three more radios: half of them already in the first one, the rest new
const far = Array.from({ length: 150 }, (_, i) => (i % 2 ? near[1 + (i % 50)] : t(`f${i}`, `F${i % 40}`)));

const first = drawMix(seed, near, far, near.map((x) => x.videoId));
const second = drawMix(seed, near, far, first.map((x) => x.videoId));
check('the seed comes first', first[0] === seed && second[0] === seed);
check('50 tracks, none twice', first.length === 50 && new Set(first.map((x) => x.videoId)).size === 50);
const common = second.filter((x) => first.includes(x)).length - 1;
check('two draws in a row differ a lot', common < 30, `${common} songs in common out of 49`);
const fromNear = first.filter((x) => near.includes(x)).length - 1;
check('still close: part of it comes from the seed\'s own radio', fromNear >= 10, `${fromNear} of 49`);
const per = new Map();
for (const x of first) per.set(x.artist, (per.get(x.artist) ?? 0) + 1);
check(`at most ${MAX_PER_ARTIST} songs by one artist (the seed's band included)`, Math.max(...per.values()) <= MAX_PER_ARTIST, JSON.stringify([...per].sort((a, b) => b[1] - a[1]).slice(0, 3)));
const small = drawMix(seed, [seed, t('x1', 'Solo'), t('x2', 'Solo'), t('x3', 'Solo'), t('x4', 'Solo'), t('x5', 'Solo')], [], []);
check('a small pool: the artist limit gives way rather than a short list', small.length === 6, String(small.length));
check('tracks without videoId are left out', drawMix(seed, [seed, { videoId: null, artist: 'Z' }, t('ok', 'Y')], [], []).length === 2);

console.log(`\n[mix] ${count - failed}/${count} checks passed`);
process.exit(failed ? 1 : 0);
