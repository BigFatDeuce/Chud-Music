// Loads one TypeScript file of the app without the app: types taken out, its own imports followed
// ("@shared/…" and "./…"), packages taken from node_modules, the rest (node:…) left to Node. For
// files that do not need Electron.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export async function load(file) {
  const dir = mkdtempSync(join(tmpdir(), 'chud-unit-'));
  const names = new Map();
  const put = (path) => {
    if (names.has(path)) return names.get(path);
    const name = `./m${names.size}.mjs`;
    names.set(path, name);
    const js = stripTypeScriptTypes(readFileSync(path, 'utf8')).replace(/(from\s+)'(@shared|\.{1,2})\/([^']+)'/g, (_, from, where, rest) => {
      const target = where === '@shared' ? join(root, 'src/shared', rest) : resolve(dirname(path), where, rest);
      return `${from}'${put(existsSync(`${target}.ts`) ? `${target}.ts` : join(target, 'index.ts'))}'`;
    }).replace(/(from\s+)'(?!node:|\.)([^']+)'/g, (_, from, name) => `${from}'${import.meta.resolve(name)}'`);
    writeFileSync(join(dir, name), js);
    return name;
  };
  try {
    return await import(pathToFileURL(join(dir, put(resolve(root, file)))).href);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** PASS / FAIL lines, then the count and the exit code. */
export function checks(suite) {
  let failed = 0;
  let count = 0;
  return {
    check(label, ok, detail = '') {
      count++;
      if (!ok) failed++;
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
    },
    end() {
      console.log(`\n[${suite}] ${count - failed}/${count} checks passed`);
      process.exit(failed ? 1 : 0);
    },
  };
}
