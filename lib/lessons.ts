import { Type, type Schema } from "@google/genai";
import { getAppDb } from "@/lib/app-db";
import { generateId } from "@/lib/auth/crypto";
import { canExport } from "@/lib/auth/limits";
import type { UserPlan } from "@/lib/auth/user";
import { LESSON_GROUPS, SUPPORTED_LESSON_LEERGEBIEDEN, type LessonGroup } from "@/lib/lesson-constants";
import {
  buildQuestionContext,
  generateQuestionBatch,
  generateWorksheet,
  getClient,
  sortByTimestamp,
  MODEL,
  MAX_TRANSCRIPT_CHARS,
  type WorksheetQuestion,
  type WorksheetConfig,
  type QuestionContext,
} from "@/lib/worksheets";

export type LessonBlock =
  | { type: "tekst"; titel?: string; inhoud: string } // lesdoel-intro, afsluiting
  | { type: "video"; itemId: string; pauzevragen: WorksheetQuestion[] }
  | { type: "vraag"; vraag: WorksheetQuestion } // begeleide inoefening, afsluitvraag
  | { type: "quiz"; vragen: WorksheetQuestion[] }; // klassenquiz-stijl

// Hergebruikt vanuit lib/lesson-constants.ts (client-veilig, geen DB-imports)
// zodat serverfuncties hier en clientcomponenten dezelfde bron gebruiken.
export { LESSON_GROUPS, SUPPORTED_LESSON_LEERGEBIEDEN };
export type { LessonGroup };

export type LessonWorksheetRef = {
  niveau: "basis" | "breedte" | "plus";
  worksheetId: string;
};

export type Lesson = {
  id: string;
  userId: string;
  itemId: string;
  itemTitle: string;
  leergebied: string;
  groep: LessonGroup;
  blocks: LessonBlock[];
  worksheetIds: LessonWorksheetRef[];
  createdAt: string;
  updatedAt: string;
};

type LessonRow = {
  id: string;
  user_id: string;
  item_id: string;
  item_title: string;
  leergebied: string;
  groep: string;
  blocks: string;
  worksheet_ids: string;
  created_at: string;
  updated_at: string;
};

