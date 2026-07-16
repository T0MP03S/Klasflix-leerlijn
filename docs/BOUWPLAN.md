# BOUWPLAN — Klasflix-leerlijn, eerste werkende versie (Ritme + Wachtrij)

Dit is een **uitvoerings-draaiboek**: bedoeld om stap voor stap, in volgorde,
afgewerkt te worden door een AI-assistent. De ontwerpkeuzes zijn al gemaakt
(zie `docs/PROMPT-voor-fable.md` voor het waarom) — dit document zegt alleen
nog **wat** er moet gebeuren, **hoe je controleert dat het klopt**, en
**wanneer je moet stoppen en de eigenaar moet vragen**.

## Werkwijze (voor de uitvoerende AI — eerst lezen)

1. Lees eerst dit hele document, daarna pas beginnen bij stap 0.1.
2. Werk de stappen **in volgorde** af. Sla niets over, voeg niets toe.
3. Vink elke afgeronde stap af door in dit bestand `- [ ]` te veranderen in
   `- [x]`.
4. Elke fase eindigt met een **STOP-CHECK**. Pas als álles daarin klopt:
   committen met exact het opgegeven commit-bericht, en door naar de
   volgende fase.
5. Kom je iets tegen dat afwijkt van dit plan (bestand bestaat niet, een
   foutmelding die hier niet genoemd wordt, een instructie die niet kan)?
   **STOP. Niet improviseren. Vraag de eigenaar.**
6. Alle UI-teksten in het Nederlands. Code-commentaar in de stijl van de
   bestaande bestanden (Nederlands, uitleg-waarom, niet uitleg-wat).

## Harde regels (gelden ALTIJD, elke stap)

- **G1.** Wijzig NOOIT iets in `../Schooltv-search` — geen bestanden, geen
  git-commando's daar, niets. **Lezen** uit die map mag wel.
- **G2.** `../Schooltv-search/data/schooltv.db` wordt uitsluitend
  **read-only** geopend (de code in dit plan dwingt dat af met
  `{ readonly: true }` — laat dat zo).
- **G3.** `app.db` (van Klasflix) wordt **helemaal nooit** geopend of
  aangeraakt. Er mag in dit project nergens code bestaan die ernaar wijst.
- **G4.** Geen leerlingdata: nergens velden/tabellen voor leerling-namen,
  -scores, -antwoorden of -accounts. Dit product is docent-kant only.
- **G5.** Niets deployen of online zetten. Dit draait alleen op localhost.
  De enige externe dienst is de Gemini-API (voor lesgeneratie).
- **G6.** Na elke stap: `npx tsc --noEmit` moet groen zijn voordat je
  verder gaat.
- **G7.** `.env` en `data/` staan in `.gitignore` en worden nooit gecommit.
- **G8.** Geen extra npm-packages installeren buiten wat dit plan noemt,
  behalve als een contingentie-instructie in dit plan dat expliciet zegt.

---

## Fase 0 — Projectskelet

### Stappen

- [x] **0.1** `git init` in de projectmap, en maak `.gitignore` met exact:

```
node_modules/
.next/
.env
.env.*
data/
*.log
```

- [x] **0.2** Maak `package.json` met exact deze inhoud:

```json
{
  "name": "klasflix-leerlijn",
  "version": "0.1.0",
  "private": true,
  "description": "Klasflix-leerlijn — digibord-lesprogramma (Ritme + Wachtrij), losstaand zusterproject van Klasflix.",
  "type": "module",
  "scripts": {
    "dev": "next dev -p 3001",
    "build": "next build",
    "start": "next start -p 3001",
    "check": "tsc --noEmit",
    "seed": "tsx --env-file=.env scripts/seed-wachtrij.ts"
  },
  "dependencies": {
    "@google/genai": "^2.10.0",
    "@radix-ui/react-slot": "^1.3.0",
    "better-sqlite3": "^11.8.1",
    "class-variance-authority": "^0.7.1",
    "clsx": "^2.1.1",
    "lucide-react": "^1.21.0",
    "next": "^14.2.18",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "tailwind-merge": "^3.6.0",
    "tailwindcss-animate": "^1.0.7",
    "zod": "^4.4.3"
  },
  "devDependencies": {
    "@types/better-sqlite3": "^7.6.12",
    "@types/node": "^22.10.2",
    "@types/react": "^18.3.17",
    "@types/react-dom": "^18.3.5",
    "autoprefixer": "^10.4.20",
    "postcss": "^8.4.49",
    "tailwindcss": "^3.4.17",
    "tsx": "^4.19.2",
    "typescript": "^5.7.2"
  }
}
```

