// Reading M3U and M3U8 playlists, as other players write them. Nothing is imported:
// tests/unit/m3u.mjs loads this file as it is.

export interface M3uEntry {
  /** The line itself: a path (whole or relative to the playlist), or an address. */
  target: string;
  /** From "#EXTINF:215,Artist - Title", when there is one. */
  title: string | null;
  artist: string | null;
  seconds: number | null;
}

/** The code page Winamp and Windows Media Player write .m3u files in, by interface language. */
const LEGACY: Record<string, string> = { ru: 'windows-1251', ja: 'shift_jis', zh: 'gbk', ko: 'euc-kr' };

/** The text of a playlist file: UTF-8 (or UTF-16 when it says so), else the old Windows encoding. */
export function decodeText(data: Uint8Array, lang = 'en'): string {
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder('utf-16le').decode(data);
  if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder('utf-16be').decode(data);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data); // (its mark, if any, is taken out)
  } catch {
    return new TextDecoder(LEGACY[lang] ?? 'windows-1252').decode(data);
  }
}

export function parseM3u(text: string): { name: string | null; entries: M3uEntry[] } {
  let name: string | null = null;
  let info: Omit<M3uEntry, 'target'> = { title: null, artist: null, seconds: null };
  const entries: M3uEntry[] = [];
  for (const raw of text.split(/\r\n|\n|\r/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#')) {
      const inf = /^#EXTINF:\s*(-?[\d.]+)?[^,]*,(.*)$/i.exec(line);
      const list = /^#PLAYLIST:(.+)$/i.exec(line);
      if (inf) {
        const label = inf[2]!.trim();
        const cut = label.indexOf(' - ');
        const seconds = Number(inf[1]);
        info = {
          title: (cut > 0 ? label.slice(cut + 3).trim() : label) || null,
          artist: cut > 0 ? label.slice(0, cut).trim() || null : null,
          seconds: seconds > 0 ? seconds : null,
        };
      } else if (list) name ??= list[1]!.trim() || null;
      continue;
    }
    entries.push({ target: line, ...info });
    info = { title: null, artist: null, seconds: null };
  }
  return { name, entries };
}

/**
 * The paths a line may mean, the most likely first: as written; then with its %20 read (VLC); then
 * with Windows separators (a playlist brought to Linux). None for an address that is not a file's.
 * `fromUrl`: how "file://…" becomes a path (null: it is not one of this computer).
 */
export function pathsOf(target: string, fromUrl: (url: string) => string | null, windows: boolean): string[] {
  if (/^[a-z][a-z0-9+.-]+:\/\//i.test(target)) {
    const p = /^file:/i.test(target) ? fromUrl(target) : null;
    return p ? [p] : [];
  }
  const out = [target];
  if (/%[0-9a-f]{2}/i.test(target)) {
    try {
      out.push(decodeURIComponent(target));
    } catch {
      /* a "%" of its own */
    }
  }
  if (!windows) for (const p of [...out]) if (p.includes('\\') && !/^[a-z]:|^\\\\/i.test(p)) out.push(p.replace(/\\/g, '/'));
  return out;
}
