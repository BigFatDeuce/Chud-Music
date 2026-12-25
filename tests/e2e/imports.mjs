// Playlists brought from elsewhere: M3U written by other players (their addresses, their old
// Windows letters, paths next to the list), files somebody else made, and our own back again.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cleanup, createSuite, launch, music, tempDir, waitScanIdle } from './harness.mjs';

const t = createSuite('imports');
const profile = tempDir('chud-imports-');
const dir = tempDir('chud-imports-files-');
const win1252 = (s) => Buffer.from(s, 'latin1');
let app, win;
/** Imports this file as if chosen in the dialog; the playlist it made. */
const bring = async (file) => {
  await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, file);
  const before = (await win.evaluate(() => window.chud.playlists.list())).map((p) => p.id);
  const error = await win.evaluate(() => window.chud.playlists.importFiles().then(() => null, (e) => e.message));
  const made = (await win.evaluate(() => window.chud.playlists.list())).filter((p) => !before.includes(p.id));
  return { error, made, lists: await Promise.all(made.map((p) => win.evaluate((id) => window.chud.playlists.get(id), p.id))) };
};
const say = (l) => l?.tracks.map((x) => `${x.title}${x.available ? '' : ' (missing)'}`).join(' | ');

try {
  mkdirSync(join(dir, 'Été'));
  copyFileSync(join(music, '01 - Minuit Chrome.mp3'), join(dir, 'Été', 'Minuit Chrome.mp3'));
  copyFileSync(join(music, 'Artiste Mystère - Sans Tags.mp3'), join(dir, 'Artiste Mystère - Sans Tags.mp3'));
  copyFileSync(join(music, 'Fractale.flac'), join(dir, '100% #1 fractale.flac'));
  ({ app, win } = await launch(profile));

  // ── Winamp, foobar2000…: old Windows letters, paths next to the list
  const sep = process.platform === 'win32' ? '\\' : '/';
  writeFileSync(join(dir, 'Été 98.m3u'), win1252(['#EXTM3U', '#EXTINF:40,Les Cassettes - Minuit Chrome', `Été${sep}Minuit Chrome.mp3`, '#EXTINF:25,Artiste Mystère - Sans Tags', 'Artiste Mystère - Sans Tags.mp3', ''].join('\r\n')));
  let r = await bring(join(dir, 'Été 98.m3u'));
  t.check('M3U with old Windows letters: every file found', r.lists[0]?.tracks.length === 2 && r.lists[0].tracks.every((x) => x.available), r.error ?? say(r.lists[0]));
  t.check('…its name is the file’s', r.made[0]?.name === 'Été 98', r.made[0]?.name);

  // ── VLC: addresses, titles, and links
  writeFileSync(join(dir, 'vlc.m3u8'), ['#EXTM3U', '#PLAYLIST:De VLC', '#EXTINF:45,Aurora Static - Fractale', '#EXTVLCOPT:network-caching=1000', pathToFileURL(join(dir, '100% #1 fractale.flac')).href, '#EXTINF:-1,Quelqu’un - Une vidéo', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', '#EXTINF:12,Plus là - Disparu', pathToFileURL(join(dir, 'disparu.mp3')).href, 'http://example.com/stream', ''].join('\n'));
  r = await bring(join(dir, 'vlc.m3u8'));
  const v = r.lists[0]?.tracks ?? [];
  t.check('M3U8 with file:// addresses: the file is found, with its own tags', v[0]?.available && v[0]?.title === 'Fractale', r.error ?? say(r.lists[0]));
  t.check('…a YouTube link stays playable, titled', v[1]?.videoId === 'dQw4w9WgXcQ' && v[1]?.title === 'Une vidéo' && v[1]?.artist === 'Quelqu’un', JSON.stringify(v[1]));
  t.check('…a file that is gone is kept, marked as missing', v[2] && !v[2].available && v[2].title === 'Disparu', JSON.stringify(v[2]));
  t.check('…and its name is the one it gives', r.made[0]?.name === 'De VLC', r.made[0]?.name);

  // ── a file already in the library is that library track
  await win.evaluate((p) => window.chud.library.addFolder(p), dir);
  await waitScanIdle(win);
  r = await bring(join(dir, 'vlc.m3u8'));
  const lib = await win.evaluate(() => window.chud.library.tracks());
  t.check('a file of the library: the same track, not a second one', lib.some((x) => x.id === r.lists[0].tracks[0].id) && lib.length === 3, `${lib.length} tracks`);

  // ── a JSON file somebody made by hand: nothing it says is taken for granted
  const odd = {
    format: 'chud-music-playlists', version: 1,
    playlists: [
      { name: 'Reçue', tracks: [
        { source: 'youtube', videoId: 'aaaaaaaaaaa', title: 'Bonne', artist: 'A', durationSec: 10, coverUrl: 'https://tracker.example/pixel.png' },
        { source: 'youtube', videoId: '../../x', title: 'Fausse' },
        { source: 'youtube', videoId: 'abcdefghijk', title: { html: 1 }, artist: 7, durationSec: 'long', coverUrl: 'https://lh3.googleusercontent.com/abc=w544-h544' },
        null, 12, { source: 'local' }, { source: 'autre' },
      ] },
      { name: 42, tracks: 'rien' },
      null,
    ],
  };
  writeFileSync(join(dir, 'odd.json'), JSON.stringify(odd));
  r = await bring(join(dir, 'odd.json'));
  const o = r.lists.find((l) => l.name === 'Reçue')?.tracks ?? [];
  t.check('JSON with odd contents: what is right is kept, the rest left out', !r.error && o.length === 2 && o[0].title === 'Bonne', r.error ?? JSON.stringify(o));
  t.check('…a picture from an unknown server is not loaded, YouTube’s is', o[0]?.coverUrl === null && /googleusercontent/.test(o[1]?.coverUrl ?? ''), `${o[0]?.coverUrl} / ${o[1]?.coverUrl}`);
  writeFileSync(join(dir, 'broken.json'), '{"format":');
  r = await bring(join(dir, 'broken.json'));
  t.check('a broken JSON file: said so, nothing made', !!r.error && !r.made.length, r.error);

  // ── ours: out and back in
  for (const ext of ['m3u8', 'json']) {
    const id = await win.evaluate(async () => window.chud.playlists.create('Aller-retour', await window.chud.library.tracks()));
    const file = join(dir, `aller.${ext}`);
    await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, file);
    await win.evaluate((i) => window.chud.playlists.exportOne(i), typeof id === 'object' ? id.id : id);
    t.check(`${ext}: written whole`, existsSync(file) && !existsSync(`${file}.part`) && readFileSync(file).length > 100);
    r = await bring(file);
    t.check(`…and read back: same name, same tracks`, r.made[0]?.name === 'Aller-retour' && r.lists[0].tracks.length === 3 && r.lists[0].tracks.every((x) => x.available && lib.some((y) => y.id === x.id)), r.error ?? say(r.lists[0]));
  }
} catch (e) {
  t.check('no unexpected error', false, e.stack ?? String(e));
} finally {
  await app?.close().catch(() => {});
  cleanup(profile, dir);
}
process.exit(t.finish() ? 1 : 0);
