import { FiltersEngine, Request, type NetworkFilter, type RequestType } from '@ghostery/adblocker';

// From the text of the filter lists to the engine, for the only page it works in: YouTube's
// embedded player. Runs in adblock-worker.ts; needs neither Electron nor a thread, so that
// tests/unit/adblock-rules.mjs loads it as it is.

// Every network rule is kept, but cosmetic rules and scriptlets only when they target YouTube (they
// are most of the engine's memory otherwise). Generic cosmetic rules (no domain) are not loaded either.
const COSMETIC = /^([^#\s]*)#[@?$]{0,2}#/;

// The engine looks for the options of a rule after its last "$", unless a "/" comes next: an option
// that ends with a regular expression (ipaddress=/…$/) hides them all, and the whole line is read as
// one expression, where a "|" is enough to match almost anything. In December 2026 a rule ending in
// "…,to=com|de|in,ipaddress=/^64\.120\.116\.15[34]$/" blocked every address with "de" in it, that of
// the music (/videoplayback) first. The engine knows none of these options: such a rule is left out.
const MISREAD = /[$,][\w-]+=.*\$\/$/;

export const forYouTube = (text: string): string =>
  text
    .split('\n')
    .filter((line) => {
      const m = COSMETIC.exec(line);
      return m ? /youtube|ytimg/.test(m[1]!) : !MISREAD.test(line.trimEnd());
    })
    .join('\n');

// What the player cannot do without (invented identifiers, real shapes). The lists change several
// times a day, without an update of the app: a rule that would stop one of these goes, whatever the
// reason, and the music plays.
const PLAYER = 'https://www.youtube.com/s/player/0a1b2c3d';
const NEEDED: [RequestType, string][] = [
  ['script', 'https://www.youtube.com/iframe_api'],
  ['script', `${PLAYER}/www-widgetapi.vflset/www-widgetapi.js`],
  ['script', `${PLAYER}/player_embed_es6_tcl.vflset/en_US/base.js`],
  ['stylesheet', `${PLAYER}/www-player.css`],
  ['script', 'https://www.youtube.com/s/_/ytembeds/_/js/k=ytembeds.base.en_US.0aBcDeFgHiJ.2021.O/am=AAAAAAABAMAB/d=1/excm=base,root/br=1/rs=AGKMywAbCdEfGhIjKlMnOpQrStUvWxYz01'],
  ['sub_frame', 'https://www.youtube.com/embed/?autoplay=0&controls=0&disablekb=1&fs=0&playsinline=1&rel=0&iv_load_policy=3&cc_load_policy=0&enablejsapi=1&widgetid=1'],
  ['xhr', 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false'],
  ['xhr', 'https://www.youtube.com/youtubei/v1/next?prettyPrint=false'],
  ['script', 'https://www.google.com/js/th/0aBcDeFgHiJkLmNoPqRsTuVwXyZ-0123456789_AbCd.js'],
  ['image', 'https://i.ytimg.com/vi_webp/0aBcDeFgHiJ/sddefault.webp'],
];
const MEDIA =
  'https://rr3---sn-abcdefg-hijk.googlevideo.com/videoplayback?expire=1798189470&ei=0aBcDeFgHiJkLm&ip=203.0.113.7&id=o-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789&source=youtube&requiressl=yes' +
  '&xpc=EgVo2aDSNQ%3D%3D&gcr=us&svpuc=1&mime=audio%2Fwebm&rqh=1&gir=yes&clen=5012345&dur=291.401&lmt=1700000000000000&sabr=1&fexp=51331020&c=WEB_EMBEDDED_PLAYER&txp=5532534&n=AbCdEfGhIjKlMn' +
  '&sparams=expire%2Cei%2Cip%2Cid%2Csource%2Crequiressl%2Cxpc%2Cgcr&sig=AJfQdSswRgIhAKx&alr=yes&cpn=0aBcDeFgHiJkLmNo&cver=1.20261201.00.00&rn=1&ump=1&srfvp=1';
for (const type of ['xhr', 'media'] as const) NEEDED.push([type, MEDIA]);

/** Stops the request (or answers it with something else): the other kinds only change it. */
const blocks = (f: NetworkFilter) => !(f.isException() || f.isReplace() || f.isCSP() || f.isRemoveParam() || f.isRedirectRule());

export interface Engine {
  engine: FiltersEngine;
  /** How many rules it holds. */
  filters: number;
  /** Rules taken out because they would have stopped the player. */
  dropped: string[];
}

export function buildEngine(lists: string[], resources?: string): Engine {
  const engine = FiltersEngine.parse(lists.map(forYouTube).join('\n'), { loadCosmeticFilters: true, loadNetworkFilters: true, loadGenericCosmeticsFilters: false });
  if (resources) engine.updateResources(resources, String(resources.length));
  const { networkFilters, cosmeticFilters } = engine.getFilters();
  const stopped = NEEDED.map(([type, url]) => Request.fromRawDetails({ type, url, sourceUrl: 'https://www.youtube.com/embed/' })).filter((r) => engine.match(r).match);
  const wrong = stopped.length ? networkFilters.filter((f) => blocks(f) && stopped.some((r) => f.match(r))) : [];
  if (wrong.length) engine.update({ removedNetworkFilters: wrong.map((f) => f.getId()) });
  return { engine, filters: networkFilters.length + cosmeticFilters.length - wrong.length, dropped: wrong.map((f) => f.toString()) };
}
