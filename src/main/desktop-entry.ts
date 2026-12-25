// The text of a Linux launcher (desktop entry): the one the app writes for itself, and those made
// for it by something else. `sandboxed`: this very start runs in Chromium's sandbox, so the next
// ones can too. If not (the AppImage's start script found that the system does not allow it, or an
// older launcher asked for it), "--no-sandbox" stays: never taken out on a guess, or the app might
// no longer start. An update restarts the app without it, and the launcher follows.

/** Quoted for the Exec key: \ " ` $ escaped inside quotes, % doubled; then, as in any text of these files, \ doubled. */
export const execArg = (path: string) => `"${path.replace(/[\\"`$]/g, '\\$&').replace(/%/g, '%%').replace(/\\/g, '\\\\')}"`;

export const ownEntry = (program: string, sandboxed: boolean): string =>
  [
    '[Desktop Entry]',
    'Type=Application',
    'Name=Chud Music',
    `Exec=${execArg(program)}${sandboxed ? '' : ' --no-sandbox'} %U`,
    'Icon=chud-music',
    'StartupWMClass=chud-music',
    'Terminal=false',
    'Categories=AudioVideo;Audio;Player;',
    '',
  ].join('\n');

/**
 * A launcher for this app made by something else (AppImage manager, install script): it gets the
 * window's class, so KDE ties the window and its pinned icon to it, and loses the "--no-sandbox"
 * copied from the entry inside our AppImages before 1.5. null when it is not ours.
 */
export function adoptEntry(text: string, sandboxed: boolean): string | null {
  if (!/^Name=Chud Music\s*$/m.test(text) || !/^Exec=.*chud/im.test(text)) return null;
  const next = sandboxed ? text.replace(/^(Exec=.*?) --no-sandbox(?=\s|$)/gm, '$1') : text;
  if (/^StartupWMClass=/m.test(next)) return next.replace(/^StartupWMClass=.*$/m, 'StartupWMClass=chud-music');
  return next.replace(/^\[Desktop Entry\][^\n]*\n/m, '$&StartupWMClass=chud-music\n');
}
