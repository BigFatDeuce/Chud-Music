// A Spotify link whose tracks are being looked up when YouTube stops answering (too many searches:
// HTTP 403) or the connection goes: that is not "not found". The search stops, says why, keeps what it
// has and goes on when asked to. Without Internet: the answers of Spotify and YouTube are made up here.
import { cleanup, createSuite, gotoNav, launch, music, shots, showPlaylists, sleep, tempDir, until } from './harness.mjs';
import { join } from 'node:path';

const t = createSuite('link-stops');
const profile = tempDir('chud-links-');
const TOTAL = 12;
const LINK = 'https://open.spotify.com/playlist/37i9dQZF1DX0XUsuxWHRQd';
let app, win;

/** answers: how many searches YouTube answers; then `after`: 'refuse' (403), 'offline' (no connection).
 *  broken: the track it never manages to answer about. */
const serve = (answers, after, broken = 0) =>
  app.evaluate((_e, [answers, after, broken, total]) => {
    globalThis.asked = 0;
    const json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
    const text = (...runs) => ({ musicResponsiveListItemFlexColumnRenderer: { text: { runs } } });
    globalThis.fetch = async (input, init) => {
      const url = String(input.url ?? input);
      if (url.includes('open.spotify.com/embed/')) {
        const trackList = Array.from({ length: total }, (_, i) => ({ title: `Morceau ${i + 1}`, subtitle: 'Les Cassettes', duration: 180_000 }));
        return new Response(`<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { state: { data: { entity: { title: 'Ma liste', trackList } } } } } })}</script>`);
      }
      if (!url.includes('/youtubei/v1/search')) return new Response('', { status: 404 });
      if (++globalThis.asked > answers) {
        if (after === 'offline') throw new TypeError('fetch failed');
        return new Response('<html><title>Sorry...</title></html>', { status: 403 });
      }
      const query = JSON.parse(init?.body ?? (await input.text())).query;
      const n = /Morceau (\d+)/.exec(query)?.[1] ?? '0';
      if (Number(n) === broken) return new Response('', { status: 500 });
      const videoId = `video${n.padStart(6, '0')}`;
      const song = {
        musicResponsiveListItemRenderer: {
          flexColumns: [
            text({ text: `Morceau ${n}`, navigationEndpoint: { watchEndpoint: { videoId, watchEndpointMusicSupportedConfigs: { watchEndpointMusicConfig: { musicVideoType: 'MUSIC_VIDEO_TYPE_ATV' } } } } }),
            text({ text: 'Les Cassettes', navigationEndpoint: { browseEndpoint: { browseId: 'UCcassettes', browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType: 'MUSIC_PAGE_TYPE_ARTIST' } } } } }, { text: ' • ' }, { text: '3:00' }),
          ],
          playlistItemData: { videoId },
        },
      };
      const shelf = { musicShelfRenderer: { title: { runs: [{ text: 'Songs' }] }, contents: [song] } };
      return json({ contents: { tabbedSearchResultsRenderer: { tabs: [{ tabRenderer: { title: 'YT Music', selected: true, content: { sectionListRenderer: { contents: [shelf] } } } }] } } });
    };
  }, [answers, after, broken, TOTAL]);
const asked = () => app.evaluate(() => globalThis.asked);
const paste = (sel, s) => win.locator(sel).evaluate((el, s) => {
  el.focus();
  const dt = new DataTransfer();
  dt.setData('text/plain', s);
  dt.setData('text', s);
  el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
}, s);
const rows = () => win.locator('.page .tl-body .tl-row').count();
const stopped = () => win.locator('.link-stopped').innerText().catch(() => '');
const toasts = async () => (await win.locator('.toast').allInnerTexts()).map((s) => s.replace(/\s+/g, ' ')).join(' | ');

try {
  ({ app, win } = await launch(profile, [join(music, '01 - Minuit Chrome.mp3')]));

  // ── the page of a pasted link
  await serve(5, 'refuse');
  await gotoNav(win, 'YouTube Music');
  await paste('.yt-searchbox input', LINK);
  await until(stopped, 15000);
  const why = await stopped();
  await win.screenshot({ path: join(shots, 'link-stops.png') });
  t.check('YouTube refuses in the middle: the search stops and says why', /avant la fin/.test(why) && /refuse/.test(why), why.replace(/\s+/g, ' '));
  t.check('…what was found stays, playable and savable', (await rows()) === 5 && (await win.locator('.list-hero-actions button:has-text("Enregistrer en playlist")').isEnabled()), `${await rows()} of ${TOTAL}`);
  t.check('…nothing is said to be missing', (await win.locator('.section-title:has-text("Introuvables")').count()) === 0);
  const n = await asked();
  await sleep(2500);
  t.check('…and YouTube is left alone', n <= 5 + 8 + 3 && (await asked()) === n, `${n} searches`);
  await serve(100, 'refuse');
  await win.locator('.link-stopped button').click();
  await until(async () => (await rows()) === TOTAL, 15000);
  t.check('"Retry": goes on from there, to the end', (await rows()) === TOTAL && (await asked()) === TOTAL - 5 && (await win.locator('.link-stopped, .link-progress').count()) === 0, `${await asked()} searches for the last ${TOTAL - 5}`);

  // ── one track alone without an answer: the others go on, and it is listed as missing
  await serve(100, 'refuse', 4);
  await win.locator('.yt-back').click();
  await paste('.yt-searchbox input', LINK.replace('37i9', '47i9'));
  await until(async () => (await rows()) === TOTAL - 1 && (await win.locator('.link-progress').count()) === 0, 15000);
  const missing = await win.locator('.page').innerText();
  t.check('one track alone gets no answer: the search goes on without it', (await rows()) === TOTAL - 1 && !(await stopped()) && /Introuvables[^\n]*1/i.test(missing) && /Morceau 4\b/.test(missing), `${await rows()} of ${TOTAL}`);

  // ── the same link into an empty playlist, the connection going
  await showPlaylists(win);
  await win.evaluate(() => window.chud.playlists.create('Vide'));
  await win.locator('.side-item:has-text("Vide")').click();
  await win.waitForSelector('.pl-link input');
  await serve(3, 'offline');
  await paste('.pl-link input', LINK);
  await until(async () => /avant la fin/.test(await toasts()), 15000);
  const said = await toasts();
  t.check('no connection any more: what was found is added, and it is said', /3 morceaux ajoutés/.test(said) && /injoignable/.test(said) && (await rows()) === 3, said);

  // ── "Start mix (Online)" without a connection
  await serve(0, 'offline');
  await win.locator('.tab:has-text("Fichiers ouverts")').click();
  await sleep(500);
  await win.locator('.page .tl-row:has-text("Minuit Chrome")').first().click({ button: 'right' });
  await win.locator('.menu-item:has-text("Démarrer le mix"), .menu-item:has-text("Start mix")').first().click();
  await until(async () => /Mix indisponible/.test(await toasts()), 8000);
  t.check('a mix without a connection: "cannot be reached", not "not found"', /Mix indisponible/.test(await toasts()) && /injoignable/.test(await toasts()), await toasts());
  await app.close();
  app = null;
} catch (e) {
  t.check('test run', false, e.message.split('\n')[0]);
} finally {
  await app?.close().catch(() => {});
  cleanup(profile);
  process.exit(t.finish() ? 1 : 0);
}
