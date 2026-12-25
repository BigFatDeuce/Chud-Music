// The Linux launchers (src/main/desktop-entry.ts): the app's own, and those of AppImage managers.
//   node tests/unit/desktop-entry.mjs
import { checks, load } from './load.mjs';

const { check, end } = checks('desktop-entry');
const { adoptEntry, execArg, ownEntry } = await load('src/main/desktop-entry.ts');
const exec = (text) => /^Exec=(.*)$/m.exec(text)?.[1];

check('a path is quoted, its special characters escaped', execArg('/a b/$x`y"z\\100%.AppImage') === '"/a b/\\\\$x\\\\`y\\\\"z\\\\\\\\100%%.AppImage"', execArg('/a b/$x`y"z\\100%.AppImage'));
check('own launcher: the program and the files given to it', exec(ownEntry('/home/me/Chud Music.AppImage', true)) === '"/home/me/Chud Music.AppImage" %U');
check('…without the sandbox only when this start had none', exec(ownEntry('/home/me/Chud.AppImage', false)) === '"/home/me/Chud.AppImage" --no-sandbox %U');
check('…tied to the window', /^StartupWMClass=chud-music$/m.test(ownEntry('/x', true)) && /^Icon=chud-music$/m.test(ownEntry('/x', true)));

const managed = '[Desktop Entry]\nType=Application\nName=Chud Music\nExec=/home/me/AppImages/chud_music.appimage --no-sandbox %U\nIcon=/home/me/icons/chud.png\n\n[Desktop Action remove]\nName=Remove\nExec=manager --remove chud_music\n';
const adopted = adoptEntry(managed, true);
check('a manager\'s launcher: tied to the window, the rest kept', adopted.startsWith('[Desktop Entry]\nStartupWMClass=chud-music\nType=Application\n') && adopted.includes('Icon=/home/me/icons/chud.png') && adopted.includes('Exec=manager --remove chud_music'));
check('…its old "--no-sandbox" goes when this start did without', exec(adopted) === '/home/me/AppImages/chud_music.appimage %U', exec(adopted));
check('…and stays when this start needed it', exec(adoptEntry(managed, false)) === '/home/me/AppImages/chud_music.appimage --no-sandbox %U');
check('…done once: nothing to change the next time', adoptEntry(adopted, true) === adopted);
check('a window class that was there is replaced', /^StartupWMClass=chud-music$/m.test(adoptEntry(managed.replace('Type=', 'StartupWMClass=Chud Music\nType='), true)));
check('the launcher of another app is not ours', adoptEntry('[Desktop Entry]\nName=Chud Image\nExec=/opt/chud-image %U\n', true) === null && adoptEntry('[Desktop Entry]\nName=Chud Music\nExec=/opt/other %U\n', true) === null);
end();
