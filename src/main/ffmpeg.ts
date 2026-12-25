import { app } from 'electron';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync } from 'node:fs';
import { constants, setPriority } from 'node:os';
import { join } from 'node:path';

// Packaged: the LGPL build shipped next to the app. In development: the same build once
// built (scripts/build-ffmpeg.sh), so tests exercise what ships; otherwise whatever is in PATH.
export function ffmpegPath(): string {
  const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  const bundled = app.isPackaged ? join(process.resourcesPath, 'ffmpeg', exe) : join(__dirname, '../../build/vendor', process.platform === 'win32' ? 'ffmpeg' : 'ffmpeg-linux', exe);
  return existsSync(bundled) ? bundled : 'ffmpeg';
}

const running = new Set<ChildProcessWithoutNullStreams>();

/**
 * Starts FFmpeg. It never outlives the app: Windows would let it go on converting for nobody.
 * `quietly`: nobody waits for it, the rest of the computer goes first.
 */
export function startFfmpeg(args: string[], quietly = false): ChildProcessWithoutNullStreams {
  const p = spawn(ffmpegPath(), args, { windowsHide: true });
  if (quietly && p.pid) {
    try {
      setPriority(p.pid, constants.priority.PRIORITY_BELOW_NORMAL);
    } catch { /* already over */ }
  }
  running.add(p);
  p.once('close', () => running.delete(p));
  p.once('error', () => running.delete(p));
  return p;
}

export function stopFfmpeg(): void {
  for (const p of running) p.kill();
}
