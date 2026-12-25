// Runs the test suites several at a time: each one has its own profile and its own app. Those that
// measure time or sound, or need something there is only one of (the media keys), run after the
// others, one by one.
//   node tests/e2e/run.mjs                    every offline suite and the unit tests
//   node tests/e2e/run.mjs --jobs 3 clip eq   only these
//   node tests/e2e/run.mjs units              the unit tests
//   node tests/e2e/run.mjs --logs <folder>    keeps each suite's whole output there
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const TOGETHER = ['library', 'effects', 'manage', 'eq', 'layout', 'windows', 'i18n', 'tabs-clock', 'clip', 'extras', 'lists', 'swaps', 'machines', 'playlist-tools', 'covers-offline', 'settings-tools', 'smart-playlists', 'protocol', 'video', 'recovery', 'imports', 'link-stops', 'rest'];
const ALONE = ['smoke', 'visualizer', 'startscan', 'network', 'progress', 'features', 'radio-shift', 'radio-ogg', 'stability', 'optim', 'playback', 'slow', 'startup'];

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i < 0 ? null : args.splice(i, 2)[1];
};
const jobs = Number(option('--jobs')) || Math.max(1, Math.min(3, Math.floor(availableParallelism() / 2)));
const logs = option('--logs');
if (logs) mkdirSync(logs, { recursive: true });

const unit = readdirSync(join(root, 'tests/unit')).filter((f) => f.endsWith('.mjs') && f !== 'load.mjs').map((f) => `unit/${f.slice(0, -4)}`);
const fileOf = (name) => join(root, 'tests', name.startsWith('unit/') ? `${name}.mjs` : `e2e/${name}.mjs`);
const wanted = args.length ? args.flatMap((a) => (a === 'units' ? unit : [a])) : [...unit, ...TOGETHER, ...ALONE];
const missing = wanted.filter((n) => !existsSync(fileOf(n)));
if (missing.length) throw new Error(`no such suite: ${missing.join(', ')}`);

const failed = [];
function run(name) {
  return new Promise((done) => {
    const t0 = Date.now();
    let out = '';
    const p = spawn(process.execPath, [fileOf(name)], { cwd: root, env: process.env });
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => {
      const fails = out.split('\n').filter((l) => l.startsWith('FAIL'));
      const passes = (out.match(/^PASS/gm) ?? []).length;
      if (logs) writeFileSync(join(logs, `${name.replace('/', '-')}.log`), out);
      const ok = code === 0 && !fails.length;
      if (!ok) failed.push(name);
      console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name.padEnd(22)} ${String(passes).padStart(3)} passed  ${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s${ok ? '' : `\n${fails.join('\n') || out.trim().split('\n').slice(-12).join('\n')}`}`);
      done();
    });
  });
}
async function pool(names, size) {
  const queue = [...names];
  await Promise.all(Array.from({ length: Math.min(size, queue.length) }, async () => {
    while (queue.length) await run(queue.shift());
  }));
}

const t0 = Date.now();
await pool(wanted.filter((n) => !ALONE.includes(n)), jobs);
await pool(wanted.filter((n) => ALONE.includes(n)), 1);
console.log(`\n${wanted.length - failed.length}/${wanted.length} suites passed in ${Math.round((Date.now() - t0) / 1000)} s${failed.length ? ` — failed: ${failed.join(', ')}` : ''}`);
process.exit(failed.length ? 1 : 0);