- [x] **0.3** `npm install`.
- [x] **0.4** Maak `next.config.mjs` met exact:

```js
/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  eslint: { ignoreDuringBuilds: true },
  experimental: {
    serverComponentsExternalPackages: ["better-sqlite3"],
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.schooltv.nl" },
      { protocol: "https", hostname: "images3.schooltv.nl" },
      { protocol: "https", hostname: "content.schooltv.nl" },
      { protocol: "https", hostname: "i.ytimg.com" },
    ],
  },
};

export default nextConfig;
```

- [x] **0.5** Maak `app/layout.tsx`. Kijk daarvoor (alleen lezen, G1) naar
  `../Schooltv-search/app/layout.tsx` en neem de font-setup en de
  `<html lang="nl">`/body-structuur over, maar **zonder** Klasflix-specifieke
  wrappers (AuthProvider, analytics, e.d.). Importeer `./globals.css`
  (bestaat al). Zet als metadata-titel "Klasflix Leerlijn".
- [x] **0.6** Maak `app/page.tsx` als tijdelijke placeholder: een pagina met
  de tekst "Klasflix Leerlijn — in aanbouw" in de bestaande huisstijl
  (achtergrond `bg-surface`, tekst met bestaande tailwind-klassen).
- [x] **0.7** Maak `.env` (NIET committen, G7):

```
GEMINI_API_KEY=<waarde overnemen uit ../Schooltv-search/.env>
WORKSHEET_MODEL=gemini-2.5-flash-lite
SCHOOLTV_DB_PATH=../Schooltv-search/data/schooltv.db
LEERLIJN_DB_PATH=./data/leerlijn.db
```

- [x] **0.8** Verwijder deze gekopieerde bestanden — ze horen bij
  Klasflix-functionaliteit (login, mail, credits) die dit project bewust
  niet heeft, en ze breken anders de typecheck:
  - `lib/app-db.ts` (versterkt G3: er kan dan geen code naar app.db wijzen)
  - héél `lib/auth/` BEHALVE `lib/auth/crypto.ts` (die levert `generateId`)
  - `lib/worksheet-credits.ts`, `lib/worksheet-trial.ts`
  - `components/lessons/LessonGenerateButton.tsx`

### STOP-CHECK Fase 0

- [x] `npm run dev` start zonder fouten; http://localhost:3001 toont de
  placeholder. (`npx tsc --noEmit` mag hier nog rood zijn door de nog niet
  gerefactorde lib-bestanden — dat is Fase 1-werk. Alleen `app/` moet al
  schoon zijn.)
- [x] `git status` toont geen `.env` en geen `data/`.
- [x] Commit: `chore: projectskelet (Next 14, tailwind, huisstijl-basis)`

---

## Fase 1 — Databases & bouwstenen aansluiten

### Stappen

- [x] **1.1** Vervang de volledige inhoud van `lib/db.ts` door exact:

```ts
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
  _db = db;
  return db;
}
```

- [x] **1.2** Maak `lib/leerlijn-db.ts`. Neem het migratie-mechanisme
  (`_migrations`-tabel, `applyPendingMigrations`, `Migration`-type,
  singleton-`getAppDb`-patroon) **1-op-1** over uit
  `../Schooltv-search/lib/app-db.ts` (alleen lezen, G1), hernoem naar
  `getLeerlijnDb()`/`LEERLIJN_DB_PATH` (default `./data/leerlijn.db`), en
  gebruik als enige migratie v1 exact dit schema:

```sql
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
```

