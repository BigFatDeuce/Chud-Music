// What is asked to the lyrics database (src/shared/lyrics-query.ts), without the app.
//   node tests/unit/lyrics-query.mjs
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'chud-lyrics-'));
const file = join(dir, 'lyrics-query.mjs');
writeFileSync(file, stripTypeScriptTypes(readFileSync(new URL('../../src/shared/lyrics-query.ts', import.meta.url), 'utf8')));
const { cleanQuery, creditedArtist } = await import(pathToFileURL(file).href);
rmSync(dir, { recursive: true, force: true });

let failed = 0;
let count = 0;
const eq = (label, got, want) => {
  count++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : ` — ${JSON.stringify(got)} instead of ${JSON.stringify(want)}`}`);
};
const ask = (title, artist = 'Band') => {
  const q = cleanQuery({ title, artist, album: null, durationSec: null });
  return [q.title, q.artist];
};

// words that only contain "ft", "feat": left alone
for (const title of ['Lift Me Up', 'Soft Parade', 'Defeat the Night', 'Left Outside Alone', 'Shift Work (Remix)', 'Gift of Love', 'Ft. Worth Blues', 'Audiology (Audiophile Mix)'])
  eq(`"${title}" is kept whole`, ask(title), [title, 'Band']);

// the noise that must go
eq('"feat." in brackets', ask('Song (feat. Someone)'), ['Song', 'Band']);
eq('"ft." in square brackets', ask('Song [ft. Someone] '), ['Song', 'Band']);
eq('"feat.Someone" without a space', ask('Song (feat.Someone)'), ['Song', 'Band']);
eq('"feat." without brackets', ask('Song feat. Someone & Other'), ['Song', 'Band']);
eq('"ft Someone" without a dot', ask('Song ft Someone'), ['Song', 'Band']);
eq('"featuring"', ask('Song Featuring Someone (Live)'), ['Song', 'Band']);
eq('"(Official Video)"', ask('Song (Official Video)'), ['Song', 'Band']);
eq('"[Lyrics]" and "(Remastered 2011)"', ask('Song [Lyrics] (Remastered 2011)'), ['Song', 'Band']);
eq('a title made of noise only stays as it is', ask('(Official Audio)'), ['(Official Audio)', 'Band']);

// artists
eq('" - Topic" channels', ask('Song', 'Some Band - Topic'), ['Song', 'Some Band']);
eq('several artists: the first one', ask('Song', 'First, Second & Third'), ['Song', 'First']);
eq('"A x B"', ask('Song', 'First x Second'), ['Song', 'First']);
eq('an artist whose name ends with X', ask('Song', 'Lil Nas X feat. Someone'), ['Song', 'Lil Nas X']);
eq('no artist', ask('Song', null), ['Song', null]);
eq('"Artist - Title" as the title', ask('Band - Song (Official Video)', 'Band - Topic'), ['Song', 'Band']);
eq('"Artist - Title" without a known artist', ask('Someone - Lift Me Up', null), ['Lift Me Up', 'Someone']);
eq('the artist as credited', [creditedArtist('Simon & Garfunkel - Topic'), creditedArtist(null)], ['Simon & Garfunkel', '']);

console.log(`\n[lyrics-query] ${count - failed}/${count} checks passed`);
process.exit(failed ? 1 : 0);
