import Database from "better-sqlite3";
import * as sqliteVec from "sqlite-vec";
import path from "node:path";
import fs from "node:fs";

export const EMBED_DIM = 384; // multilingual-e5-small

let _db: Database.Database | null = null;

export function getDbPath(): string {
  const p = process.env.DB_PATH || "./data/schooltv.db";
  return path.resolve(process.cwd(), p);
}

export function getDb(): Database.Database {
  if (_db) return _db;
  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("synchronous = NORMAL");
  // Meerdere scripts (harvest-daemons, handmatige runs) schrijven soms tegelijk —
  // zonder busy_timeout faalt de tweede schrijver meteen met SQLITE_BUSY i.p.v.
  // even te wachten tot de lock vrijkomt.
  db.pragma("busy_timeout = 60000");
  db.pragma("foreign_keys = ON");
  // Prestatie-tuning voor een grote (~700MB) read-heavy database:
  // ~64MB page-cache en 256MB memory-mapped I/O schelen merkbaar bij zoeken.
  db.pragma("cache_size = -64000");
  db.pragma("mmap_size = 268435456");
  db.pragma("temp_store = MEMORY");

  let vecLoaded = true;
  try {
    sqliteVec.load(db);
  } catch (err) {
    vecLoaded = false;
    console.warn(
      "[db] sqlite-vec kon niet geladen worden; semantisch zoeken is uitgeschakeld.",
      (err as Error).message,
    );
  }
  (db as Database.Database & { vecEnabled?: boolean }).vecEnabled = vecLoaded;

  _db = db;
  return db;
}

export function vecEnabled(db: Database.Database): boolean {
  return (db as Database.Database & { vecEnabled?: boolean }).vecEnabled !== false;
}

export function vecSegmentsEnabled(db: Database.Database): boolean {
  if (!vecEnabled(db)) return false;
  const row = db
    .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='vec_segments'`)
    .get();
  return !!row;
}

// Detecteer en herstel een verouderd schema (bv. oude UNIQUE(url)) door de
// (herbouwbare) tabellen te droppen. De data wordt toch opnieuw opgebouwd door de pipeline.
function migrateIfNeeded(db: Database.Database): void {
  const row = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name='items'`)
    .get() as { sql: string } | undefined;
  if (!row) return;
  const stale = /url\s+text\s+unique/i.test(row.sql);
  if (stale) {
    console.warn("[db] verouderd schema gedetecteerd; tabellen worden herbouwd.");
    db.exec(`
      DROP TABLE IF EXISTS items_fts;
      DROP TABLE IF EXISTS vec_items;
      DROP TABLE IF EXISTS tags;
      DROP TABLE IF EXISTS items;
    `);
  }
}

