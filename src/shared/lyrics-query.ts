import type { LyricsQuery } from './types';

// What is asked to the lyrics database for a track: titles and artists without the noise YouTube
// adds. Types only are imported: tests/unit/lyrics-query.mjs loads this file as it is.

// "feat. X", "ft. X", "featuring X": a word of its own, never the end of another one
// ("Lift Me Up", "Soft Parade", "Defeat")
const FEAT = '(?:(?:feat|ft)\\.\\s*|(?:feat|ft|featuring)\\s+)';
const FEAT_BRACKETS = new RegExp(`\\s*[([]\\s*${FEAT}[^)\\]]*[)\\]]`, 'gi');
const FEAT_TAIL = new RegExp(`\\s+${FEAT}.*$`, 'i');
const NOISE = /\s*[([](?:official|lyrics?|audio|video|clip|hd|hq|4k|visuali[sz]er|remaster(?:ed)?|explicit|paroles|clip officiel)\b[^)\]]*[)\]]/gi;

/** The artist as credited ("Simon & Garfunkel"), without the " - Topic" of YouTube's own channels. */
export const creditedArtist = (artist: string | null | undefined): string => (artist ?? '').replace(/\s+-\s+Topic$/i, '').trim();

/** "(Official Video)", "[Lyrics]", "feat. X" taken out of the title; the first artist only. */
export function cleanQuery(q: LyricsQuery): LyricsQuery {
  const title = q.title.replace(NOISE, '').replace(FEAT_BRACKETS, '').replace(FEAT_TAIL, '').trim() || q.title.trim();
  const artist = creditedArtist(q.artist)
    .split(/,|&|\sx\s|\s×\s|\s(?:[Ff]eat|FEAT|[Ff]t|FT)\.?\s/)[0]!
    .trim();
  // "Artist - Title" in the title itself (common on YouTube)
  const dash = /^(.+?)\s+[-–]\s+(.+)$/.exec(title);
  if (dash && (!artist || dash[1]!.toLowerCase().includes(artist.toLowerCase()))) return { ...q, artist: dash[1]!.trim(), title: dash[2]!.trim() };
  return { ...q, title, artist: artist || null };
}
