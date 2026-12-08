import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { log } from './log';

// AppImage and tar.gz: no package installs their desktop entry, so the window (Wayland app_id
// "chud-music") matches no launcher: generic (yellow Wayland) icon in the taskbar, and a pinned
// icon that does not stick. The entry and its icon are written to ~/.local/share at each start
// (the AppImage may have moved or been updated), unless the rpm/deb one is installed.

/** Quoted for the Exec key of a desktop entry (spec: \ " ` $ escaped inside quotes, % doubled). */
export const execArg = (path: string) => `"${path.replace(/[\\"`$]/g, '\\$&').replace(/%/g, '%%')}"`;

/** A launcher for this app made by something else (AppImage manager, install script): it gets the
 *  window's class, so KDE ties the window and its pinned icon to it. null when it is not ours. */
export function adoptEntry(text: string): string | null {
  if (!/^Name=Chud Music\s*$/m.test(text) || !/^Exec=.*chud/im.test(text)) return null;
  if (/^StartupWMClass=/m.test(text)) return text.replace(/^StartupWMClass=.*$/m, 'StartupWMClass=chud-music');
  return text.replace(/^\[Desktop Entry\][^\n]*\n/m, '$&StartupWMClass=chud-music\n');
}

export function integrateDesktop(): void {
  if (process.platform !== 'linux') return;
  const appImage = process.env.APPIMAGE;
  if (['/usr/share/applications', '/usr/local/share/applications'].some((d) => existsSync(join(d, 'chud-music.desktop')))) return;
  const data = process.env.XDG_DATA_HOME || join(homedir(), '.local/share');
  try {
    const appsDir = join(data, 'applications');
    // already pinned from that launcher: patch it rather than add a second "Chud Music" beside it
    let adopted = false;
    for (const f of existsSync(appsDir) ? readdirSync(appsDir) : []) {
      if (!f.endsWith('.desktop') || f === 'chud-music.desktop') continue;
      const text = readFileSync(join(appsDir, f), 'utf8');
      const next = adoptEntry(text);
      if (next === null) continue;
      adopted = true;
      if (next !== text) writeFileSync(join(appsDir, f), next);
    }
    if (adopted) return rmSync(join(appsDir, 'chud-music.desktop'), { force: true });
    const iconDir = join(data, 'icons/hicolor/256x256/apps');
    mkdirSync(iconDir, { recursive: true });
    copyFileSync(join(process.resourcesPath, 'icon.png'), join(iconDir, 'chud-music.png'));
    const entry = [
      '[Desktop Entry]',
      'Type=Application',
      'Name=Chud Music',
      // the AppImage cannot hold the setuid sandbox helper (its own entry passes the same flag)
      `Exec=${execArg(appImage ?? process.execPath)}${appImage ? ' --no-sandbox' : ''} %U`,
      'Icon=chud-music',
      'StartupWMClass=chud-music',
      'Terminal=false',
      'Categories=AudioVideo;Audio;Player;',
      '',
    ].join('\n');
    mkdirSync(appsDir, { recursive: true });
    const file = join(appsDir, 'chud-music.desktop');
    if (!existsSync(file) || readFileSync(file, 'utf8') !== entry) writeFileSync(file, entry);
  } catch (e) {
    log('warn', 'main', `desktop entry not written: ${(e as Error).message}`);
  }
}
