import type { Dirent } from 'node:fs';
import { readlink, realpath, stat } from 'node:fs/promises';
import { sep } from 'node:path';

// Folder entries that are neither a plain file nor a plain folder for the system: symbolic links,
// Windows junctions, files kept in the cloud or deduplicated by a server. What they lead to is what
// counts. A linked folder is walked once, and never when it leads back to what is walked already.
// Only node: modules: tests/unit/folders.mjs loads this file as it is.

export type Kind = 'dir' | 'file' | 'other';
/** What readdir or lstat says of it. */
export type Entry = Pick<Dirent, 'isDirectory' | 'isFile' | 'isSymbolicLink'>;
export type Follower = (path: string, e: Entry) => Promise<Kind>;

const under = (p: string, dir: string) => p === dir || p.startsWith(dir.endsWith(sep) ? dir : dir + sep);

/** For one walk through `roots`: tells what an entry is. Rejects when a link leads nowhere (for now). */
export function linkFollower(roots: string[]): Follower {
  let walked: Promise<string[]> | null = null;
  return async (path, e) => {
    if (e.isDirectory()) return 'dir';
    if (e.isFile()) return 'file';
    if (!e.isSymbolicLink()) return 'other';
    const st = await stat(path);
    if (!st.isDirectory()) return st.isFile() ? 'file' : 'other';
    // not a link to somewhere else (a cloud folder, a mounted volume): what it holds is in its place
    if (!(await readlink(path).catch(() => null))) return 'dir';
    const real = await realpath(path);
    const done = await (walked ??= Promise.all(roots.map((r) => realpath(r).catch(() => r))));
    // inside what is walked, or a folder that holds it: the same files would be found again
    if (done.some((d) => under(real, d) || under(d, real))) return 'other';
    done.push(real);
    return 'dir';
  };
}
