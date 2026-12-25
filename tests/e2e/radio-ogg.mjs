// Offline checks of stations that broadcast in Ogg (Opus, Vorbis, FLAC), served from this process
// as Icecast does: the headers on connection, then the audio at its own pace, new headers at each
// new song. These stations need their headers again to be read from the middle: going back in time,
// resuming after a pause, recording. Also: a station whose connection is cut is tuned in again, a
// silent one too, and a recording that cannot be written says so.
//   node tests/e2e/radio-ogg.mjs            every format
//   node tests/e2e/radio-ogg.mjs opus       only this one
//   node tests/e2e/radio-ogg.mjs cuts       only the connections cut, and the disk that fills up
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, createSuite, gotoNav, launch, root, shots, sleep, tempDir } from './harness.mjs';

process.env.CHUD_TEST_RADIO_SILENT_MS = '4000';
const t = createSuite('radio-ogg');
const profile = tempDir('chud-radio-ogg-');
const recDir = tempDir('chud-radio-ogg-rec-');
const file = (name) => readFileSync(join(root, 'tests/fixtures/radio', name));
const SONG = 40; // seconds, every one of them
const FORMATS = {
  opus: { type: 'audio/ogg', songs: [file('opus-1.ogg'), file('opus-2.ogg')] },
  vorbis: { type: 'application/ogg', songs: [file('vorbis-1.ogg')] },
  flac: { type: 'audio/ogg', songs: [file('flac-1.oga')] },
};
const wanted = process.argv.slice(2).filter((a) => FORMATS[a]);
const onlyCuts = process.argv[2] === 'cuts';
const formats = wanted.length ? wanted : onlyCuts ? ['flac'] : Object.keys(FORMATS);

