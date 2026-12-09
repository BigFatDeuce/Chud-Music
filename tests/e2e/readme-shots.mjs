// Screenshots for the GitHub README (docs/screenshots/readme/<name>.png, the names of its images/ folder):
// English interface, one window size, the test fixtures only (generated tracks and covers), a temporary
// profile. Radio needs Internet.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { root, cleanup, gotoNav, launch, music, sleep, tempDir, waitScanIdle } from './harness.mjs';

process.env.CHUD_LANG = 'en';
const dir = join(root, 'docs/screenshots/readme');
mkdirSync(dir, { recursive: true });
const out = (n) => join(dir, `${n}.png`);
const profile = tempDir('chud-readme-');
let app, win;
const resize = (w, h) => app.evaluate(({ BrowserWindow }, [w, h]) => {
  const b = BrowserWindow.getAllWindows()[0];
  b.unmaximize();
  b.setContentSize(w, h);
}, [w, h]);
// as a user would: the skin cards in Settings, then back to the home page
const skin = async (name, effects) => {
  await gotoNav(win, 'Settings');
  await win.locator(`.skin-card:has-text("${name}")`).click();
  if (effects) await win.locator('.segmented button:has-text("Full")').first().click();
  await gotoNav(win, 'Home');
  await sleep(700);
};

try {
  ({ app, win } = await launch(profile));
  await resize(1320, 820);
  await win.evaluate((p) => window.chud.library.addFolder(p), music);
  await waitScanIdle(win);
  await gotoNav(win, 'Library');
  await win.waitForSelector('.page .tl-body .tl-row');
  await win.locator('.page .tl-row:has-text("Fractale")').first().dblclick();
  await sleep(2500);

  await gotoNav(win, 'Home');
  await sleep(1200);
  await win.screenshot({ path: out('home') });

  await gotoNav(win, 'Library');
  await sleep(800);
  await win.screenshot({ path: out('library') });

  await gotoNav(win, 'Visualizer');
  await win.waitForFunction(() => document.querySelector('.viz-canvas')?.dataset.preset, null, { timeout: 20000 }).catch(() => {});
  await sleep(4000);
  await win.screenshot({ path: out('visualizer') });

  await gotoNav(win, 'Radio');
  await win.waitForSelector('.radio-country', { timeout: 20000 }).catch(() => {});
  await win.locator('.radio-country:has-text("France")').first().click().catch(() => {});
  await sleep(3500);
  await win.screenshot({ path: out('radio') });

  // the clip tab: the track's cover, big, with the VHS effect
  await gotoNav(win, 'Library');
  await win.locator('.page .tl-row:has-text("Fractale")').first().click({ button: 'right' });
  await win.locator('.menu-item:has-text("Open the video clip")').click();
  await sleep(1200);
  await win.locator('.clip-fx-btn[data-fx="vhs"]').click().catch(() => {});
  await sleep(2500);
  await win.screenshot({ path: out('clip') });

  // the equalizer menu over the home page
  await gotoNav(win, 'Home');
  await win.locator('.playerbar button[aria-label="Equalizer"]').first().click().catch(() => {});
  await sleep(800);
  await win.screenshot({ path: out('equalizer') });
  await win.keyboard.press('Escape');
  await sleep(400);

  for (const [s, name] of [['cassette', 'Cassette 98'], ['aqua', 'Aqua Glow'], ['platine', 'Platine'], ['signal', 'Signal']]) {
    await skin(name, s === 'signal');
    await sleep(1500);
    await win.screenshot({ path: out(`skin-${s}`) });
  }
  await skin('Chud Nocturne');

  await win.locator('button.mini-open').first().click();
  await sleep(1500);
  await win.screenshot({ path: out('mini-player') });
  console.log(`readme screenshots written to ${dir}`);
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await app?.close().catch(() => {});
  cleanup(profile);
}
