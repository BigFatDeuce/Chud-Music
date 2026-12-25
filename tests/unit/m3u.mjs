// M3U playlists as other players write them (src/shared/m3u.ts), without the app.
//   node tests/unit/m3u.mjs
import { fileURLToPath } from 'node:url';
import { checks, load } from './load.mjs';

const { check, end } = checks('m3u');
const { decodeText, parseM3u, pathsOf } = await load('src/shared/m3u.ts');
const same = (label, got, want) => check(label, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? '' : `${JSON.stringify(got)} instead of ${JSON.stringify(want)}`);

// encodings
const latin1 = (s) => Buffer.from(s, 'latin1');
same('UTF-8', decodeText(Buffer.from('été.mp3')), 'été.mp3');
same('UTF-8 with its mark', decodeText(Buffer.from('\ufeffété.mp3')), 'été.mp3');
same('the old Windows encoding (Winamp)', decodeText(latin1('été.mp3'), 'fr'), 'été.mp3');
same('…of a Russian Windows', decodeText(Buffer.from([0xcc, 0xf3, 0xe7, 0xfb, 0xea, 0xe0]), 'ru'), 'Музыка');
same('…of a Japanese Windows', decodeText(Buffer.from([0x89, 0xb9, 0x8a, 0x79]), 'ja'), '音楽');
same('UTF-16', decodeText(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('été.mp3', 'utf16le')])), 'été.mp3');

// lines
const { name, entries } = parseM3u(['#EXTM3U', '#PLAYLIST:My list', '#EXTINF:215,Band - A song - live', 'C:\\Music\\a.mp3', '', '#EXTINF:-1 tvg-id="x",Only a title', 'https://example.org/live', '#EXTVLCOPT:network-caching=1000', 'plain.flac', '#EXTINF:12.5,', 'b.mp3'].join('\r\n'));
same('the name of the list', name, 'My list');
same('titles, artists and durations go with the line that follows', entries, [
  { target: 'C:\\Music\\a.mp3', title: 'A song - live', artist: 'Band', seconds: 215 },
  { target: 'https://example.org/live', title: 'Only a title', artist: null, seconds: null },
  { target: 'plain.flac', title: null, artist: null, seconds: null },
  { target: 'b.mp3', title: null, artist: null, seconds: 12.5 },
]);
same('no name, old Mac line ends', parseM3u('a.mp3\rb.mp3'), { name: null, entries: ['a.mp3', 'b.mp3'].map((target) => ({ target, title: null, artist: null, seconds: null })) });

// paths
const url = (windows) => (u) => {
  try {
    return fileURLToPath(u, { windows });
  } catch {
    return null;
  }
};
same('a path as it is', pathsOf('C:\\Music\\100% live.mp3', url(true), true), ['C:\\Music\\100% live.mp3']);
same('a "file://" address (VLC on Windows)', pathsOf('file:///C:/My%20Music/%C3%A9t%C3%A9.mp3', url(true), true), ['C:\\My Music\\été.mp3']);
same('a "file://" address (VLC on Linux)', pathsOf('file:///home/me/My%20Music/a.mp3', url(false), false), ['/home/me/My Music/a.mp3']);
same('a relative path with %20', pathsOf('My%20Music/a.mp3', url(true), true), ['My%20Music/a.mp3', 'My Music/a.mp3']);
same('a Windows playlist read on Linux', pathsOf('..\\Rock\\a.mp3', url(false), false), ['..\\Rock\\a.mp3', '../Rock/a.mp3']);
same('…but not a whole Windows path', pathsOf('D:\\Rock\\a.mp3', url(false), false), ['D:\\Rock\\a.mp3']);
same('a radio station is not a file', pathsOf('http://example.org/a.mp3', url(true), true), []);
end();
