import Database from "better-sqlite3";
import path from "node:path";

let _db: Database.Database | null = null;

export function getDbPath(): string {
  const p = process.env.SCHOOLTV_DB_PATH || "../Schooltv-search/data/schooltv.db";
  return path.resolve(process.cwd(), p);
}

/**
 * Klasflix-videobibliotheek — uitsluitend LEZEN. readonly:true is een harde
 * vangrail: dit project mag die database nooit wijzigen (zie BOUWPLAN G2).
 */
export function getDb(): Database.Database {
  if (_db) return _db;
  const db = new Database(getDbPath(), { readonly: true, fileMustExist: true });
  db.pragma("busy_timeout = 5000");
  // Zelfde leesprestatie-tuning als Klasflix' eigen db.ts: ruime page-cache en
  // memory-mapped I/O — zonder dit duren tag-queries op deze ~700MB-database
  // seconden i.p.v. milliseconden.
  db.pragma("cache_size = -64000");
  db.pragma("mmap_size = 268435456");
  db.pragma("temp_store = MEMORY");
  _db = db;
  return db;
}
