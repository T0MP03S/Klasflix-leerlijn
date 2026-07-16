// Los bestand (niet in lib/lessons.ts): dat bestand bevat ook server-only
// DB-code (better-sqlite3 via de database-laag) -- clientcomponenten zoals
// PlayerModal.tsx mogen deze constanten importeren zonder die serverbundel
// mee te slepen.
import { PO_GROUP_LABELS } from "@/lib/groups";

// Losse groepen (niet clusters) -- zelfde canonieke labels als de rest van de
// app (lib/groups.ts markeert bereik-labels als "Groep 3-4" al als verouderd).
export const LESSON_GROUPS = PO_GROUP_LABELS;
export type LessonGroup = (typeof PO_GROUP_LABELS)[number];

// Vertical slice (Fase 6): alleen wereldoriëntatie-vakken zijn nu gegrond in
// een legitieme, gratis leerlijn-bron (TULE). Rekenen/taal/spelling/lezen
// vereisen eerst een eigen leerlijn-ontwerp (zie Fase 7 in
// docs/PLAN-digibord-lessenprogramma.md) -- niet zomaar uitbreiden zonder
// die leerlijn, anders kopieert de AI ongemerkt een bestaande methode.
export const SUPPORTED_LESSON_LEERGEBIEDEN = ["Mens en natuur"] as const;
