import { getDb } from "@/lib/db";
import { slugify } from "@/lib/slug";
import type { ContentSource, Level, MediaType, SearchItem } from "@/lib/types";

// Simpele, read-only queries op de Klasflix-videobibliotheek. Bewust géén
// hybride AI-zoekfunctie (embeddings/sqlite-vec) — voor "kies een video bij
// dit vak en deze groep" zijn tag-queries genoeg (zie PROMPT-voor-fable.md).

type ItemRow = {
  id: string;
  url: string;
  media_type: string;
  title: string;
  description: string | null;
  theme: string | null;
  thumbnail: string | null;
  player_loc: string | null;
  duration: number | null;
  level: string;
  ai_summary: string | null;
  ai_difficulty: string | null;
  content_source: string | null;
  youtube_id: string | null;
  youtube_channel: string | null;
};

const ITEM_COLS = `i.id, i.url, i.media_type, i.title, i.description, i.theme, i.thumbnail,
  i.player_loc, i.duration, i.level, i.ai_summary, i.ai_difficulty,
  i.content_source, i.youtube_id, i.youtube_channel`;

// Volledig SearchItem-vormig zodat de gekopieerde InteractiveLessonPlayer en
// LessonEditor er direct mee werken; velden die dit project niet gebruikt
// blijven leeg.
function mapItem(row: ItemRow, extra?: { leergebieden?: string[]; groups?: string[] }): SearchItem {
  return {
    id: row.id,
    url: row.url,
    mediaType: row.media_type as MediaType,
    title: row.title,
    description: row.description ?? "",
    theme: row.theme,
    thumbnail: row.thumbnail,
    playerLoc: row.player_loc,
    duration: row.duration,
    level: row.level as Level,
    aiSummary: row.ai_summary,
    aiDifficulty: row.ai_difficulty,
    categories: [],
    subCategories: [],
    programs: [],
    topics: [],
    keywords: [],
    curriculum: [],
    leergebieden: extra?.leergebieden ?? [],
    groups: extra?.groups ?? [],
    contentSource: (row.content_source ?? undefined) as ContentSource | undefined,
    youtubeId: row.youtube_id,
    youtubeChannel: row.youtube_channel,
  };
}

/**
 * Video's met transcript voor een leergebied × groep (bv. "Mens en natuur" ×
 * "Groep 5"). Filtert op tag-SLUG, niet op value: tags is geïndexeerd op
 * (kind, slug) — op value filteren betekent een volledige scan en duurt
 * ruim een minuut op deze database.
 */
export function getVideosVoor(leergebied: string, groep: string, limit = 50): SearchItem[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT ${ITEM_COLS}
       FROM items i
       JOIN tags g ON g.item_id = i.id AND g.kind = 'group' AND g.slug = ?
       WHERE EXISTS (SELECT 1 FROM tags lg WHERE lg.item_id = i.id AND lg.kind = 'leergebied' AND lg.slug = ?)
         AND EXISTS (SELECT 1 FROM transcripts t WHERE t.item_id = i.id AND t.status = 'ok')
       ORDER BY i.title
       LIMIT ?`,
    )
    .all(slugify(groep), slugify(leergebied), limit) as ItemRow[];
  return rows.map((r) => mapItem(r, { leergebieden: [leergebied], groups: [groep] }));
}

export function getVideosByIds(ids: string[]): SearchItem[] {
  if (ids.length === 0) return [];
  const db = getDb();
  const placeholders = ids.map(() => "?").join(",");
  const rows = db
    .prepare(`SELECT ${ITEM_COLS} FROM items i WHERE i.id IN (${placeholders})`)
    .all(...ids) as ItemRow[];
  return rows.map((r) => mapItem(r));
}

/** Vangnet tegen "data drift": bestaat dit video-ID (nog) in schooltv.db? */
export function bestaatVideo(id: string): boolean {
  const db = getDb();
  return !!db.prepare(`SELECT 1 FROM items WHERE id = ?`).get(id);
}
