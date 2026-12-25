// What must survive an accident: a damaged database (the copies take over, the damaged one is
// kept), a database that cannot be opened at all, the window's place, a page that is not ours.
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { cleanup, createSuite, launch, music, npTitle, secondInstance, sleep, tempDir, until } from './harness.mjs';

const t = createSuite('recovery');
const profile = tempDir('chud-recovery-');
const file = join(profile, 'chud.db');
const copies = join(profile, 'backups');
let app, win;
const start = async (...args) => ({ app, win } = await launch(profile, args));
const lists = async () => (await win.evaluate(() => window.chud.playlists.list())).map((p) => p.name).sort().join();
const kept = () => readdirSync(profile).filter((f) => /^chud\.db\.damaged-[\dTZ-]+$/.test(f));
const log = () => readFileSync(join(profile, 'logs', 'chud.log'), 'utf8');
/** The header and the first pages overwritten: "file is not a database". */
const damage = () => {
  for (const f of ['-wal', '-shm']) rmSync(file + f, { force: true });
  const b = readFileSync(file);
  b.fill('damaged ', 0, 8192);
  writeFileSync(file, b);
  return b;
};

try {
  await start(join(music, '01 - Minuit Chrome.mp3'));
  await win.evaluate(async () => {
    const tracks = await window.chud.media.probe([]);
    await window.chud.playlists.create('Un', tracks);
    await window.chud.playlists.create('Deux', tracks);
    await window.chud.settings.set({ volume: 0.4 });
  });
  await sleep(600);
  await app.close();

  // ── the weekly copies (3 minutes after the start in real use)
  process.env.CHUD_BACKUP_MS = '300';
  await start();
  t.check('a copy of the database is made', await until(() => existsSync(join(copies, 'chud-weekly.db'))), readdirSync(copies).join());
  await app.close();
  const first = statSync(join(copies, 'chud-weekly.db')).mtimeMs;
  await start();
  await sleep(1200);
  t.check('…not again before a week', statSync(join(copies, 'chud-weekly.db')).mtimeMs === first && !existsSync(join(copies, 'chud-weekly-before.db')));
  await app.close();
  const old = new Date(Date.now() - 8 * 24 * 3600 * 1000);
  utimesSync(join(copies, 'chud-weekly.db'), old, old);
  await start();
  t.check('…a week later: made anew, the one before is kept', await until(() => existsSync(join(copies, 'chud-weekly-before.db')) && statSync(join(copies, 'chud-weekly.db')).mtimeMs > first), readdirSync(copies).join());

  // ── its place and size
  const size = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getSize().join('x'));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1100, 720));
  const wanted = await size();
  await sleep(800);
  await win.evaluate(() => window.chud.window.mini(true));
  await sleep(800);
  const small = await size();
  process.kill(await app.evaluate(() => process.pid)); // cut off while the mini player is shown
  await sleep(1500);
  await start();
  t.check('closed by force in the mini player: the window comes back in its own size', small !== wanted && (await size()) === wanted, `${wanted}, mini ${small}, then ${await size()}`);
  await app.close();
  await start();
  t.check('…and does not drift from one start to the next', (await size()) === wanted, await size());

  // ── a page that is not the interface gets nothing, even with the same bridge
  const refused = await app.evaluate(async ({ app: a, BrowserWindow }) => {
    const preload = process.getBuiltinModule('node:path').join(a.getAppPath(), a.isPackaged ? 'out/preload/index.js' : '../preload/index.js');
    const w = new BrowserWindow({ show: false, webPreferences: { preload, sandbox: true, contextIsolation: true } });
    try {
      await w.loadURL('data:text/html,other');
      return await w.webContents.executeJavaScript('window.chud ? window.chud.settings.get().then(() => "answered", (e) => String(e.message)) : "no bridge"');
    } finally {
      w.destroy();
    }
  });
  t.check('another page asking the main process: refused', /not allowed/.test(refused), refused);

  // ── a file given as an address (file managers of Linux desktops)
  await secondInstance(profile, pathToFileURL(join(music, 'Fractale.flac')).href);
  t.check('a file:// address opens the file', await until(async () => (await npTitle(win)) === 'Fractale' || (await win.locator('.tl-row:has-text("Fractale")').count()) === 1), await npTitle(win));
  await app.close();

  // ── the database is damaged
  const bytes = damage();
  await start();
  t.check('a damaged database: the last copy takes over, playlists included', (await lists()) === 'Deux,Un', await lists());
  t.check('…settings too', (await win.evaluate(() => window.chud.settings.get())).volume === 0.4);
  t.check('…the damaged one is kept as it was', kept().length === 1 && readFileSync(join(profile, kept()[0])).equals(bytes), kept().join());
  t.check('…it is in the log', /database damaged/.test(log()) && /database replaced by the copy/.test(log()));
  await win.evaluate(() => window.chud.playlists.create('Trois', []));
  await app.close();
  await start();
  t.check('…and everything goes on from there', (await lists()) === 'Deux,Trois,Un' && kept().length === 1, await lists());
  await app.close();

  // the last copy is damaged too: the one before serves
  writeFileSync(join(copies, 'chud-weekly.db'), 'not a database at all');
  damage();
  await start();
  t.check('the last copy is damaged as well: the one before takes over', (await lists()) === 'Deux,Un', await lists());
  await app.close();

  // no copy at all: an empty library, the app works
  renameSync(copies, join(profile, 'elsewhere'));
  damage();
  await start();
  t.check('no copy left: starts with an empty library', (await lists()) === '' && (await win.locator('.playerbar').count()) === 1);
  t.check('…the three damaged ones are all kept', kept().length === 3, kept().join());
  await app.close();

  // ── it cannot be opened at all (another program holds it): said, then over
  const holder = new DatabaseSync(file);
  holder.exec('PRAGMA locking_mode = EXCLUSIVE; BEGIN EXCLUSIVE');
  const code = await Promise.race([secondInstance(profile), sleep(20_000).then(() => 'still there')]);
  t.check('a start that fails ends by itself: the next one is not kept from starting', code === 1, `exit code ${code}`);
  t.check('…the reason is in the log', /cannot start: /.test(log()));
  t.check('…and nothing was put aside: it is not damaged', kept().length === 3, kept().join());
  holder.close();
  await start();
  t.check('…and works again once the cause is gone', (await win.locator('.playerbar').count()) === 1);
} catch (e) {
  t.check('no unexpected error', false, e.stack ?? String(e));
} finally {
  await app?.close().catch(() => {});
  cleanup(profile);
}
process.exit(t.finish() ? 1 : 0);
