// What a player must be given before it can start in the middle of a live stream. MP3 and AAC need
// nothing: every frame stands on its own. Ogg (Opus, Vorbis, FLAC) and plain FLAC begin with
// headers, sent once on connection (and again, in Ogg, each time the station starts a new song):
// without them, what follows cannot be decoded. They are kept as the stream goes by, so that going
// back in time, resuming after a pause and recording work with these stations too.
// Nothing is imported: tests/unit/stream-head.mjs loads this file as it is.

interface Head {
  /** Offset in the stream of its first byte, and of the byte after its last one. */
  at: number;
  end: number;
  parts: Uint8Array[];
}

/** Pictures in the comments can make headers large; beyond this, something is wrong. */
const MAX_HEAD = 4 * 1024 * 1024;

export class StreamHeads {
  private kind: 'unknown' | 'ogg' | 'flac' | 'none' = 'unknown';
  private first: number[] = [];
  private heads: Head[] = [];
  /** The headers being received. */
  private open: Head | null = null;
  /** Ogg: where each page starts. */
  private pages: number[] = [];
  /** Bytes of a page or block header not whole yet, and what is left of the body after it. */
  private partial: number[] = [];
  private body = 0;
  /** Plain FLAC: the last metadata block has been seen. */
  private lastBlock = false;

  /** The bytes of the stream, as they arrive; `at`: the offset of the first one. */
  push(at: number, data: Uint8Array): void {
    if (this.kind === 'unknown') {
      // the first four bytes tell (they may come in several pieces)
      if (this.first.length) {
        data = Uint8Array.from([...this.first, ...data]);
        at -= this.first.length;
      }
      if (data.length < 4) return void (this.first = [...data]);
      this.first = [];
      const s = String.fromCharCode(...data.subarray(0, 4));
      this.kind = s === 'OggS' ? 'ogg' : s === 'fLaC' ? 'flac' : 'none';
      if (this.kind === 'flac') {
        this.open = { at, end: at + 4, parts: [data.slice(0, 4)] };
        at += 4;
        data = data.subarray(4);
      }
    }
    if (this.kind !== 'ogg' && !(this.kind === 'flac' && this.open)) return;
    for (let i = 0; i < data.length; ) {
      if (this.body > 0) {
        const n = Math.min(this.body, data.length - i);
        this.keep(data.subarray(i, i + n));
        this.body -= n;
        i += n;
        if (!this.body && this.kind === 'flac' && this.lastBlock) return this.done(at + i);
      } else {
        this.partial.push(data[i]!);
        i++;
        if (this.kind === 'ogg') this.oggHeader(at + i);
        else if (this.partial.length === 4) {
          const [flags, a, b, c] = this.partial as [number, number, number, number];
          this.lastBlock = (flags & 0x80) !== 0;
          this.body = (a << 16) | (b << 8) | c;
          this.keep(Uint8Array.from(this.partial));
          this.partial = [];
          if (!this.body && this.lastBlock) return this.done(at + i);
        }
      }
    }
  }

  /** One more byte of an Ogg page header (27 bytes, then one per segment); `next`: the offset after it. */
  private oggHeader(next: number): void {
    const h = this.partial;
    const sync = [0x4f, 0x67, 0x67, 0x53]; // "OggS"
    if (h.length <= 4 && h[h.length - 1] !== sync[h.length - 1]) {
      this.partial = h[h.length - 1] === sync[0] ? [sync[0]!] : []; // out of step: look for the next page
      return;
    }
    if (h.length < 27 || h.length < 27 + h[26]!) return;
    const at = next - h.length;
    this.pages.push(at);
    // the headers are the pages before any sound: position 0 (or none: a page inside a long comment)
    const position = h.slice(6, 14);
    const silent = position.every((b) => b === 0) || position.every((b) => b === 0xff);
    if ((h[5]! & 2) !== 0 && !this.open) this.open = { at, end: at, parts: [] }; // a new song
    else if (this.open && !silent) this.done(at);
    this.body = h.slice(27).reduce((a, b) => a + b, 0);
    this.keep(Uint8Array.from(h));
    this.partial = [];
  }

  private keep(part: Uint8Array): void {
    if (!this.open) return;
    this.open.parts.push(part.slice());
    this.open.end += part.length;
    if (this.open.end - this.open.at > MAX_HEAD) this.open = null;
  }

  private done(end: number): void {
    if (this.open) this.heads.push({ ...this.open, end });
    this.open = null;
  }

  /** The audio before `oldest` is gone: only what goes with the rest is kept. */
  trim(oldest: number): void {
    let n = 0;
    while (n < this.pages.length - 1 && this.pages[n + 1]! <= oldest) n++;
    if (n) this.pages.splice(0, n);
    while (this.heads.length > 1 && this.heads[1]!.at <= oldest) this.heads.shift();
  }

  /** The start of the page `byte` is in (the place itself for the other formats). */
  align(byte: number): number {
    if (this.kind !== 'ogg' || !this.pages.length) return byte;
    let lo = 0;
    let hi = this.pages.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.pages[mid]! <= byte) lo = mid;
      else hi = mid - 1;
    }
    return this.pages[lo]!;
  }

  /** To read from `byte` (`oldest`: the first byte still there): the headers to send first, then where to go on. */
  startAt(byte: number, oldest: number): { head: Uint8Array | null; from: number } {
    let from = this.align(byte);
    if (from < oldest) from = this.pages.find((p) => p >= oldest) ?? from; // its page is cut: the next one
    const h = this.heads.filter((x) => x.at <= from).pop();
    if (!h) return { head: null, from: this.open && this.open.at <= from ? this.open.at : from };
    // inside the headers themselves: read whole from their start, when they are still there
    if (from < h.end && h.at >= oldest) return { head: null, from: h.at };
    const head = new Uint8Array(h.parts.reduce((n, p) => n + p.length, 0));
    let n = 0;
    for (const p of h.parts) {
      head.set(p, n);
      n += p.length;
    }
    return { head, from: Math.max(from, h.end) };
  }
}
