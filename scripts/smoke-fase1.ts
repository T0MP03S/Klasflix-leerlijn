// Smoke-test Fase 1 (zie docs/BOUWPLAN.md stap 1.7):
// leerlijn.db-migratie, klas-CRUD, les-CRUD en de read-only videobron.
// Draaien: npx tsx --env-file=.env scripts/smoke-fase1.ts

import { getLeerlijnDb } from "@/lib/leerlijn-db";
import { createLesson, getLesson, updateLessonBlocks, deleteLesson } from "@/lib/lessons";
import { getVideosVoor, getVideosByIds, bestaatVideo } from "@/lib/videos";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`SMOKE FAALT: ${msg}`);
}

// 1. leerlijn.db + klas
const db = getLeerlijnDb();
const klasId = crypto.randomUUID();
db.prepare(`INSERT INTO klassen (id, naam, groepen) VALUES (?, ?, ?)`).run(
  klasId,
  "Smoke-testklas",
  JSON.stringify(["Groep 5"]),
);
assert(db.prepare(`SELECT 1 FROM klassen WHERE id = ?`).get(klasId), "klas niet teruggevonden");

// 2. les-CRUD (incl. nieuw thema-veld)
const les = createLesson({
  itemId: "smoke-item",
  itemTitle: "Smoke",
  leergebied: "Mens en natuur",
  groep: "Groep 5",
  thema: "Testthema",
  blocks: [{ type: "tekst", titel: "Lesdoel", inhoud: "Ik kan smoketesten." }],
});
assert(getLesson(les.id)?.thema === "Testthema", "les/thema niet correct opgeslagen");
const upd = updateLessonBlocks(les.id, [
  ...les.blocks,
  { type: "vraag", vraag: { type: "open", question: "Wat is 1+1?", answer: "2" } },
]);
assert(upd.ok && upd.lesson.blocks.length === 2, "blocks-update faalt");
assert(deleteLesson(les.id).ok, "les verwijderen faalt");

// 3. read-only videobron (echte schooltv.db)
const videos = getVideosVoor("Mens en natuur", "Groep 5", 5);
assert(videos.length >= 1, "geen video's gevonden voor Mens en natuur × Groep 5");
console.log(`video's gevonden (${videos.length}):`);
for (const v of videos) console.log(` - ${v.title}`);
assert(bestaatVideo(videos[0].id), "bestaatVideo faalt op bestaand ID");
assert(!bestaatVideo("bestaat-echt-niet-xyz"), "bestaatVideo faalt op niet-bestaand ID");
assert(getVideosByIds([videos[0].id])[0]?.id === videos[0].id, "getVideosByIds faalt");

// opruimen
db.prepare(`DELETE FROM klassen WHERE id = ?`).run(klasId);
console.log("ALLES OK");
