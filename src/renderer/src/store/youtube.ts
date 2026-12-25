import { create } from 'zustand';
import { hiddenMatcher, type HiddenArtist } from '@shared/hidden-artists';
import type { Track, WantedTrack, YtAlbumPage, YtArtistPage, YtLinkImport, YtSearchResult, YtSearchType } from '@shared/types';
import { parseMusicLink } from '@shared/links';
import { usePlayer } from './player';
import { useTabs } from './tabs';
import { errorText } from '@/lib/format';
import { toast } from './toasts';
import { tr } from '@shared/i18n';

// State of the YouTube Music section, kept across tab switches. Views stack like a browser:
// search results → album / artist pages → back.

export type YtView = { kind: 'search' } | { kind: 'album'; id: string } | { kind: 'artist'; id: string } | { kind: 'link'; id: string };

/** A pasted link being read, then (Spotify) its tracks matched one by one on YouTube Music. */
export interface LinkImport {
  url: string;
  data: YtLinkImport | null;
  error: string | null;
  /** Why the lookup stopped before the end (no connection, YouTube refusing…): see resumeLink. */
  stopped?: string | null;
  /** One entry per wanted track, in order: the match, null = not found, undefined = not looked up yet. */
  matches: (Track | null | undefined)[];
}

interface YouTubeState {
  query: string;
  /** The query the current results belong to. */
  searched: string;
  type: YtSearchType;
  layout: 'list' | 'grid';
  result: YtSearchResult | null;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  stack: YtView[];
  albums: Record<string, YtAlbumPage>;
  artists: Record<string, YtArtistPage>;
  pageError: string | null;
  links: Record<string, LinkImport>;
  setQuery(q: string): void;
  setLayout(l: 'list' | 'grid'): void;
  search(query?: string, type?: YtSearchType): Promise<void>;
  loadMore(): Promise<void>;
  openAlbum(id: string): void;
  openArtist(id: string): void;
  /** Opens a pasted YouTube / Spotify link; false when the text is not one. */
  openLink(text: string): boolean;
  /** Opens the YouTube Music page of an artist named in a local file (search when unsure). */
  findArtist(name: string): Promise<void>;
  back(): void;
  /** Artists hidden from searches and mixes (loaded on demand: Settings, the first hide). */
  hidden: HiddenArtist[] | null;
  loadHidden(): Promise<void>;
  /** Hides an artist; the results on screen lose their tracks, albums and card at once. */
  hideArtist(a: { id: string | null; name: string }): Promise<void>;
  unhideArtist(a: HiddenArtist): Promise<void>;
}

/** The artist to hide for a YouTube track: its first credited artist (the one its id names). */
export function trackArtist(t: Track): { id: string | null; name: string } | null {
  // youtube.ts joins the credited artists with ", " (a name such as "AC/DC" stays whole)
  const name = t.artist ? t.artist.split(", ")[0]!.trim() : null;
  return t.source === 'youtube' && name ? { id: t.ytArtistId ?? null, name } : null;
}

let searchSeq = 0;