/** What the station does: 'on', 'cut' (closes the connection), 'silent' (says nothing more). */
let mode = 'on';
let connections = 0;
const open = new Set();
const server = createServer((req, res) => {
  const f = FORMATS[req.url.slice(1)];
  if (!f) return res.writeHead(404).end();
  connections++;
  if (mode === 'refuse') return res.writeHead(503).end();
  res.writeHead(200, { 'Content-Type': f.type });
  const all = Buffer.concat(f.songs);
  const rate = all.length / (SONG * f.songs.length);
  let sent = 0;
  const from = Date.now();
  // 4 s at once, then at the pace of the music (by the clock: a timer runs late)
  const send = () => {
    for (let n = Math.round(rate * (4 + (Date.now() - from) / 1000)) - sent; n > 0; ) {
      const off = sent % all.length;
      const part = all.subarray(off, Math.min(all.length, off + n));
      res.write(part);
      n -= part.length;
      sent += part.length;
    }
  };
  send();
  const id = setInterval(() => {
    if (mode === 'cut') return res.destroy();
    if (mode === 'on') send();
  }, 100);
  open.add(res);
  res.on('close', () => {
    clearInterval(id);
    open.delete(res);
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const stations = formats.map((f) => {
  const { songs } = FORMATS[f];
  const bytes = songs.reduce((n, s) => n + s.length, 0);
  return { id: `test-${f}`, name: `Station ${f}`, url: `http://127.0.0.1:${port}/${f}`, favicon: null, tags: [], country: 'France', countryCode: 'FR', homepage: null, codec: 'OGG', bitrate: Math.round((bytes * 8) / 1000 / (SONG * songs.length)), votes: 1 };
});

let app, win;
const behind = async () => {
  const m = /^-(\d+):(\d+)$/.exec((await win.locator('.seek-row .time').first().innerText()).trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
};
const rwin = () => win.evaluate(() => window.chud.radio.window());
const playing = () => win.evaluate(() => document.querySelector('.play-btn')?.dataset.playing !== undefined);
const toasts = () => win.locator('.toast').allInnerTexts();
const waitFor = async (fn, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) if (await fn()) return true;
  return false;
};
const ffmpeg = process.platform === 'win32' ? join(root, 'build/vendor/ffmpeg/ffmpeg.exe') : join(root, 'build/vendor/ffmpeg-linux/ffmpeg');
/** The length of a recording once decoded (as FLAC, thrown away), and FFmpeg's complaints. */
const decode = (path) => {
  try {
    execFileSync(ffmpeg, ['-hide_banner', '-y', '-i', path, '-vn', '-c:a', 'flac', '-f', 'flac', join(recDir, 'decoded.tmp')], { stdio: ['ignore', 'ignore', 'pipe'] });
    const out = execFileSync(process.execPath, ['-e', `const b=require('fs').readFileSync(${JSON.stringify(join(recDir, 'decoded.tmp'))});const r=(b[18]<<12)|(b[19]<<4)|(b[20]>>4);let n=((b[21]&15)*2**32)+b.readUInt32BE(22);console.log(n/r||b.length)`], { encoding: 'utf8' });
    return Number(out);
  } catch (e) {
    return String(e.stderr ?? e).trim().split('\n').pop();
  } finally {
    rmSync(join(recDir, 'decoded.tmp'), { force: true });
  }
};

try {
  ({ app, win } = await launch(profile));
  await win.evaluate(([list, dir]) => Promise.all([window.chud.radio.setFavorites(list), window.chud.settings.set({ radioRecordDir: dir })]), [stations, recDir]);
  await win.reload();
  await win.waitForSelector('.playerbar');
  await gotoNav(win, 'Radio');
  await sleep(500);

  for (const f of onlyCuts ? [] : formats) {
    await win.locator(`.radio-row:has-text("Station ${f}") .radio-play`).click();
    const started = await waitFor(playing);
    // (less than 10 s behind counts as live: enough of it must be in memory)
    await waitFor(async () => ((w) => !!w && w.end - w.start >= 17)(await rwin()), 25000);
    t.check(`${f}: the station plays`, started && (await playing()), JSON.stringify(await rwin()));

    const { end } = await rwin();
    const box = await win.locator('.seek-row .slider').boundingBox();
    await win.mouse.click(box.x + box.width * 0.2, box.y + box.height / 2);
    const back = await waitFor(async () => (await playing()) && (await behind()) >= 5, 6000);
    await sleep(1200);
    const b1 = await behind();
    await sleep(2000);
    const b2 = await behind();
    t.check(`${f}: back in time, it plays on from there`, back && (await playing()) && Math.abs(b1 - end * 0.8) <= 3 && Math.abs(b2 - b1) <= 2, `${(end * 0.8).toFixed(1)} s asked, ${b1} s → ${b2} s behind`);

    await win.locator('.play-btn').click();
    await sleep(2500);
    await win.locator('.play-btn').click();
    const resumed = await waitFor(playing, 6000);
    await sleep(1500);
    t.check(`${f}: paused, then on from the same place`, resumed && (await playing()) && Math.abs((await behind()) - b2 - 2.5) <= 2.5, `${b2} s → ${await behind()} s behind`);

    await win.locator('.rec-btn').click();
    await sleep(4000);
    await win.locator('.rec-btn').click();
    await sleep(700);
    const rec = readdirSync(recDir).find((n) => n.startsWith(`Station ${f}`));
    const length = rec ? decode(join(recDir, rec)) : 'no file';
    t.check(`${f}: the recording can be read, about the time recorded`, typeof length === 'number' && length >= 2 && length <= 7, `${rec}: ${length} s`);
    t.check(`${f}: …and starts with the headers`, !!rec && readFileSync(join(recDir, rec)).subarray(0, 4).toString('latin1') === 'OggS');
  }

  if (!wanted.length) {
    // ── the connection is cut, comes back; then goes silent
    const name = `Station ${formats.at(-1)}`;
    if (onlyCuts) await win.locator('.radio-play').click();
    else await win.locator('.radio-live-btn').click(); // (what is in memory is played to its end first)
    await sleep(3500);
    let before = connections;
    mode = 'cut';
    await waitFor(() => !open.size, 3000);
    mode = 'on';
    const again = await waitFor(async () => connections > before && (await playing()), 12000);
    t.check('a station whose connection is cut is tuned in again', again && (await win.locator('.np-title').innerText()) === name, `${connections - before} connection(s)`);
    before = connections;
    mode = 'silent';
    const noticed = await waitFor(() => !open.size, 10000);
    mode = 'on';
    const back = await waitFor(async () => connections > before && (await playing()), 12000);
    t.check('a station that goes silent: its dead connection is closed, it is tuned in again', noticed && back, `${connections - before} connection(s)`);
    before = connections;
    mode = 'cut';
    await waitFor(() => !open.size, 3000);
    mode = 'refuse';
    const gaveUp = await waitFor(async () => (await toasts()).some((x) => x.includes(name)), 45000);
    t.check('a station that stays away: given up after a few tries, and said', gaveUp && connections - before >= 3 && connections - before <= 8, `${connections - before} tries; ${JSON.stringify(await toasts())}`);
    mode = 'on';
    await sleep(1500); // (the next one takes its place meanwhile)

    // ── a recording that cannot be written any more (disk full, folder gone)
    await win.locator(`.radio-row:has-text("${name}") .radio-play`).click();
    t.check('a station given up can be chosen again', await waitFor(playing));
    await app.evaluate(() => {
      const fs = process.getBuiltinModule('node:fs');
      const real = fs.createWriteStream;
      fs.createWriteStream = (...a) => {
        const s = real(...a);
        setTimeout(() => s.destroy(new Error('ENOSPC: no space left on device, write')), 1500);
        return s;
      };
    });
    const kept = readdirSync(recDir).length;
    await win.locator('.rec-btn').click();
    await sleep(800);
    const shown = (await win.locator('.rec-btn.recording').count()) === 1;
    const stopped = await waitFor(async () => (await win.locator('.rec-btn.recording').count()) === 0, 4000);
    t.check('a recording that cannot go on: the button says so, and a message', shown && stopped && (await toasts()).some((x) => /enregistrement/i.test(x)), JSON.stringify(await toasts()));
    t.check('…what was recorded before stays', readdirSync(recDir).length === kept + 1);
  }
} catch (e) {
  t.check('test run', false, e.message.split('\n')[0]);
  await win?.screenshot({ path: join(shots, 'radio-ogg-failure.png') }).catch(() => {});
} finally {
  await app?.close().catch(() => {});
  server.closeAllConnections?.();
  server.close();
  cleanup(profile, recDir);
  process.exit(t.finish() ? 1 : 0);
}
