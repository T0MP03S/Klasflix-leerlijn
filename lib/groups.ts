import { humanize, slugify } from "./slug";

const NUM_WORDS: Record<string, number> = {
  een: 1,
  één: 1,
  twee: 2,
  drie: 3,
  vier: 4,
  vijf: 5,
  zes: 6,
  zeven: 7,
  acht: 8,
};

/** Toegestane PO-labels in filters (alleen losse groepen). */
export const PO_GROUP_LABELS = [
  "Groep 1",
  "Groep 2",
  "Groep 3",
  "Groep 4",
  "Groep 5",
  "Groep 6",
  "Groep 7",
  "Groep 8",
] as const;

/** Verouderde bereik-labels — niet meer in filters tonen. */
export const PO_GROUP_RANGE_LABELS = new Set([
  "Groep 1-2",
  "Groep 3-4",
  "Groep 5-6",
  "Groep 7-8",
]);

/** Toegestane VO-labels in filters. */
export const VO_GROUP_LABELS = [
  "Klas 1",
  "Klas 2",
  "Klas 3",
  "Klas 4",
  "Klas 5",
  "Klas 6",
  "Brugklas",
  "VMBO",
  "HAVO",
  "VWO",
] as const;

const ALLOWED = new Set<string>([...PO_GROUP_LABELS, ...VO_GROUP_LABELS]);

function toNum(token: string): number | undefined {
  const t = token.trim().toLowerCase();
  if (/^\d{1,2}$/.test(t)) return Number(t);
  return NUM_WORDS[t];
}

function prep(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^[a-z0-9-]+$/.test(trimmed)) return humanize(trimmed).toLowerCase();
  return trimmed.toLowerCase();
}

/**
 * Map ruwe groep/leerjaar-tekst naar een beperkte set canonieke labels.
 * Geeft 0–3 labels terug (bijv. "Klas 2" + "VMBO").
 */
export function normalizeGroupLabel(raw: string): string[] {
  const s = prep(raw);
  if (!s || s.length > 48) return [];
  if (/alle leerlingen|iedereen|onbekend|divers|algemeen/.test(s)) return [];

  const out = new Set<string>();

  if (/brugklas/.test(s)) out.add("Brugklas");
  if (/\bvmbo\b/.test(s)) out.add("VMBO");
  if (/\bhavo\b/.test(s)) out.add("HAVO");
  if (/\bvwo\b/.test(s)) out.add("VWO");

  const groepRange = s.match(/groep(?:en)?\s*(\d{1,2}|[a-z]+)\s*[-–]\s*(\d{1,2}|[a-z]+)/);
  if (groepRange) {
    const a = toNum(groepRange[1]);
    const b = toNum(groepRange[2]);
    if (a != null && b != null) {
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      if (lo >= 1 && hi <= 8) {
        for (let i = lo; i <= hi; i++) out.add(`Groep ${i}`);
      }
    }
  }

  // Opsomming i.p.v. bereik: "groep 7/8", "groep 7 en 8", "groep 6, 7 en 8" —
  // komt veel voor in video-titels (bv. "Het Leerkanaal") en werd voorheen
  // niet herkend omdat de bereik-regex hierboven alleen op "-"/"–" matcht.
  const groepList = s.match(/groep(?:en)?\s*(\d{1,2}(?:\s*(?:[,/]|en)\s*\d{1,2})+)\b/);
  if (groepList) {
    for (const token of groepList[1].split(/[,/]|en/)) {
      const n = toNum(token);
      if (n != null && n >= 1 && n <= 8) out.add(`Groep ${n}`);
    }
  }

  const groepSingle = s.match(/groep(?:en)?\s*(\d{1,2}|[a-z]+)\b/);
  if (groepSingle) {
    const n = toNum(groepSingle[1]);
    if (n != null && n >= 1 && n <= 8) out.add(`Groep ${n}`);
  }

  const klasRange = s.match(/(?:leer)?jaar\s*(\d)\s*[-–]\s*(\d)|klas\s*(\d)\s*[-–]\s*(\d)/);
  if (klasRange) {
    const a = toNum(klasRange[1] ?? klasRange[3] ?? "");
    const b = toNum(klasRange[2] ?? klasRange[4] ?? "");
    if (a != null && b != null) {
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      if (lo >= 1 && hi <= 6) {
        for (let i = lo; i <= hi; i++) out.add(`Klas ${i}`);
      }
    }
  }

  const klasSingle = s.match(/(?:leer)?jaar\s*(\d)\b|klas\s*(\d)\b/);
  if (klasSingle) {
    const n = toNum(klasSingle[1] ?? klasSingle[2] ?? "");
    if (n != null && n >= 1 && n <= 6) out.add(`Klas ${n}`);
  }

  return [...out].filter((label) => ALLOWED.has(label));
}

export function normalizeGroupTags(values: string[]): string[] {
  const out = new Set<string>();
  for (const raw of values) {
    for (const label of normalizeGroupLabel(raw)) out.add(label);
  }
  return [...out].slice(0, 4);
}

export function groupSlug(label: string): string {
  return slugify(label);
}

export function isVoGroupLabel(label: string): boolean {
  return (
    label.startsWith("Klas ") ||
    label === "Brugklas" ||
    label === "VMBO" ||
    label === "HAVO" ||
    label === "VWO"
  );
}

export function isPoGroupLabel(label: string): boolean {
  return label.startsWith("Groep ") && !PO_GROUP_RANGE_LABELS.has(label);
}

/** Sorteersleutel voor groep/leerjaar-facets (numeriek, niet op aantal). */
export function groupFacetSortKey(label: string): number {
  if (label === "Brugklas") return 0;
  const groep = label.match(/^Groep (\d+)$/);
  if (groep) return Number(groep[1]);
  const klas = label.match(/^Klas (\d+)$/);
  if (klas) return 10 + Number(klas[1]);
  if (label === "VMBO") return 20;
  if (label === "HAVO") return 21;
  if (label === "VWO") return 22;
  return 999;
}

export function sortGroupFacets<T extends { value: string }>(facets: T[]): T[] {
  return facets
    .filter((f) => !PO_GROUP_RANGE_LABELS.has(f.value))
    .sort(
      (a, b) =>
        groupFacetSortKey(a.value) - groupFacetSortKey(b.value) ||
        a.value.localeCompare(b.value, "nl"),
    );
}