export const useYouTube = create<YouTubeState>((set, get) => ({
  query: '',
  searched: '',
  type: 'song',
  layout: 'list',
  result: null,
  loading: false,
  loadingMore: false,
  error: null,
  stack: [{ kind: 'search' }],
  albums: {},
  artists: {},
  pageError: null,
  links: {},
  hidden: null,

  async loadHidden() {
    set({ hidden: await window.chud.youtube.hiddenArtists() });
  },

  async hideArtist(a) {
    const hidden = await window.chud.youtube.hideArtist(a);
    const out = hiddenMatcher(hidden);
    const r = get().result;
    const result: YtSearchResult | null = !r
      ? r
      : r.type === 'song'
        ? { ...r, items: r.items.filter((t) => !out({ artistId: t.ytArtistId, artist: t.artist })) }
        : r.type === 'album'
          ? { ...r, items: r.items.filter((x) => !out(x)) }
          : { ...r, items: r.items.filter((x) => !out({ artistId: x.id, artist: x.name })) };
    set({ hidden, result });
    toast({
      title: tr('hide.done', { name: a.name }),
      body: tr('hide.doneBody'),
      action: { label: tr('common.undo'), run: () => void get().unhideArtist(hidden[0]!) },
    });
  },

  async unhideArtist(a) {
    set({ hidden: await window.chud.youtube.unhideArtist({ id: a.id, name: a.name }) });
  },

  setQuery: (query) => set({ query }),
  setLayout: (layout) => set({ layout }),

  async search(query = get().query, type = get().type) {
    const q = query.trim();
    set({ query, type, stack: [{ kind: 'search' }] });
    if (!q) return set({ result: null, searched: '', error: null });
    const seq = ++searchSeq;
    set({ loading: true, error: null });
    try {
      const result = await window.chud.youtube.search(q, type);
      if (seq === searchSeq) set({ result, searched: q, loading: false });
    } catch (e) {
      if (seq === searchSeq) set({ error: errorText(e), loading: false, result: null });
    }
  },

  async loadMore() {
    const { result } = get();
    if (!result?.more || get().loadingMore) return;
    set({ loadingMore: true });
    try {
      const next = await window.chud.youtube.more(result.more);
      const now = get().result;
      // another search was made meanwhile: these belong to the one before
      if (now?.more !== result.more) return set({ loadingMore: false });
      // same type by construction; merge pages
      set({ result: { ...now, items: [...now.items, ...next.items], more: next.more } as YtSearchResult, loadingMore: false });
    } catch (e) {
      set({ loadingMore: false });
      if (get().result?.more === result.more) toast({ kind: 'error', title: tr('yt.moreFailed'), body: errorText(e) });
    }
  },

  openAlbum(id) {
    useTabs.getState().openSection('youtube');
    set({ stack: [...get().stack, { kind: 'album', id }], pageError: null });
    if (get().albums[id]) return;
    window.chud.youtube.album(id).then(
      (page) => set({ albums: { ...get().albums, [id]: page } }),
      (e) => shows('album', id) && set({ pageError: errorText(e) }),
    );
  },

  openArtist(id) {
    useTabs.getState().openSection('youtube');
    set({ stack: [...get().stack, { kind: 'artist', id }], pageError: null });
    if (get().artists[id]) return;
    window.chud.youtube.artist(id).then(
      (page) => set({ artists: { ...get().artists, [id]: page } }),
      (e) => shows('artist', id) && set({ pageError: errorText(e) }),
    );
  },

  openLink(text) {
    const link = parseMusicLink(text);
    if (!link) return false;
    useTabs.getState().openSection('youtube');
    if (link.provider === 'youtube' && link.kind === 'album') return get().openAlbum(link.id), true;
    if (link.provider === 'youtube' && link.kind === 'artist') return get().openArtist(link.id), true;
    const id = `${link.provider}:${link.kind}:${link.id}`;
    set({ stack: [...get().stack.filter((v) => !(v.kind === 'link' && v.id === id)), { kind: 'link', id }], pageError: null });
    const known = get().links[id];
    if (known && !known.error) return true; // already read (or being read): shown as it is
    const patch = (p: Partial<LinkImport>) => set({ links: { ...get().links, [id]: { ...get().links[id]!, ...p } } });
    set({ links: { ...get().links, [id]: { url: text.trim(), data: null, error: null, matches: [] } } });
    window.chud.youtube.link(link).then(
      (data) => {
        if (data.kind === 'artist' && data.artistId) {
          // a Spotify artist: its YouTube Music page takes the link's place
          set({ stack: get().stack.filter((v) => !(v.kind === 'link' && v.id === id)) });
          get().openArtist(data.artistId);
          return;
        }
        patch({ data, matches: data.tracks ?? data.wanted!.map(() => undefined) });
        if (data.wanted) void matchAll(id, data.wanted);
      },
      (e) => patch({ error: errorText(e) }),
    );
    return true;
  },

  async findArtist(name) {
    useTabs.getState().openSection('youtube');
    try {
      const id = await window.chud.youtube.findArtist(name);
      if (id) return get().openArtist(id);
    } catch {
      /* offline: the search below says so */
    }
    void get().search(name, 'artist');
  },

  back() {
    const stack = get().stack;
    if (stack.length > 1) set({ stack: stack.slice(0, -1), pageError: null });
  },
}));

/** Is this page the one on screen (not one that was left since)? */
function shows(kind: 'album' | 'artist', id: string): boolean {
  const v = useYouTube.getState().stack.at(-1);
  return v?.kind === kind && v.id === id;
}

/**
 * Looks tracks up on YouTube Music (the ones numbered in `todo`), 4 at a time; `got` receives each
 * answer, null when no version is close enough. A track that gets no answer is asked for once more
 * after a moment. If YouTube answered about others asked for later, this one counts as not found;
 * if it answers nothing any more (no connection, refused for a while), the search stops there and
 * throws why.
 */
