// Files and folders handed to the app (src/main/launch-files.ts): paths and "file://" addresses on
// the command line, folders walked for music, links and junctions followed without ever going round
// in circles.
//   node tests/unit/folders.mjs
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checks, load } from './load.mjs';

const { check, end } = checks('folders');
const { audioPathsFromArgv, expandPaths } = await load('src/main/launch-files.ts');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const base = mkdtempSync(join(tmpdir(), 'chud folders é-'));
const music = join(base, 'music');
const other = join(base, 'elsewhere');
const put = (...p) => {
  const file = join(...p);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, 'x');
  return file;
};
// a junction on Windows (no administrator rights needed), a symbolic link elsewhere
const link = (target, path) => symlinkSync(target, path, 'junction');

try {
  const song = put(music, 'My Band', '01 été #1 100%.mp3');
  put(music, 'My Band', '02 b.flac');
  put(music, 'My Band', 'cover.jpg');
  put(other, 'Album', '01 far.mp3');
  put(other, 'Album', '02 far.mp3');

  // command line
  check('a path', same(audioPathsFromArgv(['app', song], base), [song]));
  check('a path relative to the folder it was typed in', same(audioPathsFromArgv(['app', relative(base, song)], base), [song]));
  check('a "file://" address, as Linux desktops send it', same(audioPathsFromArgv(['app', '--no-sandbox', pathToFileURL(song).href], base), [song]), JSON.stringify(audioPathsFromArgv(['app', pathToFileURL(song).href], base)));
  check('another address is not taken for a file', same(audioPathsFromArgv(['app', 'https://example.org/a.mp3'], base), []));
  check('a broken address is left out', same(audioPathsFromArgv(['app', 'file:///%E0%A4%A/a.mp3'], base), []));
  check('other files are left out', same(audioPathsFromArgv(['app', join(music, 'My Band', 'cover.jpg')], base), []));

  // folders
  const names = async (...paths) => (await expandPaths(paths)).map((p) => relative(base, p).split(sep).join('/'));
  check('a folder: its music, in order', same(await names(music), ['music/My Band/01 été #1 100%.mp3', 'music/My Band/02 b.flac']));
  link(other, join(music, 'Linked'));
  check('a linked folder is walked', same(await names(music), ['music/Linked/Album/01 far.mp3', 'music/Linked/Album/02 far.mp3', 'music/My Band/01 été #1 100%.mp3', 'music/My Band/02 b.flac']), JSON.stringify(await names(music)));
  link(music, join(other, 'Back'));
  link(base, join(music, 'Up'));
  link(join(music, 'My Band'), join(music, 'Same'));
  link(join(other, 'Album'), join(music, 'Twice'));
  const all = await Promise.race([names(music), new Promise((r) => setTimeout(() => r(['endless']), 10_000))]);
  check('links that lead back: no circle, no file twice', all.length === 4 && new Set(all.map((p) => p.split('/').pop())).size === 4, JSON.stringify(all));
  link(join(base, 'gone'), join(music, 'Dead'));
  check('a link that leads nowhere is left out', (await names(music)).length === 4);
  check('several folders dropped together', (await names(join(music, 'My Band'), other)).length >= 4, JSON.stringify(await names(join(music, 'My Band'), other)));
} finally {
  // the links go first, one by one: never through them
  for (const l of [join(music, 'Linked'), join(other, 'Back'), join(music, 'Up'), join(music, 'Same'), join(music, 'Twice'), join(music, 'Dead')]) rmSync(l, { force: true });
  rmSync(base, { recursive: true, force: true });
}
end();