export function initSchema(db: Database.Database): void {
  migrateIfNeeded(db);
  db.exec(`
    CREATE TABLE IF NOT EXISTS items (
      id           TEXT PRIMARY KEY,
      url          TEXT NOT NULL,
      media_type   TEXT NOT NULL DEFAULT 'video',
      title        TEXT NOT NULL DEFAULT '',
      description  TEXT NOT NULL DEFAULT '',
      theme        TEXT,
      thumbnail    TEXT,
      player_loc   TEXT,
      npo_id       TEXT,
      duration     INTEGER,
      lastmod      TEXT,
      level        TEXT NOT NULL DEFAULT 'unknown',
      source       TEXT,
      ai_summary   TEXT,
      ai_difficulty TEXT,
      ai_age_min   INTEGER,
      ai_age_max   INTEGER,
      ai_level     TEXT,
      enriched_at  TEXT,
      ingested_at  TEXT DEFAULT (datetime('now')),
      updated_at   TEXT DEFAULT (datetime('now')),
      content_source TEXT NOT NULL DEFAULT 'schooltv',
      youtube_id   TEXT,
      youtube_channel TEXT
    );

    CREATE TABLE IF NOT EXISTS tags (
      item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
      kind    TEXT NOT NULL,
      value   TEXT NOT NULL,
      slug    TEXT NOT NULL,
      source  TEXT NOT NULL DEFAULT 'schooltv',
      PRIMARY KEY (item_id, kind, slug)
    );

    CREATE INDEX IF NOT EXISTS idx_tags_kind_slug ON tags(kind, slug);
    CREATE INDEX IF NOT EXISTS idx_items_level ON items(level);
    CREATE INDEX IF NOT EXISTS idx_items_media_type ON items(media_type);
    CREATE INDEX IF NOT EXISTS idx_items_ingested_at ON items(ingested_at);

    CREATE VIRTUAL TABLE IF NOT EXISTS items_fts USING fts5(
      item_id UNINDEXED,
      title,
      description,
      theme,
      tags,
      tokenize = 'unicode61 remove_diacritics 2'
    );

    -- Transcripties. status: 'ok' | 'none' | 'failed'. source: 'npo' | 'whisper'.
    CREATE TABLE IF NOT EXISTS transcripts (
      item_id    TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
      npo_id     TEXT,
      status     TEXT NOT NULL DEFAULT 'none',
      source     TEXT NOT NULL DEFAULT 'npo',
      cue_count  INTEGER NOT NULL DEFAULT 0,
      full_text  TEXT,
      fetched_at TEXT DEFAULT (datetime('now'))
    );

    -- Doorzoekbare fragmenten (± 30s) met begin/eind in seconden.
    CREATE TABLE IF NOT EXISTS segments (
      id      INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
      idx     INTEGER NOT NULL,
      start   REAL NOT NULL,
      end     REAL NOT NULL,
      text    TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_segments_item ON segments(item_id);

    CREATE VIRTUAL TABLE IF NOT EXISTS segments_fts USING fts5(
      segment_id UNINDEXED,
      item_id UNINDEXED,
      start UNINDEXED,
      text,
      tokenize = 'unicode61 remove_diacritics 2'
    );
  `);

  // Migratie: 'source'-kolom toevoegen aan bestaande transcripts-tabel.
  const tcols = db.prepare(`PRAGMA table_info(transcripts)`).all() as { name: string }[];
  if (tcols.length && !tcols.some((c) => c.name === "source")) {
    db.exec(`ALTER TABLE transcripts ADD COLUMN source TEXT NOT NULL DEFAULT 'npo'`);
  }

  const icols = db.prepare(`PRAGMA table_info(items)`).all() as { name: string }[];
  const inames = new Set(icols.map((c) => c.name));
  if (icols.length && !inames.has("content_source")) {
    db.exec(`ALTER TABLE items ADD COLUMN content_source TEXT NOT NULL DEFAULT 'schooltv'`);
  }
  if (icols.length && !inames.has("youtube_id")) {
    db.exec(`ALTER TABLE items ADD COLUMN youtube_id TEXT`);
  }
  if (icols.length && !inames.has("youtube_channel")) {
    db.exec(`ALTER TABLE items ADD COLUMN youtube_channel TEXT`);
  }
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_items_content_source ON items(content_source);
    CREATE INDEX IF NOT EXISTS idx_items_youtube_id ON items(youtube_id);
    UPDATE items SET content_source = 'schooltv' WHERE content_source IS NULL OR content_source = '';
  `);

  if (vecEnabled(db)) {
    try {
      db.exec(
        `CREATE VIRTUAL TABLE IF NOT EXISTS vec_items USING vec0(embedding float[${EMBED_DIM}]);`,
      );
      db.exec(
        `CREATE VIRTUAL TABLE IF NOT EXISTS vec_segments USING vec0(embedding float[${EMBED_DIM}]);`,
      );
    } catch (err) {
      console.warn("[db] kon vector-tabellen niet aanmaken:", (err as Error).message);
    }
  }
}

export function resetIndexes(db: Database.Database): void {
  db.exec(`DELETE FROM items_fts;`);
  if (vecEnabled(db)) {
    try {
      db.exec(`DELETE FROM vec_items;`);
      db.exec(`DELETE FROM vec_segments;`);
    } catch {
      /* tabel bestaat mogelijk niet */
    }
  }
}
