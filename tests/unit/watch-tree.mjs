// Watching a folder and everything in it with one watch per folder (src/main/watch-tree.ts, used on
// Linux), without the app.
//   node tests/unit/watch-tree.mjs
import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { checks, load } from './load.mjs';

const { check, end } = checks('watch-tree');
const { watchTree } = await load('src/main/watch-tree.ts');

const base = mkdtempSync(join(tmpdir(), 'chud-watch-'));
const music = join(base, 'music');
const other = join(base, 'elsewhere');
const put = (...p) => {
  mkdirSync(dirname(join(...p)), { recursive: true });
  writeFileSync(join(...p), 'x');
};
const until = async (ok, ms = 4000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 25))) if (ok()) return true;
  return ok();
};

let tree;
try {
  put(music, 'A', 'B', '0.mp3');
  put(other, 'far.mp3');
  const seen = new Set();
  const errors = [];
  tree = watchTree(music, (p) => seen.add(relative(music, p).split(sep).join('/')), (e) => errors.push(e));
  await tree.ready;
  check('one watch per folder, none per file', tree.size === 3, `${tree.size}`);

  put(music, 'A', 'B', '1.mp3');
  check('a new file deep down is told', await until(() => seen.has('A/B/1.mp3')));

  mkdirSync(join(music, 'C', 'D'), { recursive: true });
  check('new folders are watched too', await until(() => tree.size === 5), `${tree.size}`);
  put(music, 'C', 'D', '2.mp3');
  check('…and what comes in there is told', await until(() => seen.has('C/D/2.mp3')));

  if (process.platform !== 'win32') { // (Windows does not let a folder be renamed while one inside is watched)
    renameSync(join(music, 'C'), join(music, 'E'));
    check('a renamed folder: both names are told', await until(() => seen.has('C') && seen.has('E')));
    await until(() => tree.size === 5);
    put(music, 'E', 'D', '3.mp3');
    check('…and followed under its new name', (await until(() => seen.has('E/D/3.mp3'))) && !seen.has('C/D/3.mp3'), [...seen].join(' '));
  }

  rmSync(join(music, 'A'), { recursive: true });
  check('a deleted folder is let go', await until(() => tree.size === 3), `${tree.size}`);
  put(music, 'A', '4.mp3');
  await until(() => tree.size === 4);
  put(music, 'A', '5.mp3');
  check('one made again under the same name is watched again', await until(() => seen.has('A/5.mp3')), [...seen].join(' '));

  const before = tree.size;
  symlinkSync(music, join(music, 'Loop'), 'junction');
  symlinkSync(other, join(music, 'Linked'), 'junction');
  check('a linked folder is followed, a link back is not', (await until(() => tree.size > before)) && tree.size === before + 1, `${tree.size - before}`);
  put(other, 'new.mp3');
  check('…and what comes in there is told', await until(() => seen.has('Linked/new.mp3')), [...seen].join(' '));

  tree.close();
  seen.clear();
  put(music, 'A', '6.mp3');
  await new Promise((r) => setTimeout(r, 300));
  check('closed: nothing more is told', seen.size === 0 && tree.size === 0 && errors.length === 0, errors.map(String).join());

  const gone = [];
  tree = watchTree(join(base, 'nothing here'), () => {}, (e) => gone.push(e.code));
  await tree.ready;
  check('a folder that is not there: said, not thrown', gone.join() === 'ENOENT', gone.join());
} finally {
  tree?.close();
  for (const l of ['Loop', 'Linked']) rmSync(join(music, l), { force: true });
  rmSync(base, { recursive: true, force: true });
}
end();
