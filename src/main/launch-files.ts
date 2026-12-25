import { readdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isAudioPath, MAX_OPENED } from '@shared/audio-formats';
import { locale } from '@shared/i18n';
import { linkFollower } from './follow-links';

// Files handed to us by Windows (double-click / "Open with") or by a second instance.
// They are queued until the UI says it is ready, so nothing is lost during startup.
// Nothing here touches the file system synchronously: a file on a slow or unreachable network
// share must never delay the window. Existence is checked later, in the background.

export function audioPathsFromArgv(argv: string[], cwd: string): string[] {
  return argv
    .slice(1)
    .filter((a) => !a.startsWith('-'))
    .map((a) => argToPath(a, cwd))
    .filter((p) => p !== null && isAudioPath(p)) as string[];
}

/** Linux desktops hand over addresses ("file:///home/me/My%20song.mp3") as well as paths. */
function argToPath(arg: string, cwd: string): string | null {
  if (!/^[a-z][a-z0-9+.-]+:\/\//i.test(arg)) return resolve(cwd, arg);
  try {
    return fileURLToPath(arg);
  } catch {
    return null; // another kind of address, or a file of another machine
  }
}

/** Audio files stay as they are (not even stat'ed); folders are walked for audio files, up to MAX_OPENED. */
export async function expandPaths(paths: string[]): Promise<string[]> {
  const out: string[] = [];
  const collator = new Intl.Collator(locale(), { numeric: true, sensitivity: 'base' });
  let kindOf = linkFollower([]);
  async function walk(dir: string): Promise<void> {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return; // unreadable folder: skip silently
    }
    entries.sort((a, b) => collator.compare(a.name, b.name));
    for (const e of entries) {
      if (out.length >= MAX_OPENED) return;
      const p = join(dir, e.name);
      const kind = await kindOf(p, e).catch(() => 'other');
      if (kind === 'dir') await walk(p);
      else if (kind === 'file' && isAudioPath(p)) out.push(p);
    }
  }
  for (const p of paths) {
    if (isAudioPath(p)) {
      out.push(p);
      continue;
    }
    const st = await stat(p).catch(() => null);
    if (!st?.isDirectory()) continue;
    kindOf = linkFollower([p]);
    await walk(p);
  }
  return out;
}

export class LaunchQueue {
  private pending: string[][] = [];
  private deliver: ((paths: string[]) => void) | null = null;

  push(paths: string[]): void {
    if (!paths.length) return;
    if (this.deliver) this.deliver(paths);
    else this.pending.push(paths);
  }

  /** Called once the renderer has subscribed; flushes everything received so far. */
  attach(deliver: (paths: string[]) => void): void {
    this.deliver = deliver;
    for (const batch of this.pending.splice(0)) deliver(batch);
  }

  detach(): void {
    this.deliver = null;
  }
}
