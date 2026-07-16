import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";

// Eigen database van dit project (klassen, rooster, wachtrijen, lessen).
// Bewust volledig gescheiden van Klasflix' eigen databases — zie
// docs/BOUWPLAN.md (harde regels G2/G3). Migratie-mechanisme volgt 1-op-1
// het patroon van Klasflix' database-laag.

let _db: Database.Database | null = null;

export type Migration = {
  version: number;
  name: string;
  sql: string;
};

export function getLeerlijnDbPath(): string {
  const p = process.env.LEERLIJN_DB_PATH || "./data/leerlijn.db";
  return path.resolve(process.cwd(), p);
}

export function getLeerlijnDb(): Database.Database {
  if (_db) return _db;
  const dbPath = getLeerlijnDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("synchronous = NORMAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  _db = db;
  applyPendingMigrations(db);
  return db;
}

function applyPendingMigrations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT DEFAULT (datetime('now'))
    );
  `);

  const applied = new Set(
    (db.prepare("SELECT version FROM _migrations").all() as { version: number }[]).map(
      (r) => r.version,
    ),
  );

  for (const m of migrations) {
    if (applied.has(m.version)) continue;
    const applyMigration = db.transaction(() => {
      db.exec(m.sql);
      db.prepare("INSERT INTO _migrations (version, name) VALUES (?, ?)").run(
        m.version,
        m.name,
      );
    });
    applyMigration();
    console.log(`[leerlijn-db] migratie ${m.version} toegepast: ${m.name}`);
  }
}

const migrations: Migration[] = [
  {
    version: 1,
    name: "init_leerlijn",
    sql: `
      CREATE TABLE IF NOT EXISTS klassen (
        id            TEXT PRIMARY KEY,
        owner_user_id TEXT,                -- NULL zolang er geen login is (bewust, zie PROMPT-voor-fable.md)
        naam          TEXT NOT NULL,
        groepen       TEXT NOT NULL,       -- JSON-array, bv. ["Groep 5"]; combiklas later ["Groep 5","Groep 6"]
        notitie       TEXT,                -- gedeelde overdracht-notitie voor duo/invaller
        created_at    TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS rooster_slots (
        id         TEXT PRIMARY KEY,
        klas_id    TEXT NOT NULL REFERENCES klassen(id) ON DELETE CASCADE,
        weekdag    INTEGER NOT NULL CHECK (weekdag BETWEEN 1 AND 5),  -- 1=maandag .. 5=vrijdag
        start_tijd TEXT NOT NULL,          -- "09:00"
        eind_tijd  TEXT,
        soort      TEXT NOT NULL CHECK (soort IN ('vak','overig')),
        vak        TEXT,                   -- leergebied-naam, verplicht bij soort='vak'
        label      TEXT,                   -- "Pauze"/"Gym"/"Stillezen", verplicht bij soort='overig'
        widget     TEXT CHECK (widget IN ('timer','stoplicht') OR widget IS NULL)
      );
      CREATE INDEX IF NOT EXISTS idx_rooster_klas ON rooster_slots(klas_id, weekdag, start_tijd);

      CREATE TABLE IF NOT EXISTS lessons (
        id            TEXT PRIMARY KEY,
        item_id       TEXT NOT NULL,       -- video-ID in schooltv.db; GEEN foreign key mogelijk (andere database)
        item_title    TEXT NOT NULL,
        leergebied    TEXT NOT NULL,
        groep         TEXT NOT NULL,
        thema         TEXT,                -- vrije thema-naam, bv. "Je lichaam"
        blocks        TEXT NOT NULL,       -- JSON LessonBlock[]
        worksheet_ids TEXT NOT NULL DEFAULT '[]',
        created_at    TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS worksheets (
        id         TEXT PRIMARY KEY,
        item_id    TEXT NOT NULL,
        item_title TEXT NOT NULL,
        config     TEXT NOT NULL,
        questions  TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS queue_items (
        id          TEXT PRIMARY KEY,
        klas_id     TEXT NOT NULL REFERENCES klassen(id) ON DELETE CASCADE,
        vak         TEXT NOT NULL,
        positie     INTEGER NOT NULL,
        lesson_id   TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
        status      TEXT NOT NULL DEFAULT 'wachtend'
                    CHECK (status IN ('wachtend','bezig','afgerond','overgeslagen')),
        laatst_blok INTEGER,               -- hervatpunt (blok-index) bij status='bezig'
        afgerond_op TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_queue_klas_vak ON queue_items(klas_id, vak, positie);

      CREATE TABLE IF NOT EXISTS dag_overrides (
        id                TEXT PRIMARY KEY,
        klas_id           TEXT NOT NULL REFERENCES klassen(id) ON DELETE CASCADE,
        datum             TEXT NOT NULL,   -- "2026-07-16"
        slot_id           TEXT NOT NULL REFERENCES rooster_slots(id) ON DELETE CASCADE,
        actie             TEXT NOT NULL CHECK (actie IN ('overgeslagen','vervangen')),
        vervang_lesson_id TEXT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_override_uniek ON dag_overrides(klas_id, datum, slot_id);
    `,
  },
];
