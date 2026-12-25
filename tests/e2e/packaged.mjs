// A copy of the packaged app that Playwright can drive: the one we ship refuses --inspect
// (electron-builder.config.cjs, electronFuses). Nothing else differs. Prints the program's path:
//   CHUD_EXE="$(node tests/e2e/packaged.mjs dist/win-unpacked <folder>)" node tests/e2e/smoke.mjs
import { flipFuses, FuseV1Options, FuseVersion } from '@electron/fuses';
import { cpSync, existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [from, to] = process.argv.slice(2).map((p) => resolve(p));
if (!from || !to) throw new Error('usage: packaged.mjs <packaged app> <new folder>');
const name = ['Chud Music.exe', 'chud-music'].find((n) => existsSync(join(from, n)));
if (!name) throw new Error(`no packaged app in ${from}`);
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true, verbatimSymlinks: true });
await flipFuses(join(to, name), { version: FuseVersion.V1, [FuseV1Options.EnableNodeCliInspectArguments]: true });
console.log(join(to, name));