async function matchEach(wanted: WantedTrack[], todo: number[], got: (i: number, found: Track | null) => void): Promise<void> {
  const failed: { i: number; at: number; why: unknown }[] = [];
  let answeredTo = 0; // when the latest question that got an answer was asked
  const silent = () => failed.filter((f) => f.at >= answeredTo);
  const ask = async (i: number) => {
    const over = silent();
    if (over.length >= 4) throw over[0]!.why;
    const at = performance.now();
    const found = await window.chud.youtube.match(wanted[i]!);
    answeredTo = Math.max(answeredTo, at);
    return found;
  };
  const worker = async () => {
    for (let i = todo.shift(); i !== undefined && silent().length < 4; i = todo.shift()) {
      const n = i;
      let at = 0;
      try {
        got(n, await ask(n).catch(async () => {
          at = performance.now();
          await new Promise((r) => setTimeout(r, 1500));
          return ask(n);
        }));
      } catch (why) {
        failed.push({ i: n, at, why });
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  const left = silent();
  for (const f of failed) if (!left.includes(f)) got(f.i, null);
  if (left.length) throw left[0]!.why;
}

/** Fills the page of a pasted link, from where it stopped if it did. */
async function matchAll(id: string, wanted: WantedTrack[]): Promise<void> {
  const patch = (p: (entry: LinkImport) => Partial<LinkImport>) => {
    const { links } = useYouTube.getState();
    if (links[id]) useYouTube.setState({ links: { ...links, [id]: { ...links[id], ...p(links[id]) } } });
  };
  patch(() => ({ stopped: null }));
  const todo = (useYouTube.getState().links[id]?.matches ?? []).flatMap((m, i) => (m === undefined ? [i] : []));
  await matchEach(wanted, todo, (i, found) => patch((entry) => ({ matches: entry.matches.map((m, k) => (k === i ? found : m)) }))).catch((e) => patch(() => ({ stopped: errorText(e) })));
}

export function resumeLink(id: string): void {
  const entry = useYouTube.getState().links[id];
  if (entry?.stopped && entry.data?.wanted) void matchAll(id, entry.data.wanted);
}

/**
 * "Start mix (Online)" on a local file: the same song is looked up on YouTube Music (title,
 * artist, duration: the matcher used for pasted links) and its mix starts, as for a YouTube track.
 */
export async function startMixOnline(track: Track): Promise<void> {
  const artists = (track.artist ?? '').split(/\s*(?:,|;|&|\bfeat\.?|\bft\.?)\s*/i).filter(Boolean);
  toast({ title: tr('mix.searching'), body: [track.title, track.artist].filter(Boolean).join(' — ') });
  const found = await window.chud.youtube.match({ title: track.title, artists, durationSec: track.durationSec ?? null }).catch((e) => errorText(e));
  if (typeof found === 'string') {
    toast({ kind: 'error', title: tr('yt.mixUnavailable'), body: found });
    return;
  }
  if (!found?.videoId) {
    toast({ kind: 'error', title: tr('mix.notFound'), body: track.title });
    return;
  }
  await startMix(found);
}

/**
 * YouTube Music's native "Start radio" for this track, in its own tab, played from the seed.
 * avoid: the tracks of the mix being replaced ("New mix"), so the new one differs.
 */
export async function startMix(seed: Track, avoid?: Track[]): Promise<void> {
  if (!seed.videoId) return;
  try {
    const mix = await window.chud.youtube.mix(seed.videoId, avoid?.flatMap((t) => (t.videoId ? [t.videoId] : [])));
    if (!mix.tracks.length) throw new Error(tr('yt.mixEmpty'));
    const tabId = useTabs.getState().openMix(seed, mix.tracks);
    usePlayer.getState().playFrom(tabId, tr('mix.title', { title: seed.title }), mix.tracks, 0);
  } catch (e) {
    toast({ kind: 'error', title: tr('yt.mixUnavailable'), body: errorText(e) });
  }
}

/**
 * A YouTube / YouTube Music / Spotify link pasted into an empty playlist: its tracks, found on
 * YouTube Music (Spotify ones through the same matcher as pasted links), are added in order.
 * `progress` follows the matching; resolves with how many were added, how many were not found, and
 * why it stopped before the end, if it did (what was found by then is added).
 */
export async function importLinkIntoPlaylist(playlistId: number, text: string, progress: (done: number, total: number) => void): Promise<{ added: number; missed: number; title: string; stopped?: string }> {
  const link = parseMusicLink(text);
  if (!link || link.kind === 'artist') throw new Error(tr('pl.linkUnsupported'));
  let title: string;
  let stopped: string | undefined;
  let found: (Track | null | undefined)[];
  if (link.provider === 'youtube' && link.kind === 'album') {
    const page = await window.chud.youtube.album(link.id);
    title = page.title;
    found = page.tracks;
  } else {
    const data = await window.chud.youtube.link(link);
    title = data.title;
    if (data.tracks) found = data.tracks;
    else {
      const wanted = data.wanted ?? [];
      const matches = new Array<Track | null | undefined>(wanted.length).fill(undefined);
      found = matches;
      let done = 0;
      progress(0, wanted.length);
      await matchEach(wanted, [...wanted.keys()], (i, t) => {
        matches[i] = t;
        progress(++done, wanted.length);
      }).catch((e) => (stopped = errorText(e)));
    }
  }
  const tracks = found.filter((t): t is Track => !!t?.videoId);
  if (tracks.length) await window.chud.playlists.addTracks(playlistId, tracks);
  return { added: tracks.length, missed: found.filter((t) => t === null).length, title, stopped };
}