- [x] **1.3** Refactor `lib/worksheets.ts` (alleen dit, niets extra's):
  1. Verwijder de imports van `@/lib/app-db`, `@/lib/auth/limits`,
     `@/lib/auth/user`, `@/lib/worksheet-credits`, `@/lib/worksheet-trial`.
  2. Vervang elke `getAppDb()` door `getLeerlijnDb()` (import uit
     `@/lib/leerlijn-db`).
  3. Verwijder in `generateWorksheet`, `regenerateQuestion` en `addQuestion`
     alle credits/trial/`canExport`-checks en de `userId`/`plan`-parameters.
  4. Verwijder de `userId`-parameter en `user_id`-kolomverwijzingen overal
     (`getWorksheet(id)`, `listWorksheets()`, `updateWorksheet(id,
     questions)`, `deleteWorksheet(id)`), en haal `userId` uit het
     `Worksheet`-type.
- [x] **1.4** Refactor `lib/lessons.ts` op dezelfde manier: opslag via
  `getLeerlijnDb()`, geen `userId`/`plan`/`canExport`, en voeg het veld
  `thema: string | null` toe aan het `Lesson`-type + `createLesson` +
  `mapRow` (kolom bestaat al in het schema van 1.2). `generateLesson()`
  krijgt `thema` als optionele input en geeft die door aan `createLesson`.
- [x] **1.5** Refactor `app/api/lessons/route.ts` en
  `app/api/lessons/[id]/route.ts`: verwijder `requireSession`-aanroepen en
  de auth-imports (er is geen login; dit is een lokale single-user-app),
  en pas de aanroepen aan op de nieuwe functie-signaturen uit 1.3/1.4.
- [x] **1.6** Maak `lib/videos.ts` met simpele, read-only queries op
  schooltv.db (géén AI-zoekfunctie):
  - `getVideosVoor(leergebied: string, groep: string, limit?: number)` —
    items die een `tags`-rij hebben met `kind='leergebied'` en die waarde,
    én `kind='group'` met die groep, én een rij in `transcripts` met
    `status='ok'`. Geef per item: id, title, description, thumbnail,
    duration, playerLoc, en de youtube-velden die `lib/youtube-client.ts`
    nodig heeft.
  - `getVideosByIds(ids: string[])` — zelfde velden, op ID.
  - `bestaatVideo(id: string): boolean`.
  - Laat beide een object teruggeven dat voldoet aan het bestaande
    `SearchItem`-type uit `lib/types.ts` (vul ongebruikte velden met lege
    defaults) — dan werkt de gekopieerde `InteractiveLessonPlayer` er
    direct mee.
- [x] **1.7** Maak `scripts/smoke-fase1.ts` dat achtereenvolgens: een klas
  aanmaakt, een dummy-les insert + leest + verwijdert, en
  `getVideosVoor("Mens en natuur", "Groep 5", 5)` draait en de titels logt.
  Draai met `npx tsx --env-file=.env scripts/smoke-fase1.ts`.
  **Contingentie:** klaagt tsc bij `components/ui/brand-chrome.tsx` over een
  ontbrekend package (bv. framer-motion), installeer dan alléén dat ene
  package (uitzondering op G8) en noteer dat in het commit-bericht.

### STOP-CHECK Fase 1

- [x] `npx tsc --noEmit` volledig groen.
- [x] Smoke-script draait foutloos en toont ≥1 echte videotitel.
- [x] `data/leerlijn.db` is aangemaakt; `grep -ri "app.db\|app-db" lib/ app/ components/` geeft 0 treffers.
- [x] Commit: `feat: leerlijn.db, read-only videobron en les-bouwstenen aangesloten (Fase 1)`

---

## Fase 2 — Klas & Ritme instellen

### Stappen

- [ ] **2.1** API: `app/api/klassen/route.ts` (GET lijst, POST aanmaken
  {naam, groepen}) en `app/api/klassen/[id]/route.ts` (GET, PATCH
  {naam?, groepen?, notitie?}, DELETE). Zod-validatie zoals in de bestaande
  lessons-routes; groepen moeten uit `PO_GROUP_LABELS` (`lib/groups.ts`)
  komen.
- [ ] **2.2** API: `app/api/klassen/[id]/rooster/route.ts` — GET (alle
  slots) en PUT (vervangt de volledige slot-lijst voor die klas in één
  transactie; valideer per slot: weekdag 1-5, `start_tijd` als `HH:MM`,
  soort/vak/label-combinatie klopt met het schema).
- [ ] **2.3** Pagina `/instellen`: als er nog geen klas is → formulier
  "Klas aanmaken" (naam + groep-dropdown uit `PO_GROUP_LABELS`). Daarna een
  weekrooster-editor: 5 kolommen (ma-vr), per kolom een lijst slots met
  velden tijd / soort (vak of overig) / vak-dropdown óf label-tekstveld /
  widget-dropdown, plus "slot toevoegen" en "verwijderen". Grote knoppen,
  geen drag-and-drop. Opslaan = PUT uit 2.2.
- [ ] **2.4** Herbruik de bestaande huisstijl-componenten (`Button`,
  `Input`, `Label` uit `components/ui/`).

### STOP-CHECK Fase 2

- [ ] Handmatig getest in de browser: klas "Groep 5" aanmaken; een week
  invullen met per dag minstens 1 wereldoriëntatie-slot en 2
  overig-slots (bv. Pauze, Stillezen met timer-widget); pagina herladen →
  alles staat er nog exact zo.
- [ ] Ongeldige invoer (bv. tijd "9 uur", vak-slot zonder vak) wordt door de
  API geweigerd met een nette Nederlandse foutmelding.
- [ ] Commit: `feat: klas aanmaken en weekrooster (Ritme) instellen (Fase 2)`

---

## Fase 3 — Wachtrij & planner-logica

### Stappen

- [ ] **3.1** Maak `lib/planner.ts` met (minimaal) deze functies, alle
  synchron (better-sqlite3):
  - `getWachtrij(klasId, vak)` → queue_items + bijbehorende lesson-titels,
    gesorteerd op positie; status 'afgerond'/'overgeslagen' niet meegeven
    tenzij `{ metHistorie: true }`.
  - `voegToeAanWachtrij(klasId, vak, lessonId)` → achteraan (positie =
    max+1).
  - `herorden(klasId, vak, queueItemId, richting: 'omhoog'|'omlaag')` —
    wissel posities met de buur.
  - `kopVanWachtrij(klasId, vak)` → eerst een item met status 'bezig',
    anders het laagste-positie-item met status 'wachtend', anders null.
  - `getVandaag(klasId, datum /* "YYYY-MM-DD" */)` → de rooster_slots van
    die weekdag, gesorteerd op start_tijd, elk verrijkt met: de
    dag_override voor die datum (indien aanwezig), en bij soort='vak' de
    kop van de wachtrij (les-titel, status, laatst_blok, lesson_id) of
    `null` bij lege wachtrij. **Fouttolerantie:** bestaat de video van de
    kop-les niet meer in schooltv.db (`bestaatVideo`), geef dan
    `videoOntbreekt: true` mee i.p.v. te crashen.
  - Acties: `startLes(queueItemId)` (→ 'bezig'), `zetBlok(queueItemId,
    blokIndex)`, `rondAf(queueItemId)` (→ 'afgerond' + afgerond_op),
    `slaOver(queueItemId)` (→ 'overgeslagen'), `schuifDoorVandaag(klasId,
    datum, slotId)` (dag_override 'overgeslagen'; wachtrij zelf onaangetast).
- [ ] **3.2** API-routes onder `app/api/planner/`: `vandaag` (GET met
  ?klas=&datum=), `start`, `blok`, `afronden`, `sla-over`, `schuif-door`
  (allemaal POST met zod-validatie), en `app/api/wachtrij/route.ts` (GET
  ?klas=&vak=, POST herorden/toevoegen).
- [ ] **3.3** Pagina `/wachtrij/[vak]` (querystring `?klas=`):
  playlist-weergave — genummerde lijst met lestitel + thema + status,
  knoppen omhoog/omlaag/overslaan per rij, en per les een link naar
  `/lessen/[id]` (de bestaande editor-route; maak `app/lessen/[id]/page.tsx`
  naar het patroon van de Schooltv-search-variant maar zonder auth, met
  `getVideosByIds` als item-bron).
- [ ] **3.4** Maak `scripts/smoke-fase3.ts`: bouwt in een lege testklas een
  mini-scenario (3 dummy-lessen in wachtrij "Mens en natuur"; rooster met
  1 vak-slot op weekdag van vandaag) en assert met console.log/throw:
  kop = les 1 → startLes → zetBlok(2) → getVandaag toont status 'bezig' +
  laatst_blok 2 → rondAf → kop = les 2 → schuifDoorVandaag → getVandaag
  toont override maar kop blijft les 2 → herorden les 3 boven les 2 →
  kop = les 3. Ruim de testklas aan het eind op.

### STOP-CHECK Fase 3

- [ ] Smoke-script fase 3 eindigt met "ALLES OK".
- [ ] In de browser: wachtrij-pagina toont lessen (mogen nog dummy zijn),
  herordenen en overslaan werken en overleven een herlaad.
- [ ] `npx tsc --noEmit` groen.
- [ ] Commit: `feat: wachtrij, planner-logica en playlist-beheer (Fase 3)`

---

## Fase 4 — Seed-content: Groep 5 × Mens en natuur

### Stappen

- [ ] **4.1** Maak `scripts/seed-wachtrij.ts`:
  1. Zoekt via `getVideosVoor("Mens en natuur", "Groep 5", 40)` kandidaten.
  2. Kiest er ~12, verdeeld over 2 thema's (bv. "Je lichaam" en "Natuur om
     je heen") — selectie op titel-trefwoorden is prima; log de keuze.
  3. Draait per video `generateLesson()` met het thema; bij een mislukte
     generatie: 1x opnieuw proberen, daarna die video overslaan en een
     reserve-kandidaat nemen.
  4. Zet de gelukte lessen in themavolgorde in de wachtrij van de
     bestaande klas (pak de eerste klas uit `klassen`; bestaat er geen →
     STOP met duidelijke melding dat Fase 2 eerst in de browser afgerond
     moet worden).
  5. Print aan het eind een overzichtstabel: positie, thema, titel, aantal
     blokken, aantal werkbladen.
- [ ] **4.2** Draai `npm run seed`. Kosten zijn cent-werk (zelfde pijplijn
  als Klasflix-werkbladen); ~12 lessen is eerder al 11/11 foutloos gebleken.
- [ ] **4.3** Kwaliteitssteekproef: dump de volledige inhoud van alle
  gegenereerde lessen naar een tekstbestand (tijdelijk script mag, daarna
  verwijderen) en lees ze na op: lesdoel in ik-vorm dat klopt bij de video,
  pauzevragen met oplopende timestamps, geen dubbele vragen binnen één les,
  taalniveau passend bij groep 5. Vervang of regenereer lessen die door de
  mand vallen. **Dit nalezen mag niet overgeslagen worden.**

### STOP-CHECK Fase 4

- [ ] Wachtrij bevat ≥10 goedgekeurde lessen in 2 thema's.
- [ ] De wachtrij-pagina uit Fase 3 toont ze correct, editor opent ze.
- [ ] Commit: `feat: gecureerde startwachtrij Groep 5 x Mens en natuur (Fase 4)`
  (de lessen zelf staan in data/leerlijn.db en worden dus níet gecommit —
  alleen het script.)

---

## Fase 5 — Dashboard "Vandaag" (de kern)

### Stappen

- [ ] **5.1** Breid `components/worksheets/InteractiveLessonPlayer.tsx`
  minimaal uit met twee props (verander verder niets aan de werking):
  - `initialBlockIndex?: number` — start bij dat blok i.p.v. blok 0
    (gebruik 'm als initiële waarde van de bestaande blockIndex-state; de
    bestaande sessionStorage-logica blijft als extra vangnet).
  - `onProgress?: (blockIndex: number, klaar: boolean) => void` — aanroepen
    bij elke blokwissel en bij het eindscherm.
- [ ] **5.2** Pagina `/` vervangen door het dashboard:
  - Bovenaan: klasnaam, datum ("woensdag 16 juli"), en het
    overdracht-notitieveld (direct bewerkbaar, opslaan via PATCH uit 2.1,
    met "Opgeslagen ✓"-feedback).
  - Daaronder een verticale tijdlijn van `getVandaag()`: elk slot een grote
    kaart met tijd + vaknaam/label. Het eerstvolgende nog-niet-afgehandelde
    slot is visueel uitgelicht.
  - Vak-slot-kaart toont de klaargezette les (titel, thema,
    video-thumbnail) met grote tik-knoppen: **▶ Start les** (of
    **▶ Hervat vanaf blok N** bij status 'bezig'), **Schuif door**,
    **Ander vak…** (opent keuzelijstje van de andere vakken met een
    niet-lege wachtrij; keuze start dié kop-les direct). Bij
    `videoOntbreekt`: gele waarschuwingskaart "Deze video is niet meer
    beschikbaar" + knop "Sla deze les over" (→ `slaOver`). Bij lege
    wachtrij: rustige melding "Geen lessen meer in de wachtrij voor
    [vak]" + link naar de wachtrij-pagina.
  - Overig-slot-kaart toont het label groot; bij widget 'timer' een simpele
    countdown (minuten instelbaar, start/reset — puur client-side); widget
    'stoplicht' mag in deze fase een statische drie-bollen-weergave zijn
    waarvan de actieve kleur aanklikbaar wisselt.
  - "Start les" opent de `InteractiveLessonPlayer` fullscreen met
    `initialBlockIndex = laatst_blok ?? 0`; `onProgress` POST naar
    `/api/planner/blok`, en bij `klaar=true` naar `/api/planner/afronden`,
    waarna het dashboard ververst.
  - Alles met grote klik-targets (minimaal ~48px hoog), geen sleep-interacties.
- [ ] **5.3** Navigatie: een smalle header (huisstijl, `KlasflixLogo` +
  suffix "Leerlijn") met links: Vandaag (/), Wachtrijen (per vak in het
  rooster), Instellen (/instellen).
- [ ] **5.4** End-to-end-test met Playwright (zelfde aanpak als in
  Schooltv-search: los script, headed, tegen localhost:3001). Scenario dat
  moet slagen:
  1. Dashboard toont het rooster van vandaag met de klaargezette les.
  2. Start les → speler opent → doorloop 2 blokken → sluit af (Escape).
  3. Dashboard toont nu "Hervat vanaf blok …" → klik → speler start bij
     dat blok (niet bij 0).
  4. Les volledig uitspelen → dashboard toont het slot als afgerond en de
     wachtrij is 1 positie opgeschoven.
  5. "Schuif door" op een ander vak-slot → slot toont overgeslagen-status,
     wachtrij van dat vak is NIET veranderd.
  6. "Ander vak…" start een les uit een ander vak binnen het huidige slot.
  7. Zet in de database tijdelijk een niet-bestaand item_id op één les →
     dashboard toont de nette waarschuwing, geen crash (daarna terugzetten).
  8. Geen horizontale scrollbar op 1280×800 én op 1920×1080.

### STOP-CHECK Fase 5

- [ ] Volledig Playwright-scenario groen, screenshots visueel gecontroleerd.
- [ ] `npx tsc --noEmit` groen.
- [ ] Commit: `feat: dashboard Vandaag met start/hervat/schuif-door/vak-wissel (Fase 5)`

---

## Fase 6 — Afronding van de slice

### Stappen

- [ ] **6.1** Schrijf `README.md`: wat dit project is, hoe het zich
  verhoudt tot Klasflix (losstaand zusterproject, deelt alleen read-only
  schooltv.db), hoe te starten (npm install, .env, npm run dev, npm run
  seed), en verwijzing naar `docs/PROMPT-voor-fable.md` + dit bouwplan.
- [ ] **6.2** Loop dit document na: alle checkboxes van Fase 0-5 moeten
  `[x]` zijn. Zo niet → terug naar de ontbrekende stap.
- [ ] **6.3** Eindcontroles:
  - `grep -ri "app.db\|app-db" lib/ app/ components/ scripts/` → 0 treffers.
  - `git log --oneline` toont de 6 fase-commits.
  - Klasflix zelf draait nog: `../Schooltv-search` heeft géén gewijzigde
    bestanden door dit werk (`git -C ../Schooltv-search status`).
- [ ] **6.4** Commit: `docs: README en afronding eerste slice (Fase 6)`

### Backlog (bewust NIET in deze slice — niet aan beginnen)

Login/app.db-koppeling + klas delen met duo-collega's · kalender-ankers
(seizoens-/feestdagsuggesties met harde actieve periode) · weekvooruitblik
("verwacht op donderdag") · ad-hoc YouTube-link in de klasweergave ·
admin-curatie-UI voor wachtrijen · thema-pakketten als echte entiteit ·
combiklas-ondersteuning · prerequisites tussen lessen · SLO-dekkings-
dashboard · PDF/print van werkbladen · meer groepen en vakken · rekenen/
taal-leerlijnen (eerst eigen leerlijn-ontwerp nodig, zie PROMPT) · deploy.

Uit het Gynzy-onderzoek (`docs/gynzy-onderzoek/`), ook backlog:
- **Terugblik-/introductieblok** als eerste lesblok (IGDI-fase 1, ontbreekt
  nu in `generateLesson()`) — kan straks gegenereerd worden uit de vórige
  les in de wachtrij, wat meteen het spaced-repetition-principe invult.
- **Losse lichte activiteiten** naast volledige lessen (bv. een losse
  klassenquiz als "tussendoortje" in een overig-slot) — het blokkenmodel
  kan dit al aan (een les met alléén een quiz-blok), er is alleen nog geen
  plek in de UI voor.
- **Bibliotheek/bladerweergave** van alle beschikbare lessen (Gynzy's
  "Bibliotheek" naast de "Lesmap") — nu is de wachtrij-pagina de facto de
  bibliotheek; bij meer content wordt een aparte browse-pagina nodig.
- **Quiz-verrijkingen**: tijdslimiet per vraag en afbeelding-vragen
  (bv. topografiekaart), zoals in Gynzy's klassenquiz-editor.
- **Meer bord-widgets**: namen trekken, scorebord, groepjes maken, klok —
  Prowise laat zien dat dit een verwacht basispakket is.
- **Thema-aankleding** van dashboard/welkomstscherm (seizoensthema's).
