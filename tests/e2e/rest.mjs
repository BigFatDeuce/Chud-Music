// An open player that plays nothing costs nothing: the audio graph rests a while after a pause and
// comes back with anything that needs it, and nothing asks for frames. The small spectrum stops while
// a narrow window hides it, and draws again once the window is wide.
import { cleanup, createSuite, gotoNav, launch, music, sleep, tempDir, until, waitScanIdle } from './harness.mjs';

const t = createSuite('rest');
const profile = tempDir('chud-rest-');
let app, win;
const graph = () => win.evaluate(() => window.chudTest.engine.local.chainState.graph);
const press = (label) => win.locator(`.transport button[aria-label="${label}"]`).click();
/** The loudest band heard over half a second (0: silence). */
const heard = () => win.evaluate(async () => {
  const a = window.chudTest.engine.analyser;
  const bins = new Uint8Array(a.frequencyBinCount);
  let max = 0;
  for (let i = 0; i < 10; i++) {
    a.getByteFrequencyData(bins);
    max = Math.max(max, ...bins);
    await new Promise((r) => setTimeout(r, 50));
  }
  return max;
});
/** What asks for frames during a second and a half: scripts, and running animations. */
const busy = () => win.evaluate(async () => {
  const real = window.requestAnimationFrame;
  let frames = 0;
  window.requestAnimationFrame = (f) => (frames++, real(f));
  await new Promise((r) => setTimeout(r, 1500));
  window.requestAnimationFrame = real;
  return { frames, animations: document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName ?? a.transitionProperty) };
});
const moves = () => win.evaluate(async () => {
  const c = document.querySelector('.spectrum canvas');
  const a = c.toDataURL();
  await new Promise((r) => setTimeout(r, 400));
  return c.width > 0 && c.toDataURL() !== a;
});
const resize = (w, h) => app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setSize(w, h), [w, h]);

try {
  ({ app, win } = await launch(profile));
  // lyrics for everything, without the network: the player bar then has its button, which moves with the music
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('lyrics:get');
    ipcMain.handle('lyrics:get', (_e, query) => ({ matched: null, query, source: 'LRCLIB', status: 'synced', synced: '[00:00.50] Une ligne\n[00:20.00] Une autre', plain: 'Une ligne' }));
  });
  await win.evaluate((p) => window.chud.library.addFolder(p), music);
  await waitScanIdle(win);
  await gotoNav(win, 'Bibliothèque');
  await win.locator('.page .tl-body .tl-row:has-text("Minuit Chrome") .t-title').first().dblclick();
  await win.waitForSelector('.np-lyrics-btn.synced');
  await win.locator('.player-right button[aria-label="File d’attente"]').click();
  await win.waitForSelector('.queue .eq-bars');
  await sleep(1000);
  t.check('playing: the graph runs, sound comes out of it', (await graph()) === 'running' && (await heard()) > 60);
  const live = (await busy()).animations;
  t.check('…the bars of the tab and of the queue move, and the lyrics button', live.filter((a) => a === 'eqbar').length >= 6 && live.includes('np-lyrics-beat'), [...new Set(live)].join(', '));

  await press('Pause');
  await sleep(3000);
  t.check('just paused: still awake (a quick "play" is immediate)', (await graph()) === 'running');
  const t0 = Date.now();
  t.check('paused for a while: at rest', await until(async () => (await graph()) === 'suspended', 12000), `${((Date.now() - t0) / 1000 + 3).toFixed(0)} s after the pause`);
  const idle = await busy();
  t.check('…and nothing asks for frames', idle.frames === 0 && idle.animations.length === 0, JSON.stringify(idle));

  // a change made at rest is applied at once, not when the music comes back
  await win.evaluate(() => window.chudTest.settings.getState().set({ volume: 0.5 }));
  await sleep(400);
  const gain = await win.evaluate(() => window.chudTest.engine.local.volumeNode.gain.value);
  t.check('volume changed at rest: applied', Math.abs(gain - 0.25) < 0.01, gain.toFixed(3));
  t.check('…then at rest again', await until(async () => (await graph()) === 'suspended', 13000));

  const at = await win.evaluate(() => window.chudTest.engine.local.currentTime);
  await press('Lecture');
  await sleep(1200);
  const now = await win.evaluate(() => window.chudTest.engine.local.currentTime);
  t.check('play: it goes on from there, and is heard', (await graph()) === 'running' && now - at > 0.6 && now - at < 2 && (await heard()) > 60, `${at.toFixed(1)} → ${now.toFixed(1)} s`);

  // ── the small spectrum
  t.check('the spectrum moves with the music', await moves());
  await resize(1100, 800);
  await sleep(700);
  const narrow = await busy();
  t.check('narrow window: it is hidden, and does not run', (await win.locator('.spectrum').isHidden()) && narrow.frames === 0, `${narrow.frames} frames asked for`);
  await win.evaluate(() => window.chudTest.player.getState().next());
  await sleep(1500);
  await resize(1360, 860);
  await sleep(700);
  t.check('wide again: it is back and moves', await moves());
  await app.close();
  app = null;
} catch (e) {
  t.check('test run', false, e.message.split('\n')[0]);
} finally {
  await app?.close().catch(() => {});
  cleanup(profile);
  process.exit(t.finish() ? 1 : 0);
}
