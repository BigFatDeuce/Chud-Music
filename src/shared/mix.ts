// "New mix": a different list each time, still close to the seed. YouTube Music's radio for one
// track barely changes from one call to the next, so the pool is that radio plus the radios of a
// few of its tracks (songs one step further, still alike), and the list is drawn at random from
// it: the seed first, then the songs of the seed's own radio favoured, the ones of the previous mix
// less likely, at most MAX_PER_ARTIST songs by one artist. No import: tests/unit/mix.mjs
// loads this file as it is.

export interface MixTrack {
  videoId?: string | null;
  artist: string | null;
}

export const MAX_PER_ARTIST = 3;

/**
 * seed: the track the mix is for; near: its own radio; far: the radios of some of its tracks;
 * avoid: videoIds of the previous mix (less likely to come back); size: how many tracks, the seed included.
 */
export function drawMix<T extends MixTrack>(seed: T, near: T[], far: T[], avoid: Iterable<string>, size = 50, rand = Math.random): T[] {
  const old = new Set(avoid);
  const seen = new Set<string>([seed.videoId ?? '']);
  // score: random, plus a head start for the seed's own radio; a song of the previous mix sinks
  // (many come back: the new list keeps the mood of the seed, about half of it from its radio)
  const scored: { t: T; s: number }[] = [];
  for (const [list, bonus] of [[near, 0.5], [far, 0]] as const) {
    for (const t of list) {
      if (!t.videoId || seen.has(t.videoId)) continue;
      seen.add(t.videoId);
      scored.push({ t, s: rand() + bonus - (old.has(t.videoId) ? 0.4 : 0) });
    }
  }
  scored.sort((a, b) => b.s - a.s);
  const out: T[] = [seed];
  const per = new Map<string, number>();
  const artistOf = (t: T) => (t.artist ?? '').split(',')[0]!.trim().toLowerCase();
  per.set(artistOf(seed), 1);
  const later: T[] = [];
  for (const { t } of scored) {
    if (out.length >= size) break;
    const a = artistOf(t);
    if ((per.get(a) ?? 0) >= MAX_PER_ARTIST) {
      later.push(t); // only used if the pool is too small otherwise
      continue;
    }
    per.set(a, (per.get(a) ?? 0) + 1);
    out.push(t);
  }
  return [...out, ...later].slice(0, size);
}
