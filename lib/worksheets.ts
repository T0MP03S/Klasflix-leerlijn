import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { getAppDb } from "@/lib/app-db";
import { getDb } from "@/lib/db";
import { generateId } from "@/lib/auth/crypto";
import { canExport } from "@/lib/auth/limits";
import type { UserPlan } from "@/lib/auth/user";
import { reserveCredits, refundCredits } from "@/lib/worksheet-credits";
import { reserveFreeTrialWorksheet, refundFreeTrialWorksheet } from "@/lib/worksheet-trial";
import { MAX_QUESTIONS } from "@/lib/worksheet-limits";

// Cloud-API i.p.v. lokale Ollama: kost een fractie van een cent per werkblad
// (ruim onder de €10/maand-marge) en volgt "maak exact N vragen" betrouwbaarder
// op dan het lokale 7B-model — vooral met een hard afgedwongen JSON-schema
// (minItems/maxItems) i.p.v. alleen een tekstinstructie.
export const MODEL = process.env.WORKSHEET_MODEL || "gemini-2.5-flash-lite";
// 16.000 tekens (~p90) dekte nog 3,1% van alle video's niet (809 van 25.837,
// analyse 2 juli 2026) — een echt gat, niet alleen een lange staart. Op cloud-
// kosten maakt dat niets uit: zelfs de langste video in de DB (260.368 tekens,
// ~65k tokens) kost ~1,3 cent voor een heel werkblad (open + mc samen). 300.000
// dekt daarmee alle huidige content, met marge voor toekomstige langere video's.
export const MAX_TRANSCRIPT_CHARS = Number(process.env.WORKSHEET_MAX_TRANSCRIPT_CHARS ?? 300000);

export function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY ontbreekt in .env");
  return new GoogleGenAI({ apiKey });
}

export type WorksheetQuestion =
  | { type: "open"; question: string; answer: string; timestampSec?: number }
  | {
      type: "multiple_choice";
      question: string;
      options: string[];
      correctIndex: number;
      timestampSec?: number;
    };

export type WorksheetConfig = {
  openCount: number;
  mcCount: number;
  difficulty: "makkelijk" | "gemiddeld" | "moeilijk";
  fromSec?: number;
  toSec?: number;
  topic?: string;
  /** Overrulet de groep/klas-tag van de video zelf (bv. voor een niveau-mismatch). */
  groupOverride?: string;
};

export type Worksheet = {
  id: string;
  userId: string;
  itemId: string;
  itemTitle: string;
  config: WorksheetConfig;
  questions: WorksheetQuestion[];
  createdAt: string;
  updatedAt: string;
};

type WorksheetRow = {
  id: string;
  user_id: string;
  item_id: string;
  item_title: string;
  config: string;
  questions: string;
  created_at: string;
  updated_at: string;
};

