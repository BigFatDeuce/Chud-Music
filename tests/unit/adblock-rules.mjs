// The ad blocker's engine (main/adblock-rules.ts): rules the engine misreads are left out, a rule
// that would stop the player itself is taken out, and the ads are still blocked.
import { checks, load } from './load.mjs';
import { createRequire } from 'node:module';

const t = checks('adblock-rules');
const { buildEngine, forYouTube } = await load('src/main/adblock-rules.ts');
const { FiltersEngine, Request } = createRequire(import.meta.url)('@ghostery/adblocker');
const blocked = (engine, type, url, sourceUrl = 'https://www.youtube.com/embed/x') => engine.match(Request.fromRawDetails({ type, url, sourceUrl })).match;

const STREAM = 'https://rr5---sn-25ge7nzr.googlevideo.com/videoplayback?expire=1700000000&ei=abc&id=o-xyz&source=youtube&mime=audio%2Fwebm&n=zzz&sig=AOq0QJ8wRQ';
const COVER = 'https://i.ytimg.com/vi/xyz/sddefault.jpg';
// as published in "uBlock filters – Ads" on 24 December 2026
const MISREAD = '/^https:\\/\\/[0-9a-z]{6,12}\\.(?:com|de|in)(?:\\/[a-z]{2,10}){1,3}(?:\\?id=\\d+)?$/$script,xhr,3p,match-case,from=~edu|~gov,to=com|de|in,ipaddress=/^64\\.120\\.116\\.15[34]$/';
const ADS = ['||doubleclick.net^', '||youtube.com/pagead/', '||youtube.com/youtubei/v1/log_event', '/^https:\\/\\/ads\\d+\\.example\\.com\\/[a-z]+$/', 'www.youtube.com##+js(set, ytInitialPlayerResponse.adPlacements, undefined)', 'youtube.com##.ad-showing', 'example.com##.banner'];

const raw = FiltersEngine.parse(MISREAD);
t.check('the engine alone reads the rule as "anything with de in it"', blocked(raw, 'xhr', STREAM) && blocked(raw, 'image', COVER));
t.check('that rule is left out', forYouTube(`||a.com^\n${MISREAD}\r\n||b.com^`) === '||a.com^\n||b.com^');
t.check('…a regular expression without options, or with others, stays', forYouTube(ADS[3]) === ADS[3] && forYouTube(`${ADS[3]}$script,3p`) === `${ADS[3]}$script,3p`);
t.check('cosmetic rules: only those for YouTube', forYouTube(ADS.slice(4).join('\n')) === ADS.slice(4, 6).join('\n'));

let r = buildEngine([[...ADS, MISREAD].join('\n')]);
t.check('the music, its cover and the player pass', !blocked(r.engine, 'xhr', STREAM) && !blocked(r.engine, 'image', COVER) && !blocked(r.engine, 'xhr', 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false') && r.dropped.length === 0);
t.check('…the ads do not', blocked(r.engine, 'xhr', 'https://googleads.g.doubleclick.net/pagead/id') && blocked(r.engine, 'xhr', 'https://www.youtube.com/pagead/interaction') && blocked(r.engine, 'script', 'https://ads12.example.com/abc'));
t.check('…and every other rule is there', r.filters === ADS.length - 1, `${r.filters}`);

// any other mistake of a list, however it is written
r = buildEngine([[...ADS, '||googlevideo.com^', '||youtube.com/s/player/$script', '/playback/$xhr', '||googlevideo.com/videoplayback*&oad=$xhr', '@@||example.com^'].join('\n')]);
t.check('a rule that stops the player goes', !blocked(r.engine, 'xhr', STREAM) && !blocked(r.engine, 'script', 'https://www.youtube.com/s/player/ffffffff/player_embed_es6_tcl.vflset/fr_FR/base.js') && r.dropped.length === 3, r.dropped.join('  '));
t.check('…one that only stops an ad stream stays', blocked(r.engine, 'xhr', `${STREAM}&oad=1`));
t.check('…and so do all the others', blocked(r.engine, 'xhr', 'https://googleads.g.doubleclick.net/pagead/id') && r.filters === ADS.length + 1, `${r.filters}`);
const saved = FiltersEngine.deserialize(r.engine.serialize());
t.check('the saved engine is the same', !blocked(saved, 'xhr', STREAM) && blocked(saved, 'xhr', `${STREAM}&oad=1`));
t.end();
