// Losstaand van lib/worksheets.ts (dat better-sqlite3/Gemini importeert en dus
// server-only is) zodat clientcomponenten deze limiet kunnen gebruiken zonder
// het hele server-bundel mee te trekken in de browser-build.
export const MAX_QUESTIONS = 20;
