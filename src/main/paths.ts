import { app } from 'electron';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';

// User data (database, settings, backups) lives in the OS profile — never in the install folder,
// so updates and uninstalls cannot touch it. Caches go to the OS cache location.

export function userDataDir(): string {
  return app.getPath('userData'); // %APPDATA%\Chud Music  |  ~/.config/Chud Music
}

/** Where it is in the cache, there or not. */
export function cachePath(...sub: string[]): string {
  const base = process.env.CHUD_USER_DATA
    ? join(process.env.CHUD_USER_DATA, 'Cache') // isolated test profile
    : process.platform === 'win32'
      ? join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'Chud Music', 'Cache')
      : join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'chud-music');
  return join(base, ...sub);
}

/** A folder of the cache, made when it is not there. */
export function cacheDir(...sub: string[]): string {
  const dir = cachePath(...sub);
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** Pictures chosen for playlists. */
export function playlistCoversDir(): string {
  const dir = join(userDataDir(), 'playlist-covers');
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** The country set in the system ("FR"). */
export const systemCountry = (): string => (process.env.CHUD_COUNTRY || app.getLocaleCountryCode() || 'US').toUpperCase();

export function backupsDir(): string {
  const dir = join(userDataDir(), 'backups');
  mkdirSync(dir, { recursive: true });
  return dir;
}
