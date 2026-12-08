// Video files: an H.264 MKV shows its picture in the clip tab, following the sound (position and
// pause); an XviD AVI (picture Chromium cannot decode) still plays its sound through FFmpeg and
// shows the cover / tape instead.
//   node tests/e2e/video.mjs
import { join } from 'node:path';
import { cleanup, createSuite, elapsed, launch, npTitle, root, shots, sleep, tempDir } from './harness.mjs';

const t = createSuite('video');
const profile = tempDir('chud-video-');
const v = (n) => join(root, 'tests/fixtures/video', n);
let app;
let win;
try {
  ({ app, win } = await launch(profile, [v('Mire H264.mkv'), v('Mire XviD.avi')]));
  for (let i = 0; i < 40 && !((await npTitle(win).catch(() => '')) === 'Mire H264' && (await elapsed(win)) >= 1); i++) await sleep(250);
  t.check('a .mkv opened from the system plays', (await npTitle(win)) === 'Mire H264' && (await elapsed(win)) >= 1, `${await npTitle(win)} t=${await elapsed(win)}s`);
  await win.locator('.bar-tab-btn[aria-label="Ouvrir le clip vidéo"]').click();
  await sleep(1500);
  const pic = () => win.evaluate(() => {
    const e = document.querySelector('.clip-stage video.clip-video');
    return e && { w: e.videoWidth, t: e.currentTime, paused: e.paused, muted: e.muted };
  });
  const p1 = await pic();
  t.check('clip tab: the file\'s own picture, muted', !!p1 && p1.w === 320 && p1.muted && !p1.paused, JSON.stringify(p1));
  const engineAt = await elapsed(win);
  t.check('…at the position of the sound', !!p1 && Math.abs(p1.t - engineAt) < 1.5, `picture ${p1?.t.toFixed(1)}s, sound ${engineAt}s`);
  await win.screenshot({ path: join(shots, 'video-mkv.png') });
  await win.locator('.play-btn').click();
  await sleep(700);
  t.check('…pauses with the music', (await pic())?.paused === true);
  await win.locator('.play-btn').click();

  // the AVI: no picture for Chromium; sound through FFmpeg, the stage shows the cover or the tape
  await win.locator('.transport-buttons button[aria-label="Suivant"]').click();
  await sleep(4000);
  t.check('an XviD .avi plays its sound (FFmpeg)', (await npTitle(win)) === 'Mire XviD' && (await elapsed(win)) >= 1, `${await npTitle(win)} t=${await elapsed(win)}s`);
  t.check('…and the stage falls back to the cover or the tape', (await win.locator('.clip-stage video.clip-video').count()) === 0 && (await win.locator('.clip-stage .clip-vhs, .clip-stage .clip-art').count()) >= 1);
  await win.screenshot({ path: join(shots, 'video-avi.png') });
} catch (e) {
  t.check('test run', false, e.message.split('\n')[0]);
} finally {
  await app?.close().catch(() => {});
  cleanup(profile);
  process.exit(t.finish() ? 1 : 0);
}
