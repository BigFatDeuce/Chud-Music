import { backup as copyDatabase, DatabaseSync, type StatementSync } from 'node:sqlite';
import { join } from 'node:path';
import { copyFileSync, existsSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { log } from './log';
import { backupsDir, userDataDir } from './paths';

// SQLite through Node's built-in driver (no native module to rebuild for Electron/Linux).
// WAL + transactions keep playlists safe on a crash; every schema upgrade is preceded by a
// full backup so an update can never cost the user their data. A copy is also made once a week,
// and a database found damaged (disk error, power cut) is put aside and the last copy takes over.

const MIGRATIONS: string[] = [
  // v1 — base schema
  `
  CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);

  CREATE TABLE tracks (
    id            TEXT PRIMARY KEY,               -- local:<path> | yt:<videoId>
    source        TEXT NOT NULL CHECK (source IN ('local', 'youtube')),
    path          TEXT,                           -- local only
    file_size     INTEGER,
    mtime_ms      INTEGER,
    yt_video_id   TEXT,                           -- youtube only
    title         TEXT NOT NULL,
    artist        TEXT,
    album         TEXT,
    album_artist  TEXT,
    duration_sec  REAL,
    codec         TEXT,
    cover_ref     TEXT,
    available     INTEGER NOT NULL DEFAULT 1,
    added_at      INTEGER NOT NULL,
    last_played_at INTEGER,
    play_count    INTEGER NOT NULL DEFAULT 0,
    CHECK ((source = 'local' AND path IS NOT NULL AND yt_video_id IS NULL)
        OR (source = 'youtube' AND yt_video_id IS NOT NULL AND path IS NULL))
  );
  CREATE INDEX tracks_artist ON tracks(artist);
  CREATE INDEX tracks_album ON tracks(album);
  CREATE INDEX tracks_added ON tracks(added_at);

  CREATE TABLE library_folders (path TEXT PRIMARY KEY, added_at INTEGER NOT NULL);

  CREATE TABLE playlists (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  -- position-ordered; the same track may appear several times (rowid keeps entries distinct)
  CREATE TABLE playlist_items (
    playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
    position    INTEGER NOT NULL,
    track_id    TEXT NOT NULL REFERENCES tracks(id),
    added_at    INTEGER NOT NULL
  );
  CREATE INDEX playlist_items_order ON playlist_items(playlist_id, position);

  CREATE TABLE play_history (track_id TEXT NOT NULL, played_at INTEGER NOT NULL, context TEXT);
  CREATE INDEX play_history_time ON play_history(played_at);
  `,
  // v2 — library columns; playlist entries get a stable id (duplicates, drag & drop)
  `
  ALTER TABLE tracks ADD COLUMN in_library INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE tracks ADD COLUMN track_no INTEGER;
  ALTER TABLE tracks ADD COLUMN disc_no INTEGER;
  ALTER TABLE tracks ADD COLUMN year INTEGER;
  ALTER TABLE tracks ADD COLUMN genre TEXT;
  CREATE INDEX tracks_in_library ON tracks(in_library);
  CREATE INDEX tracks_path ON tracks(path);

  CREATE TABLE playlist_items_v2 (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
    position    INTEGER NOT NULL,
    track_id    TEXT NOT NULL REFERENCES tracks(id),
    added_at    INTEGER NOT NULL
  );
  INSERT INTO playlist_items_v2 (playlist_id, position, track_id, added_at)
    SELECT playlist_id, position, track_id, added_at FROM playlist_items ORDER BY playlist_id, position;
  DROP TABLE playlist_items;
  ALTER TABLE playlist_items_v2 RENAME TO playlist_items;
  CREATE INDEX playlist_items_order ON playlist_items(playlist_id, position);
  CREATE INDEX playlist_items_track ON playlist_items(track_id);
  `,
  // v3 — files the user removed from the library (by path: rescans must not bring them back)
  `
  CREATE TABLE library_exclusions (path TEXT PRIMARY KEY COLLATE NOCASE, excluded_at INTEGER NOT NULL);
  `,
  // v4 — seconds actually listened, by day / hour / track (radio included), for the statistics.
  // A snapshot of title/artist/album is kept: radio stations and YouTube tracks may have no row.
  `
  CREATE TABLE listen_log (
    day     TEXT NOT NULL,
    hour    INTEGER NOT NULL,
    key     TEXT NOT NULL,
    source  TEXT NOT NULL,
    title   TEXT NOT NULL,
    artist  TEXT,
    album   TEXT,
    seconds INTEGER NOT NULL,
    PRIMARY KEY (day, hour, key)
  );
  CREATE INDEX listen_log_day ON listen_log(day);
  `,
  // v5 — covers found online for local files without one (Library › … › Find missing covers).
  // Kept apart from tracks.cover_ref, which a rescan rewrites from the file itself.
  `
  CREATE TABLE found_covers (
    track_id TEXT PRIMARY KEY,
    ref      TEXT NOT NULL,
    kind     TEXT NOT NULL,
    found_at INTEGER NOT NULL
  );
  `,
  // v6 — speed. The scan looks paths up case-insensitively (one lookup per file found: without
  // this index, each one read the whole table); history lookups by track (which tracks are still
  // referenced, recently played).
  `
  CREATE INDEX tracks_path_nocase ON tracks(path COLLATE NOCASE);
  CREATE INDEX play_history_track ON play_history(track_id, played_at);
  `,
  // v7 — tracks taken out of "Recently played" / "Recently added" by hand (right-click). The
  // history and the library stay as they are (stats keep counting); a track played again, or
  // added again, after `at` comes back.
  `
  CREATE TABLE recent_hidden (
    track_id TEXT NOT NULL,
    list     TEXT NOT NULL,
    at       INTEGER NOT NULL,
    PRIMARY KEY (track_id, list)
  );
  `,
  // v8 — a library folder can be left unscanned (Settings › Library): its tracks stay as they
  // are, nothing reads the folder (no startup scan, no watcher, not in Rescan).
  `
  ALTER TABLE library_folders ADD COLUMN scan INTEGER NOT NULL DEFAULT 1;
  `,
  // v9 — playlists: a picture chosen by hand (a file of the app's own folder), and smart playlists
  // (their description as JSON, shared/smart.ts; no items of their own). Loudness of local files
  // (volume normalisation), kept apart from the tracks: files opened one by one have one too.
  `
  ALTER TABLE playlists ADD COLUMN cover TEXT;
  ALTER TABLE playlists ADD COLUMN smart TEXT;
  CREATE TABLE loudness (
    track_id   TEXT PRIMARY KEY,
    stamp      TEXT NOT NULL,                     -- size:mtime of the file it is about
    track_gain REAL,
    track_peak REAL,
    album_gain REAL,
    album_peak REAL,
    source     TEXT NOT NULL
  );
  `,
];

export function getDb(): DatabaseSync {
  if (!db) throw new Error('Database not open');
  return db;
}

// Prepared once, reused: the same queries run thousands of times (scans, reloads, plays).
const statements = new Map<string, StatementSync>();
/** A prepared statement for this SQL, compiled on first use. */
export function sql(text: string): StatementSync {
  let st = statements.get(text);
  if (!st) {
    st = getDb().prepare(text);
    statements.set(text, st);
  }
  return st;
}

/** Runs `fn` in a transaction; rolls back on error. Called inside another one, it is part of it. */
export function tx<T>(fn: () => T): T {
  const d = getDb();
  if (d.isTransaction) return fn();
  d.exec('BEGIN');
  try {
    const r = fn();
    d.exec('COMMIT');
    return r;
  } catch (e) {
    // (a full disk ends the transaction by itself: rolling back again would hide the real error)
    if (d.isTransaction) d.exec('ROLLBACK');
    throw e;
  }
}

/** Accents and case ignored (smart playlists; also an SQL function of that name). */
// A smart playlist asks this of every track of the library: plain text takes the short way, and
// what comes back often (artists, genres) is remembered.
const folded = new Map<string, string>();
export function fold(s: string): string {
  let f = folded.get(s);
  if (f === undefined) {
    // eslint-disable-next-line no-control-regex
    f = /^[\x00-\x7f]*$/.test(s) ? s.toLowerCase() : s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    if (folded.size > 20_000) folded.clear();
    folded.set(s, f);
  }
  return f;
}

const KEEP_BACKUPS = 5;
let db: DatabaseSync | null = null;

const databaseFile = () => join(userDataDir(), 'chud.db');

/** The database was damaged: where it was put aside, and the date of the copy that replaces it. */
export interface Recovery {
  damaged: string;
  backup: Date | null;
}

/** Opens the database. When it is damaged, the last good copy takes over (or an empty one). */
export function openDatabase(): Recovery | null {
  const file = databaseFile();
  try {
    // (an empty file with copies next to it: cut short by a crash, not a first start)
    if (statSync(file, { throwIfNoEntry: false })?.size === 0 && backups().length) throw new Damaged('empty file');
    open(file);
    return null;
  } catch (e) {
    closeDatabase();
    if (!isDamaged(e)) throw e;
    log('error', 'main', `database damaged (${e instanceof Error ? e.message : String(e)})`);
  }
  // put aside, never deleted: someone may be able to read more of it than we can
  const damaged = `${file}.damaged-${stamp()}`;
  for (const part of ['', '-wal', '-shm']) if (existsSync(file + part)) renameSync(file + part, damaged + part);
  for (const copy of backups()) {
    try {
      copyFileSync(copy.path, file);
      open(file);
      const { quick_check: state } = getDb().prepare('PRAGMA quick_check(1)').get() as { quick_check: string };
      if (state !== 'ok') throw new Damaged(state);
      log('warn', 'main', `database replaced by the copy ${copy.path}`);
      return { damaged, backup: new Date(copy.at) };
    } catch (e) {
      log('warn', 'main', `copy not usable: ${copy.path} (${e instanceof Error ? e.message : String(e)})`);
      closeDatabase();
      for (const part of ['', '-wal', '-shm']) rmSync(file + part, { force: true }); // our own copy of it
    }
  }
  open(file);
  return { damaged, backup: null };
}

class Damaged extends Error {}
/** SQLITE_CORRUPT or SQLITE_NOTADB; anything else (disk full, no permission, locked) may pass. */
const isDamaged = (e: unknown) => e instanceof Damaged || [11, 26].includes(((e as { errcode?: number }).errcode ?? 0) & 0xff);
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');

function open(file: string): void {
  const existed = existsSync(file);
  db = new DatabaseSync(file, { timeout: 3000 }); // (a backup program may be reading it)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA synchronous = NORMAL;');
  db.function('fold', { deterministic: true }, (s) => fold(String(s ?? '')));

  const current = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
  if (current < MIGRATIONS.length) {
    if (existed && current > 0) backup(db, current);
    for (let v = current; v < MIGRATIONS.length; v++) {
      db.exec('BEGIN');
      try {
        db.exec(MIGRATIONS[v]!);
        db.exec(`PRAGMA user_version = ${v + 1}`);
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    }
  }
  db.exec(WATCH_TRACKS);
}

// Which tracks changed since the interface last asked (library.ts, changes()): it is sent those,
// never the whole library again. Kept by the database itself, so no write can be forgotten;
// temporary: it is empty at each start, when the interface reads everything.
const WATCHED = ['path', 'file_size', 'title', 'artist', 'album', 'album_artist', 'duration_sec', 'codec', 'cover_ref', 'available', 'added_at', 'last_played_at', 'play_count', 'in_library', 'track_no', 'disc_no', 'year', 'genre'];
// Not "INSERT OR IGNORE": under a statement that settles its own conflicts (ON CONFLICT … DO
// UPDATE), SQLite drops that clause inside the triggers. The second change of a track failed, and
// the whole scan with it.
const note = (id: string): string => `BEGIN INSERT INTO changed_tracks SELECT ${id} WHERE NOT EXISTS (SELECT 1 FROM changed_tracks WHERE id = ${id}); END;`;
const WATCH_TRACKS = `
  CREATE TEMP TABLE changed_tracks (id TEXT PRIMARY KEY) WITHOUT ROWID;
  CREATE TEMP TRIGGER tracks_in AFTER INSERT ON main.tracks ${note('NEW.id')}
  CREATE TEMP TRIGGER tracks_out AFTER DELETE ON main.tracks ${note('OLD.id')}
  CREATE TEMP TRIGGER tracks_up AFTER UPDATE ON main.tracks WHEN ${WATCHED.map((c) => `OLD.${c} IS NOT NEW.${c}`).join(' OR ')} ${note('NEW.id')}
  CREATE TEMP TRIGGER covers_in AFTER INSERT ON main.found_covers ${note('NEW.track_id')}
  CREATE TEMP TRIGGER covers_up AFTER UPDATE ON main.found_covers ${note('NEW.track_id')}
  CREATE TEMP TRIGGER covers_out AFTER DELETE ON main.found_covers ${note('OLD.track_id')}
`;

/** Every copy of the database, the most recent first. */
function backups(): { path: string; at: number; weekly: boolean }[] {
  return readdirSync(backupsDir())
    .filter((f) => /^chud-.*\.db$/.test(f))
    .map((f) => ({ path: join(backupsDir(), f), at: statSync(join(backupsDir(), f)).mtimeMs, weekly: f.startsWith('chud-weekly') }))
    .sort((a, b) => b.at - a.at);
}

/** Before a schema upgrade. */
function backup(d: DatabaseSync, version: number): void {
  const target = join(backupsDir(), `chud-v${version}-${stamp()}.db`);
  d.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
  for (const old of backups().filter((b) => !b.weekly).slice(KEEP_BACKUPS)) rmSync(old.path, { force: true });
}

// Two of them: a database damaged unnoticed is copied as it is, and must not replace the last good copy.
const WEEKLY = 'chud-weekly.db';
const WEEKLY_BEFORE = 'chud-weekly-before.db';
const WEEK = 7 * 24 * 3600 * 1000;

let copying: Promise<void> | null = null;
/** The weekly copy being made, if any: the database is not closed under it. */
export const backupDone = (): Promise<void> => copying ?? Promise.resolve();

/** Once a week: one more copy, in the background (off the main thread, a few pages at a time). */
export function weeklyBackup(): Promise<void> {
  return (copying ??= copyOnce().finally(() => (copying = null)));
}

async function copyOnce(): Promise<void> {
  const target = join(backupsDir(), WEEKLY);
  const last = statSync(target, { throwIfNoEntry: false })?.mtimeMs ?? 0;
  if (Math.abs(Date.now() - last) < WEEK) return;
  const part = `${target}.part`;
  try {
    rmSync(part, { force: true });
    await copyDatabase(getDb(), part, { rate: 200 });
    if (last) renameSync(target, join(backupsDir(), WEEKLY_BEFORE));
    renameSync(part, target);
    log('info', 'main', 'weekly copy of the database made');
  } catch (e) {
    log('warn', 'main', `weekly copy of the database: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export function kvGet<T>(key: string): T | null {
  const row = sql('SELECT value FROM kv WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? (JSON.parse(row.value) as T) : null;
}

export function kvSet(key: string, value: unknown): void {
  sql('INSERT INTO kv(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value));
}

export function closeDatabase(): void {
  statements.clear();
  db?.close();
  db = null;
}