function mapRow(row: WorksheetRow): Worksheet {
  return {
    id: row.id,
    userId: row.user_id,
    itemId: row.item_id,
    itemTitle: row.item_title,
    config: JSON.parse(row.config) as WorksheetConfig,
    questions: JSON.parse(row.questions) as WorksheetQuestion[],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export type WorksheetResult = { ok: true; worksheet: Worksheet } | { ok: false; error: string };

// Werkblad-volgorde moet altijd matchen met video-volgorde (ook nodig voor de
// interactieve les) -- vragen zonder timestampSec (zeldzaam, of net door de
// docent gewist) blijven achteraan staan i.p.v. willekeurig ertussen te vallen.
// Toegepast bij elke plek die `questions` persisteert: genereren, opslaan
// (bewerken) en losse-vraag-regenereren, zodat editor/PDF/Word/interactieve
// les nooit uit de pas kunnen lopen.
export function sortByTimestamp(questions: WorksheetQuestion[]): WorksheetQuestion[] {
  return [...questions].sort((a, b) => (a.timestampSec ?? Infinity) - (b.timestampSec ?? Infinity));
}

// Eén type per aanroep vragen (i.p.v. "5 open + 5 meerkeuze" in één instructie)
// — al betrouwbaarder gebleken tijdens lokale tests. Het aantal wordt nu
// bovendien hard afgedwongen via responseSchema (minItems/maxItems), niet
// alleen via een tekstinstructie.
function systemFor(type: "open" | "multiple_choice"): string {
  return `Je bent een Nederlandse onderwijs-expert die werkbladen maakt voor leraren,
gebaseerd op het transcript van een onderwijsvideo.
Regels:
${
  type === "open"
    ? '- Elke vraag heeft een kort modelantwoord bij "answer" (voor de antwoordsleutel van de leraar).'
    : '- Elke vraag heeft exact 4 opties in "options" en "correctIndex" (0-3) wijst het juiste antwoord aan.'
}
- Elke vraag heeft "timestampSec": het ongeveerde moment (in seconden) in de video
  waar dat onderwerp wordt genoemd — gebruik de tijdstempels die bij het transcript staan.
- Baseer vragen op de daadwerkelijke inhoud van het transcript, verzin geen feiten.
- **Taalgebruik en zinsopbouw moeten écht passen bij de opgegeven groep/klas** — dit is
  net zo belangrijk als de moeilijkheidsgraad van de vraag zelf:
  - Groep 1-4 (PO, ~4-8 jaar): heel korte, simpele zinnen, alledaagse woorden, geen
    moeilijke begrippen zonder uitleg.
  - Groep 5-8 (PO, ~8-12 jaar): korte zinnen, eenvoudige woorden, vaktermen alleen als
    ze in de video worden uitgelegd.
  - Onderbouw VO (brugklas/klas 1-2): iets langere zinnen mag, vaktermen die in de video
    voorkomen mogen gebruikt worden.
  - Bovenbouw VO (klas 3+, vmbo/havo/vwo): normaal volwassen taalgebruik, abstractere
    vraagstelling mag.
  Als de groep onbekend is, gebruik dan het PO/VO-niveau als indicatie.`;
}

function schemaFor(type: "open" | "multiple_choice", count: number): Schema {
  const itemProps: Record<string, Schema> =
    type === "open"
      ? {
          question: { type: Type.STRING },
          answer: { type: Type.STRING },
          timestampSec: {
            type: Type.INTEGER,
            description: "Ongeveer op welke seconde in de video dit onderwerp aan bod komt.",
          },
        }
      : {
          question: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            minItems: "4",
            maxItems: "4",
          },
          correctIndex: { type: Type.INTEGER },
          timestampSec: {
            type: Type.INTEGER,
            description: "Ongeveer op welke seconde in de video dit onderwerp aan bod komt.",
          },
        };
  return {
    type: Type.OBJECT,
    properties: {
      questions: {
        type: Type.ARRAY,
        minItems: String(count),
        maxItems: String(count),
        items: {
          type: Type.OBJECT,
          properties: itemProps,
          required: Object.keys(itemProps),
        },
      },
    },
    required: ["questions"],
  };
}

function buildPrompt(input: {
  title: string;
  level: string;
  groups: string;
  categories: string;
  difficulty: string;
  transcript: string;
  topic?: string;
  type: "open" | "multiple_choice";
  count: number;
  avoidQuestions?: string[];
}): string {
  let transcript = input.transcript.trim();
  if (transcript.length > MAX_TRANSCRIPT_CHARS) {
    transcript = transcript.slice(0, MAX_TRANSCRIPT_CHARS) + "… [transcript ingekort voor context-window]";
  }
  const label = input.type === "open" ? "open vragen" : "meerkeuzevragen";
  const topicLine = input.topic?.trim()
    ? `\nFocus de vragen specifiek op dit onderwerp/deel van de video: "${input.topic.trim()}". Vragen die hier niet over gaan tellen niet mee.`
    : "";
  const avoidLine = input.avoidQuestions?.length
    ? `\n\nDit werkblad heeft al de volgende vragen. Maak GEEN vraag die hetzelfde onderwerp of dezelfde strekking heeft:\n${input.avoidQuestions.map((q) => `- ${q}`).join("\n")}`
    : "";
  return `Video: ${input.title}
Niveau: ${input.level}
Groep/klas: ${input.groups || "(onbekend — gebruik niveau po/vo als indicatie)"}
Vak/categorie: ${input.categories || "(onbekend)"}
Gewenste moeilijkheidsgraad: ${input.difficulty}

Transcript (met tijdstempels in seconden):
${transcript || "(geen transcript beschikbaar — baseer vragen op titel en vak)"}

Maak EXACT ${input.count} ${label}. Pas het taalgebruik écht aan op groep/klas "${input.groups || input.level}".
Zorg dat de ${input.count} vragen onderling ECHT verschillen: behandel niet twee keer hetzelfde feit
of moment uit de video, ook niet in andere bewoordingen. Dek liever meerdere delen van de video.${topicLine}${avoidLine}`;
}

function parseQuestionBatch(
  raw: string,
  type: "open" | "multiple_choice",
): WorksheetQuestion[] | null {
  try {
    const parsedRaw = JSON.parse(raw) as unknown;
    const parsed = Array.isArray(parsedRaw)
      ? parsedRaw
      : (parsedRaw as { questions?: unknown })?.questions;
    if (!Array.isArray(parsed)) return null;
    const questions: WorksheetQuestion[] = [];
    for (const q of parsed) {
      if (!q || typeof q !== "object") continue;
      const obj = q as Record<string, unknown>;
      const timestampSec = typeof obj.timestampSec === "number" ? obj.timestampSec : undefined;
      if (type === "open" && typeof obj.question === "string" && typeof obj.answer === "string") {
        questions.push({ type: "open", question: obj.question, answer: obj.answer, timestampSec });
      } else if (
        type === "multiple_choice" &&
        typeof obj.question === "string" &&
        Array.isArray(obj.options) &&
        obj.options.every((o) => typeof o === "string") &&
        typeof obj.correctIndex === "number" &&
        obj.correctIndex >= 0 &&
        obj.correctIndex < obj.options.length
      ) {
        questions.push({
          type: "multiple_choice",
          question: obj.question,
          options: obj.options as string[],
          correctIndex: obj.correctIndex,
          timestampSec,
        });
      }
    }
    return questions.length > 0 ? questions : null;
  } catch {
    return null;
  }
}

export async function generateQuestionBatch(
  type: "open" | "multiple_choice",
  count: number,
  context: {
    title: string;
    level: string;
    groups: string;
    categories: string;
    difficulty: string;
    transcript: string;
    topic?: string;
  },
  avoidQuestions?: string[],
): Promise<WorksheetQuestion[] | null> {
  const ai = getClient();
  const prompt = buildPrompt({ ...context, type, count, avoidQuestions });
  let best: WorksheetQuestion[] | null = null;
  // Het schema (minItems/maxItems) dwingt het aantal al af, maar Gemini kan
  // in zeldzame gevallen nog steeds afwijken — tot 2 pogingen als vangnet.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await ai.models.generateContent({
        model: MODEL,
        contents: prompt,
        config: {
          systemInstruction: systemFor(type),
          temperature: 0.4,
          responseMimeType: "application/json",
          responseSchema: schemaFor(type, count),
        },
      });
      const questions = parseQuestionBatch(res.text ?? "", type);
      if (questions) {
        best = questions;
        if (questions.length === count) return questions;
      }
    } catch (err) {
      if (attempt === 1 && !best) throw err;
    }
  }
  return best;
}

