// The headers a player needs to start in the middle of a radio stream (src/shared/stream-head.ts):
// Ogg pages made here, cut into pieces of every size as a network does.
//   node tests/unit/stream-head.mjs
import { checks, load } from './load.mjs';

const { check, end } = checks('stream-head');
const { StreamHeads } = await load('src/shared/stream-head.ts');

const page = ({ bos = false, granule = 0n, body }) => {
  const segments = [];
  for (let left = body.length; ; left -= 255) {
    segments.push(Math.min(left, 255));
    if (left < 255) break;
  }
  const h = Buffer.alloc(27 + segments.length);
  h.write('OggS', 0, 'latin1');
  h[5] = bos ? 2 : 0;
  h.writeBigUInt64LE(granule, 6);
  h[26] = segments.length;
  segments.forEach((s, i) => (h[27 + i] = s));
  return Buffer.concat([h, body]);
};
const text = (s, n = 1) => Buffer.from(s.repeat(n), 'latin1');
const song = (name, audioPages) => {
  const head = Buffer.concat([
    page({ bos: true, body: text(`OpusHead ${name}`) }),
    page({ granule: 0xffffffffffffffffn, body: text('OpusTags picture ', 60) }), // a comment on two pages
    page({ body: text('end of the comment, OggS inside the text') }),
  ]);
  const audio = Array.from({ length: audioPages }, (_, i) => page({ granule: BigInt(960 * (i + 1)), body: text(`${name}${i} `, 120) }));
  return { head, audio };
};
const a = song('a', 5);
const b = song('b', 4);
const stream = Buffer.concat([a.head, ...a.audio, b.head, ...b.audio]);
const offset = (piece) => stream.indexOf(piece);

for (const size of [1, 7, 100, 4096, stream.length]) {
  const s = new StreamHeads();
  for (let i = 0; i < stream.length; i += size) s.push(i, stream.subarray(i, i + size));
  const second = offset(a.audio[2]);
  const mid = s.startAt(second + 50, 0);
  const next = s.startAt(offset(b.audio[1]) + 3, 0);
  const inHead = s.startAt(offset(b.head) + 40, 0);
  const lost = s.startAt(offset(a.audio[0]), offset(a.audio[0]));
  check(
    `pieces of ${size} bytes: the headers of the song, then a whole page`,
    Buffer.from(mid.head ?? []).equals(a.head) && mid.from === second
      && Buffer.from(next.head ?? []).equals(b.head) && next.from === offset(b.audio[1])
      && inHead.head === null && inHead.from === offset(b.head)
      && Buffer.from(lost.head ?? []).equals(a.head) && lost.from === offset(a.audio[0]),
    JSON.stringify([mid.from - second, next.from - offset(b.audio[1]), inHead.from - offset(b.head)]),
  );
}

{
  const s = new StreamHeads();
  s.push(0, stream);
  s.trim(offset(a.audio[3]) + 10);
  const r = s.startAt(offset(a.audio[3]) + 10, offset(a.audio[3]) + 10);
  check('the oldest audio dropped: its headers stay, reading starts at the first whole page', Buffer.from(r.head ?? []).equals(a.head) && r.from === offset(a.audio[4]));
  s.trim(offset(b.audio[0]));
  check('…until the next song', Buffer.from(s.startAt(stream.length, 0).head ?? []).equals(b.head));
}

{
  const noise = Buffer.from('xxOggOggS-not a page');
  const s = new StreamHeads();
  s.push(0, stream);
  s.push(stream.length, a.audio[0].subarray(0, 40)); // a page cut short, then garbage: found again
  const later = Buffer.concat([noise, b.head, ...b.audio, ...b.audio]);
  s.push(stream.length + 40, later);
  const last = stream.length + 40 + later.length - b.audio[3].length;
  check('a damaged stream: in step again at a later page', s.align(last + 5) === last, `${s.align(last + 5)} / ${last}`);
}

{
  const flacHead = Buffer.concat([text('fLaC'), Buffer.from([0, 0, 0, 34]), Buffer.alloc(34, 1), Buffer.from([0x84, 0, 0, 5]), text('abcde')]);
  const all = Buffer.concat([flacHead, Buffer.alloc(5000, 0xaa)]);
  for (const size of [1, 5, 6000]) {
    const s = new StreamHeads();
    for (let i = 0; i < all.length; i += size) s.push(i, all.subarray(i, i + size));
    const r = s.startAt(3000, 0);
    check(`plain FLAC, pieces of ${size}: its headers first`, Buffer.from(r.head ?? []).equals(flacHead) && r.from === 3000);
  }
}

{
  const s = new StreamHeads();
  s.push(0, Buffer.alloc(3000, 0xff));
  const r = s.startAt(1234, 0);
  check('MP3 and AAC: nothing to add, any place will do', r.head === null && r.from === 1234 && s.align(77) === 77);
}
end();
