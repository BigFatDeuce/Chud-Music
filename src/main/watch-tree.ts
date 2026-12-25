import { watch, type FSWatcher } from 'node:fs';
import { lstat, readdir } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { linkFollower, type Follower } from './follow-links';

// Linux has no watch for a whole tree. Node's own `recursive` option makes up for it with a watch
// per file, all set up at once: the app waits meanwhile, and a large library goes over the limit of
// the system. Here: one watch per folder, set up little by little.
// Only node: modules: tests/unit/watch-tree.mjs loads this file as it is.

export interface TreeWatch {
  close(): void;
  /** Everything there at the start is watched (never rejects). */
  ready: Promise<void>;
  /** Folders watched at the moment. */
  readonly size: number;
}

/** Not a problem of the watch: a folder in there went away, or may not be read. */
const SKIP = new Set(['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'ELOOP']);

/**
 * `onChange`: a file or a folder that came, went or changed. `onError`: nothing is watched any more
 * (the system allows no more watches…).
 */
export function watchTree(root: string, onChange: (path: string) => void, onError: (e: NodeJS.ErrnoException) => void): TreeWatch {
  const watches = new Map<string, FSWatcher>();
  let closed = false;

  const close = () => {
    closed = true;
    for (const w of watches.values()) w.close();
    watches.clear();
  };
  const fail = (e: NodeJS.ErrnoException) => {
    if (closed) return;
    close();
    onError(e);
  };
  const failed = (dir: string, e: NodeJS.ErrnoException) => (dir !== root && SKIP.has(e.code ?? '') ? drop(dir) : fail(e));
  const drop = (dir: string) => {
    const inside = dir + sep;
    for (const [d, w] of watches) {
      if (d !== dir && !d.startsWith(inside)) continue;
      w.close();
      watches.delete(d);
    }
  };

  /** Watched before it is read: nothing that comes meanwhile is missed. */
  async function add(dir: string, kindOf: Follower): Promise<void> {
    if (closed || watches.has(dir)) return;
    try {
      const w = watch(dir, (event, name) => {
        if (name === null) return onChange(dir);
        const path = join(dir, name.toString());
        if (event === 'rename') renamed(path);
        onChange(path);
      });
      watches.set(dir, w);
      w.on('error', (e: NodeJS.ErrnoException) => failed(dir, e));
      for (const e of await readdir(dir, { withFileTypes: true })) {
        const path = join(dir, e.name);
        if (!closed && (await kindOf(path, e).catch(() => 'other')) === 'dir') await add(path, kindOf);
      }
    } catch (e) {
      failed(dir, e as NodeJS.ErrnoException);
    }
  }

  /** Something came or went under this name: a folder that was there is not the same any more. */
  function renamed(path: string): void {
    drop(path);
    const kindOf = linkFollower([root]);
    void lstat(path)
      .then(async (st) => ((await kindOf(path, st)) === 'dir' ? add(path, kindOf) : undefined))
      .catch(() => {
        /* gone */
      });
  }

  return { close, ready: Promise.resolve().then(() => add(root, linkFollower([root]))), get size() { return watches.size; } };
}