export type QuestionContext = {
  title: string;
  level: string;
  groups: string;
  categories: string;
  difficulty: string;
  transcript: string;
  topic?: string;
};

export type BuildContextResult = { ok: true; context: QuestionContext } | { ok: false; error: string };

/** Gedeelde context-opbouw voor zowel een heel werkblad als één losse vraag. */
export function buildQuestionContext(
  itemId: string,
  difficulty: string,
  topic: string | undefined,
  fromSec: number | undefined,
  toSec: number | undefined,
  groupOverride: string | undefined,
): BuildContextResult {
  const contentDb = getDb();
  const item = contentDb
    .prepare(`SELECT id, title, level, ai_difficulty FROM items WHERE id = ?`)
    .get(itemId) as { id: string; title: string; level: string; ai_difficulty: string | null } | undefined;
  if (!item) {
    return { ok: false, error: "Video niet gevonden." };
  }
  const categories = (
    contentDb
      .prepare(`SELECT value FROM tags WHERE item_id = ? AND kind IN ('category', 'sub_category')`)
      .all(itemId) as { value: string }[]
  )
    .map((r) => r.value)
    .join(", ");
  const groups =
    groupOverride ||
    (
      contentDb
        .prepare(`SELECT value FROM tags WHERE item_id = ? AND kind = 'group'`)
        .all(itemId) as { value: string }[]
    )
      .map((r) => r.value)
      .join(", ");
  // Getimestampte segmenten i.p.v. platte full_text: geeft het model echte
  // tijdreferenties, nodig voor zowel "timestampSec" per vraag als de
  // optionele sortering op videovolgorde en het optionele tijdsbereik hieronder.
  const hasRange = fromSec !== undefined || toSec !== undefined;
  const allSegments = contentDb
    .prepare(`SELECT start, text FROM segments WHERE item_id = ? ORDER BY idx`)
    .all(itemId) as { start: number; text: string }[];
  const segments = hasRange
    ? allSegments.filter((s) => s.start >= (fromSec ?? 0) && s.start <= (toSec ?? Infinity))
    : allSegments;
  if (hasRange && segments.length === 0) {
    return { ok: false, error: "Geen transcript gevonden binnen dat tijdsbereik." };
  }
  const transcript = segments.length
    ? segments.map((s) => `[${Math.round(s.start)}s] ${s.text}`).join("\n")
    : ((
        contentDb
          .prepare(`SELECT full_text FROM transcripts WHERE item_id = ? AND status = 'ok'`)
          .get(itemId) as { full_text: string | null } | undefined
      )?.full_text ?? "");

  return {
    ok: true,
    context: { title: item.title, level: item.level, groups, categories, difficulty, transcript, topic },
  };
}