function mapRow(row: LessonRow): Lesson {
  return {
    id: row.id,
    userId: row.user_id,
    itemId: row.item_id,
    itemTitle: row.item_title,
    leergebied: row.leergebied,
    groep: row.groep as LessonGroup,
    blocks: JSON.parse(row.blocks) as LessonBlock[],
    worksheetIds: JSON.parse(row.worksheet_ids) as LessonWorksheetRef[],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export type LessonResult = { ok: true; lesson: Lesson } | { ok: false; error: string };

export function createLesson(input: {
  userId: string;
  itemId: string;
  itemTitle: string;
  leergebied: string;
  groep: LessonGroup;
  blocks: LessonBlock[];
  worksheetIds?: LessonWorksheetRef[];
}): Lesson {
  const db = getAppDb();
  const id = generateId();
  db.prepare(
    `INSERT INTO lessons (id, user_id, item_id, item_title, leergebied, groep, blocks, worksheet_ids, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
  ).run(
    id,
    input.userId,
    input.itemId,
    input.itemTitle,
    input.leergebied,
    input.groep,
    JSON.stringify(input.blocks),
    JSON.stringify(input.worksheetIds ?? []),
  );
  return getLesson(id, input.userId)!;
}

export function listLessons(userId: string): Lesson[] {
  const db = getAppDb();
  const rows = db
    .prepare(`SELECT * FROM lessons WHERE user_id = ? ORDER BY updated_at DESC`)
    .all(userId) as LessonRow[];
  return rows.map(mapRow);
}

export function getLesson(id: string, userId: string): Lesson | null {
  const db = getAppDb();
  const row = db
    .prepare(`SELECT * FROM lessons WHERE id = ? AND user_id = ?`)
    .get(id, userId) as LessonRow | undefined;
  return row ? mapRow(row) : null;
}

export function updateLessonBlocks(id: string, userId: string, blocks: LessonBlock[]): LessonResult {
  const existing = getLesson(id, userId);
  if (!existing) return { ok: false, error: "Les niet gevonden." };
  const db = getAppDb();
  db.prepare(
    `UPDATE lessons SET blocks = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?`,
  ).run(JSON.stringify(blocks), id, userId);
  return { ok: true, lesson: getLesson(id, userId)! };
}

export function deleteLesson(id: string, userId: string): { ok: boolean } {
  const db = getAppDb();
  const info = db.prepare(`DELETE FROM lessons WHERE id = ? AND user_id = ?`).run(id, userId);
  return { ok: info.changes > 0 };
}

function lessonGoalSystemInstruction(): string {
  return `Je bent een Nederlandse onderwijs-expert die lesdoelen formuleert voor leraren in het
basisonderwijs, gebaseerd op het transcript van een onderwijsvideo.
Regels:
- Het lesdoel staat in ik-vorm vanuit het perspectief van de leerling, bijvoorbeeld:
  "Ik kan uitleggen hoe het weer ontstaat."
- Baseer het lesdoel strikt op de daadwerkelijke inhoud van het transcript, verzin geen feiten.
- Eén kort, concreet en toetsbaar lesdoel — geen opsomming van meerdere doelen.
- Taalgebruik moet écht passen bij de opgegeven groep (jonger = kortere zinnen, simpelere woorden).`;
}

function lessonGoalSchema(): Schema {
  return {
    type: Type.OBJECT,
    properties: { lesdoel: { type: Type.STRING } },
    required: ["lesdoel"],
  };
}

/** Zelfde afkap-regel als bij werkbladvragen — voorkomt een te grote/dure prompt bij lange transcripten. */
function truncateTranscript(transcript: string): string {
  const trimmed = transcript.trim();
  if (trimmed.length <= MAX_TRANSCRIPT_CHARS) return trimmed;
  return trimmed.slice(0, MAX_TRANSCRIPT_CHARS) + "… [transcript ingekort voor context-window]";
}

async function generateLessonGoal(
  context: QuestionContext,
  groep: LessonGroup,
): Promise<string | null> {
  const ai = getClient();
  const prompt = `Video: ${context.title}
Groep: ${groep}
Vak/leergebied: ${context.categories || "(onbekend)"}

Transcript (met tijdstempels in seconden):
${truncateTranscript(context.transcript) || "(geen transcript beschikbaar — baseer het lesdoel op titel en vak)"}

Formuleer het lesdoel voor deze les.`;
  try {
    const res = await ai.models.generateContent({
      model: MODEL,
      contents: prompt,
      config: {
        systemInstruction: lessonGoalSystemInstruction(),
        temperature: 0.4,
        responseMimeType: "application/json",
        responseSchema: lessonGoalSchema(),
      },
    });
    const parsed = JSON.parse(res.text ?? "{}") as { lesdoel?: unknown };
    return typeof parsed.lesdoel === "string" && parsed.lesdoel.trim() ? parsed.lesdoel.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Genereert een complete les volgens het IGDI-lesmodel voor 1 video: lesdoel,
 * pauzevragen tijdens de video, een begeleide-inoefeningsvraag, drie
 * werkbladniveaus voor de gedifferentieerde zelfstandige verwerking (basis/
 * breedte/plus — hergebruikt generateWorksheet() 3x, zelfde mechanisme als de
 * bestaande multi-niveau-werkbladknop), en een afsluitvraag.
 */
export async function generateLesson(
  userId: string,
  plan: UserPlan,
  input: { itemId: string; leergebied: string; groep: LessonGroup },
): Promise<LessonResult> {
  if (!canExport(plan)) {
    return { ok: false, error: "Lessen maken is onderdeel van het paid-plan." };
  }

  const built = buildQuestionContext(input.itemId, "gemiddeld", undefined, undefined, undefined, undefined);
  if (!built.ok) return built;
  const context = built.context;

  const lesdoel = await generateLessonGoal(context, input.groep);
  if (!lesdoel) {
    return { ok: false, error: "AI kon geen lesdoel genereren. Probeer het opnieuw." };
  }

  // Pauzevragen: meerkeuze, want de klasweergave pauzeert de video en laat de
  // klas gezamenlijk een antwoord kiezen.
  const pauzevragen = await generateQuestionBatch("multiple_choice", 3, context);
  if (!pauzevragen) {
    return { ok: false, error: "AI kon geen pauzevragen genereren. Probeer het opnieuw." };
  }

  // Begeleide inoefening: open vraag die de leraar klassikaal bespreekt vóór
  // de zelfstandige verwerking — vermijdt overlap met de pauzevragen.
  const inoefening = await generateQuestionBatch(
    "open",
    1,
    context,
    pauzevragen.map((q) => q.question),
  );
  if (!inoefening?.[0]) {
    return { ok: false, error: "AI kon geen inoefenvraag genereren. Probeer het opnieuw." };
  }

  const afsluiting = await generateQuestionBatch("open", 1, context, [
    ...pauzevragen.map((q) => q.question),
    inoefening[0].question,
  ]);
  if (!afsluiting?.[0]) {
    return { ok: false, error: "AI kon geen afsluitvraag genereren. Probeer het opnieuw." };
  }

  const niveaus: { niveau: LessonWorksheetRef["niveau"]; difficulty: WorksheetConfig["difficulty"] }[] = [
    { niveau: "basis", difficulty: "makkelijk" },
    { niveau: "breedte", difficulty: "gemiddeld" },
    { niveau: "plus", difficulty: "moeilijk" },
  ];
  const worksheetIds: LessonWorksheetRef[] = [];
  for (const { niveau, difficulty } of niveaus) {
    const result = await generateWorksheet(userId, plan, {
      itemId: input.itemId,
      openCount: 3,
      mcCount: 3,
      difficulty,
      titleSuffix: niveau,
    });
    if (!result.ok) {
      return { ok: false, error: `Werkblad-niveau '${niveau}' mislukt: ${result.error}` };
    }
    worksheetIds.push({ niveau, worksheetId: result.worksheet.id });
  }

  const blocks: LessonBlock[] = [
    { type: "tekst", titel: "Lesdoel", inhoud: lesdoel },
    { type: "video", itemId: input.itemId, pauzevragen: sortByTimestamp(pauzevragen) },
    { type: "vraag", vraag: inoefening[0] },
    { type: "vraag", vraag: afsluiting[0] },
  ];

  const lesson = createLesson({
    userId,
    itemId: input.itemId,
    itemTitle: context.title,
    leergebied: input.leergebied,
    groep: input.groep,
    blocks,
    worksheetIds,
  });

  return { ok: true, lesson };
}