export async function generateWorksheet(
  userId: string,
  plan: UserPlan,
  input: {
    itemId: string;
    openCount: number;
    mcCount: number;
    difficulty: WorksheetConfig["difficulty"];
    /** Alleen vragen baseren op dit tijdsbereik van de video (seconden). */
    fromSec?: number;
    toSec?: number;
    /** Vrije tekst: focus de vragen op dit onderwerp/deel van de video. */
    topic?: string;
    /** Toegevoegd aan de opgeslagen titel, bijv. "(makkelijk)" bij multi-niveau-generatie. */
    titleSuffix?: string;
    /** Overrulet de groep/klas-tag van de video zelf. */
    groupOverride?: string;
  },
): Promise<WorksheetResult> {
  // Paid: normale credits-flow. Free: geen harde blokkade hier — de
  // eenmalige-proefreservering hieronder bepaalt of dit account nog mag.
  const isFreeTrial = !canExport(plan);
  const requestedCount = input.openCount + input.mcCount;
  if (requestedCount < 1 || requestedCount > 20) {
    return { ok: false, error: "Kies tussen 1 en 20 vragen in totaal." };
  }
  if (
    input.fromSec !== undefined &&
    input.toSec !== undefined &&
    input.fromSec >= input.toSec
  ) {
    return { ok: false, error: "'Vanaf' moet vóór 'tot' liggen." };
  }

  const built = buildQuestionContext(
    input.itemId,
    input.difficulty,
    input.topic,
    input.fromSec,
    input.toSec,
    input.groupOverride,
  );
  if (!built.ok) return built;
  const context = built.context;

  // Reserveren vóór de (trage, dure) AI-call — atomisch, zodat twee
  // gelijktijdige verzoeken de limiet (of de eenmalige gratis proef) niet
  // samen kunnen overschrijden. Bij een mislukking/tekort wordt hieronder
  // teruggegeven.
  if (isFreeTrial) {
    const reservation = reserveFreeTrialWorksheet(userId);
    if (!reservation.ok) {
      return { ok: false, error: reservation.error };
    }
  } else {
    const reservation = reserveCredits(userId, plan, requestedCount);
    if (!reservation.ok) {
      return {
        ok: false,
        error: `Niet genoeg vragen-credits over deze maand (${reservation.used}/${reservation.limit} gebruikt, ${requestedCount} nodig).`,
      };
    }
  }

  // Bewust NA elkaar (niet Promise.all): bij een kort transcript trekken open
  // en meerkeuzevragen anders parallel uit dezelfde paar feiten, wat bijna-
  // identieke vragen oplevert (bv. dezelfde vraag als open én als meerkeuze).
  // De tweede batch krijgt de eerste als "vermijd dit" mee — zelfde mechanisme
  // als bij het hergenereren van één losse vraag.
  const openQuestions =
    input.openCount > 0 ? await generateQuestionBatch("open", input.openCount, context) : [];
  const mcQuestions =
    input.mcCount > 0
      ? await generateQuestionBatch(
          "multiple_choice",
          input.mcCount,
          context,
          (openQuestions ?? []).map((q) => q.question),
        )
      : [];

  if (openQuestions === null || mcQuestions === null) {
    if (isFreeTrial) refundFreeTrialWorksheet(userId); else refundCredits(userId, requestedCount);
    return { ok: false, error: "AI kon geen geldig werkblad genereren. Probeer het opnieuw." };
  }
  const questions = [...openQuestions, ...mcQuestions];
  if (questions.length === 0) {
    if (isFreeTrial) refundFreeTrialWorksheet(userId); else refundCredits(userId, requestedCount);
    return { ok: false, error: "AI kon geen geldig werkblad genereren. Probeer het opnieuw." };
  }
  if (questions.length < requestedCount && !isFreeTrial) {
    refundCredits(userId, requestedCount - questions.length);
  }
  const sortedQuestions = sortByTimestamp(questions);
  if (openQuestions.length !== input.openCount || mcQuestions.length !== input.mcCount) {
    console.warn(
      `[worksheets] aantal wijkt af: gevraagd ${input.openCount} open + ${input.mcCount} mc, ` +
        `gekregen ${openQuestions.length} open + ${mcQuestions.length} mc (item ${input.itemId})`,
    );
  }

  const db = getAppDb();
  const id = generateId();
  const config: WorksheetConfig = {
    openCount: input.openCount,
    mcCount: input.mcCount,
    difficulty: input.difficulty,
    fromSec: input.fromSec,
    toSec: input.toSec,
    topic: input.topic,
    groupOverride: input.groupOverride,
  };
  const itemTitle = input.titleSuffix ? `${context.title} (${input.titleSuffix})` : context.title;
  db.prepare(
    `INSERT INTO worksheets (id, user_id, item_id, item_title, config, questions, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
  ).run(id, userId, input.itemId, itemTitle, JSON.stringify(config), JSON.stringify(sortedQuestions));
  // Credits al bijgewerkt via reserveCredits()/refundCredits() hierboven.

  return { ok: true, worksheet: getWorksheet(id, userId)! as Worksheet };
}

export function listWorksheets(userId: string): Worksheet[] {
  const db = getAppDb();
  const rows = db
    .prepare(`SELECT * FROM worksheets WHERE user_id = ? ORDER BY updated_at DESC`)
    .all(userId) as WorksheetRow[];
  return rows.map(mapRow);
}

export function getWorksheet(id: string, userId: string): Worksheet | null {
  const db = getAppDb();
  const row = db
    .prepare(`SELECT * FROM worksheets WHERE id = ? AND user_id = ?`)
    .get(id, userId) as WorksheetRow | undefined;
  return row ? mapRow(row) : null;
}

export function updateWorksheet(
  id: string,
  userId: string,
  questions: WorksheetQuestion[],
): WorksheetResult {
  const existing = getWorksheet(id, userId);
  if (!existing) return { ok: false, error: "Werkblad niet gevonden." };
  const db = getAppDb();
  db.prepare(
    `UPDATE worksheets SET questions = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?`,
  ).run(JSON.stringify(sortByTimestamp(questions)), id, userId);
  return { ok: true, worksheet: getWorksheet(id, userId)! };
}

/** Genereert alleen de vraag op `questionIndex` opnieuw, laat de rest van het werkblad staan. */
export async function regenerateQuestion(
  userId: string,
  plan: UserPlan,
  worksheetId: string,
  questionIndex: number,
): Promise<WorksheetResult> {
  if (!canExport(plan)) {
    return { ok: false, error: "Werkbladen zijn onderdeel van het paid-plan." };
  }
  const worksheet = getWorksheet(worksheetId, userId);
  if (!worksheet) {
    return { ok: false, error: "Werkblad niet gevonden." };
  }
  const existing = worksheet.questions[questionIndex];
  if (!existing) {
    return { ok: false, error: "Vraag niet gevonden." };
  }

  const built = buildQuestionContext(
    worksheet.itemId,
    worksheet.config.difficulty,
    worksheet.config.topic,
    worksheet.config.fromSec,
    worksheet.config.toSec,
    worksheet.config.groupOverride,
  );
  if (!built.ok) return built;

  const reservation = reserveCredits(userId, plan, 1);
  if (!reservation.ok) {
    return {
      ok: false,
      error: `Je vragen-credits voor deze maand zijn op (${reservation.used}/${reservation.limit}).`,
    };
  }

  const avoidQuestions = worksheet.questions
    .filter((_, i) => i !== questionIndex)
    .map((q) => q.question);

  const batch = await generateQuestionBatch(existing.type, 1, built.context, avoidQuestions);
  const newQuestion = batch?.[0];
  if (!newQuestion) {
    refundCredits(userId, 1);
    return { ok: false, error: "AI kon geen nieuwe vraag genereren. Probeer het opnieuw." };
  }

  const questions = sortByTimestamp(
    worksheet.questions.map((q, i) => (i === questionIndex ? newQuestion : q)),
  );
  const db = getAppDb();
  db.prepare(
    `UPDATE worksheets SET questions = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?`,
  ).run(JSON.stringify(questions), worksheetId, userId);
  return { ok: true, worksheet: getWorksheet(worksheetId, userId)! };
}

/**
 * Voegt een extra AI-vraag toe aan een bestaand werkblad (i.p.v. een bestaande
 * te vervangen, zoals regenerateQuestion). Landt automatisch op de juiste
 * plek in de volgorde dankzij sortByTimestamp -- de docent hoeft 'm niet zelf
 * "tussenin" te plaatsen.
 */
export async function addQuestion(
  userId: string,
  plan: UserPlan,
  worksheetId: string,
  type: "open" | "multiple_choice",
): Promise<WorksheetResult> {
  if (!canExport(plan)) {
    return { ok: false, error: "Werkbladen zijn onderdeel van het paid-plan." };
  }
  const worksheet = getWorksheet(worksheetId, userId);
  if (!worksheet) {
    return { ok: false, error: "Werkblad niet gevonden." };
  }
  if (worksheet.questions.length >= MAX_QUESTIONS) {
    return { ok: false, error: `Een werkblad kan maximaal ${MAX_QUESTIONS} vragen hebben.` };
  }

  const built = buildQuestionContext(
    worksheet.itemId,
    worksheet.config.difficulty,
    worksheet.config.topic,
    worksheet.config.fromSec,
    worksheet.config.toSec,
    worksheet.config.groupOverride,
  );
  if (!built.ok) return built;

  const reservation = reserveCredits(userId, plan, 1);
  if (!reservation.ok) {
    return {
      ok: false,
      error: `Je vragen-credits voor deze maand zijn op (${reservation.used}/${reservation.limit}).`,
    };
  }

  const avoidQuestions = worksheet.questions.map((q) => q.question);
  const batch = await generateQuestionBatch(type, 1, built.context, avoidQuestions);
  const newQuestion = batch?.[0];
  if (!newQuestion) {
    refundCredits(userId, 1);
    return { ok: false, error: "AI kon geen nieuwe vraag genereren. Probeer het opnieuw." };
  }

  const questions = sortByTimestamp([...worksheet.questions, newQuestion]);
  const db = getAppDb();
  db.prepare(
    `UPDATE worksheets SET questions = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?`,
  ).run(JSON.stringify(questions), worksheetId, userId);
  return { ok: true, worksheet: getWorksheet(worksheetId, userId)! };
}

export function deleteWorksheet(id: string, userId: string): { ok: boolean } {
  const db = getAppDb();
  const info = db.prepare(`DELETE FROM worksheets WHERE id = ? AND user_id = ?`).run(id, userId);
  return { ok: info.changes > 0 };
}
