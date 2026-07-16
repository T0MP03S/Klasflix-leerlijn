# Startprompt voor Fable — Klasflix-leerlijn plannen

_Kopieer alles hieronder (vanaf "## Context") als eerste bericht aan Fable in
deze projectmap (`Klasflix-leerlijn`)._

## Context

Ik ben eigenaar van **Klasflix** (schooltv-search), een zoekhulpmiddel voor
leraren bovenop Schooltv/YouTube-video's met transcripten, AI-verrijking en
AI-werkbladgeneratie. Dat project draait, heeft betalende gebruikers, en
staat in de map `../Schooltv-search` (broer-map van deze).

Ik wil daarnaast een **compleet digibord-lesprogramma** bouwen — vergelijkbaar
met Gynzy, maar met onze eigen videobibliotheek (25.000+ video's met
transcripten) als onderscheidende sterkte. Dit wordt **losstaand** van
Klasflix ontwikkeld (deze map, `Klasflix-leerlijn`) totdat het bewezen goed
werkt, en dan pas samengevoegd. Zo loopt Klasflix zelf geen risico terwijl we
experimenteren.

## De kernvisie (het belangrijkste om goed te snappen)

Ik wil dat een leraar **per schooldag** een kant-en-klaar programma ziet: hij
opent zijn dashboard en de juiste les staat al klaar om te draaien. Niet:
"hier is een lijst met losse lessen, zoek er zelf één uit."

**Belangrijke verfijning, om een reële valkuil te vermijden:** een vaste,
door ons per kalenderdag voorgeschreven bundel ("dit staat er op maandag")
botst met de praktijk — élke school heeft een ander rooster (andere
starttijd, continurooster of niet, gym op een andere dag per parallelklas),
en geen enkele klas loopt exact synchroon door uitval, een projectdag of
gewoon een langzamer tempo. Een vaste kalender-bundel betekent dat de leraar
voortdurend handmatig moet bijschuiven om het kloppend te houden — precies
het extra werk dat we juist willen wegnemen.

De oplossing: **"Ritme + Wachtrij"**, twee losse, simpele dingen die we live
combineren:
1. **Het Ritme** — de leraar stelt **eenmalig** zijn eigen weekrooster in:
   welk tijdslot hoort bij welk vak (bv. maandag 09.00 = rekenen, 13.00 =
   wereldoriëntatie). Dit is een instelling, geen dagelijkse taak.
   **Belangrijk voor het datamodel, niet pas later:** een echte schooldag
   bestaat voor een groot deel uit tijdslots die helemaal geen Klasflix-les
   zijn — pauze, gym, stillezen, zelfstandig werken in het eigen werkboek.
   Zo'n tijdslot moet dus een geldig, eersteklas type roosterpost zijn (niet
   alleen "vak → wachtrij-les"), ook al hoeft de presentatie ervan (evt. een
   simpele timer of het al bekende verkeerslicht-widget uit het
   Gynzy-onderzoek) niet meteen uitgebreid te zijn. Zonder dit dekt "een
   compleet dagprogramma" in de praktijk maar een fractie van de echte dag.
2. **De Wachtrij** — per vak/leergebied houdt het systeem bij welke les de
   klas als **eerstvolgende, nog niet gegeven les** in de leerlijn heeft
   staan (gewoon een oplopende positie in een geordende lijst lessen).
3. **De Match** — als de leraar zijn dashboard opent, combineert het systeem
   "welk vak hoort nu volgens het Ritme op dit tijdstip" met "welke les staat
   als eerstvolgende in de Wachtrij voor dat vak", en zet die les klaar.
   Valt een les uit? Eén klik op "schuif door" en de wachtrij-positie blijft
   gewoon staan voor de volgende gelegenheid — niets gaat verloren, en er
   hoeft niets in een kalender herbouwd te worden. En de omgekeerde situatie
   moet ook kunnen: met twee tikken een **ánder vak** uit de wachtrij starten
   dan het Ritme nu voorschrijft (bv. de gisteren gemiste
   wereldoriëntatie-les inhalen in het rekenslot van vandaag), zonder het
   vaste weekrooster aan te passen.

Dit geeft precies het "vandaag staat klaar" gevoel, maar zonder dat wij een
onrealistische, universele kalender proberen op te leggen aan scholen die
allemaal net anders werken.

**Twee praktijk-wetmatigheden die dit model verder aanscherpen:**

- **Combinatieklassen.** Op veel Nederlandse basisscholen zit een leraar met
  twee leerjaren tegelijk in één lokaal (bv. groep 5/6 of 7/8) — dat is geen
  uitzondering, eerder de norm op kleinere scholen. Eén enkele lineaire
  wachtrij per groep is dan niet genoeg. Hoeft niet meteen in de eerste
  versie opgelost te worden, maar het datamodel moet er niet blind voor zijn
  — denk na over hoe een "Ritme" en "Wachtrij" ooit voor een gecombineerde
  klas zouden kunnen werken (bv. gedeeld thema, twee niveaus ernaast).
- **Kalender-gebonden content.** Wereldoriëntatie is deels seizoens-/
  feestdaggebonden (Kinderboekenweek, Sinterklaas, Kerst, 4/5 mei) — dat kun
  je niet zomaar ergens in een lineaire wachtrij zetten, want het moet in de
  juiste week vallen, ongeacht waar de klas toevallig in de wachtrij zit.
  Denk aan lessen die een optionele datum-range/tag kunnen krijgen, en die
  het dashboard als tijdelijke suggestie toont ("het is Kinderboekenweek —
  wil je deze les tussendoor invoegen?") zonder de gewone wachtrij te
  verstoren. Geef zulke suggesties een **harde actieve periode** (bv. alleen
  tonen 15 november t/m 5 december), zodat er na een vakantie geen
  verouderde suggesties op het dashboard blijven hangen.
- **Invallers en duo-collega's.** Een basisschoolklas heeft vaak niet één
  vaste leraar: duo-banen (juf A op ma/di, juf B op wo/do/vr) zijn heel
  gewoon, en bij ziekte staat er een invaller voor de klas die geen tijd
  heeft om iets uit te zoeken. **Belangrijke consequentie voor het
  datamodel: het Ritme, de Wachtrij-positie én de "eenmalige uitzondering
  voor vandaag" horen bij de klas/groep, niet bij het individuele
  leraar-account.** Wie er ook inlogt voor die klas, moet meteen precies
  zien wat er voor vandaag klaarstaat — niet lokaal in een browser
  opgeslagen, maar in de database gekoppeld aan de klas zelf. Overweeg
  daarbij ook een simpele, gedeelde **overdracht-notitie** per klas (een
  digitaal memo-blaadje op het dashboard): "les afgebroken bij blok 3, de
  opdracht bleek lastig — herhaal blok 2 nog even" is precies wat een
  duo-collega de volgende ochtend wil weten.

**Twee dingen die waardevol zijn maar bewust GEEN eis voor de eerste MVP
zijn** (de mechaniek moet werken zonder deze, ze mogen als latere verfijning):
- **Vooruitblik/planning-voor-de-week.** Een leraar bereidt vaak op
  zondagavond de hele week voor en wil dan al ongeveer weten wat er donderdag
  op het programma staat (bv. om materiaal klaar te leggen) — ook al kan de
  Wachtrij nog verschuiven als er onderweg iets uitvalt. Zou kunnen als een
  "verwachte" projectie (uitgaand van "geen uitval"), duidelijk gelabeld als
  voorlopig.
- **Ad-hoc video buiten onze bibliotheek.** Soms wil een leraar 's ochtends
  een actuele YouTube-video tonen die niet in `schooltv.db` zit en dus geen
  AI-pauzevragen/werkbladen heeft. Zou kunnen als een simpele "plak een
  YouTube-link"-optie die direct in de klasweergave laadt, zonder de rest van
  de AI-pijplijn — puur handmatig te bedienen door de leraar zelf.

Dit moet uiteindelijk **een heel schooljaar** dekken, van groep 3 t/m 8 (en
idealiter ook groep 1-2), voor **alle vakken** — maar dat bouwen we
uiteraard niet in één keer. Begin met een klein, bewezen stukje (bijvoorbeeld:
één week, één groep, één of twee vakken) en schaal daarna op.

**Cruciale afbakening: alleen de kant van de docent.** Geen leerlingaccounts,
geen individuele leerlingdata, geen adaptieve per-leerling-oefening. Puur
klassikaal, digibord-gericht materiaal dat de leraar voorbereidt en presenteert.
Dit is bewust — leerlingdata brengt een zware AVG/DPIA-compliance-last met
zich mee die niet in deze fase past. Vergelijk het met **Gynzy Basis**
(kant-en-klare lessen, hulpmiddelen op het bord, klassenquizzen — geen
leerlingdata) in plaats van **Gynzy Plus/Compleet** (adaptieve
leerling-oefening, wél leerlingdata).

**Dit is een scope-keuze voor nú, geen permanente architecturale grens.**
Als een adaptieve, leerling-data-laag (het Gynzy-Plus-equivalent) later alsnog
gewenst is, moet dat er zonder een volledige herbouw bij kunnen — dus ontwerp
het datamodel en de architectuur zo dat zoiets later als uitbreiding past
(bijvoorbeeld: geen aannames die een leerling-koppeling structureel
onmogelijk maken), zonder het nu al te bouwen of de scope nu al op te rekken.

## Wat er al gebouwd is (startpunt, geen eindpunt)

In deze map staan al gekopieerde bestanden vanuit een eerdere verkenning in
Klasflix zelf (branch `verkenning/digibord-lessenprogramma` in
`../Schooltv-search`, nog niet gemerged — puur als inspiratie/startmateriaal):

- **Datamodel + AI-generatie** (`lib/lessons.ts`, hergebruikt
  `lib/worksheets.ts`): een "Les" bestaat uit een array bewerkbare blokken
  (tekst/video-met-pauzevragen/vraag/quiz), gegenereerd volgens het
  IGDI/EDI-lesmodel (lesdoel → pauzevragen tijdens de video → begeleide
  inoefening → 3 werkbladniveaus voor gedifferentieerde verwerking →
  afsluitvraag). AI-generatie is grounded op het video-transcript (Gemini),
  dus geen verzonnen feiten. **De koppeling met werkbladen bestaat al**: elke
  Les slaat `worksheetIds` op (verwijzingen naar de 3 gegenereerde
  basis/breedte/plus-werkbladen). Zorg dat de nieuwe planner-UI die koppeling
  gewoon zichtbaar/klikbaar maakt (bv. een "werkbladen"-knop bij een les in
  de wachtrij) — dit is dus vooral een UI-aandachtspunt, geen ontbrekend
  stuk datamodel.
- **Klasweergave** (`components/worksheets/InteractiveLessonPlayer.tsx`):
  speelt zo'n blokken-array fullscreen af, pauzeert de video automatisch bij
  vragen, toetsenbordbediening, 16:9-letterbox.
- **Les-editor** (`components/lessons/LessonEditor.tsx`): blokken herordenen,
  bewerken, toevoegen, verwijderen, opslaan.
- **API-routes** (`app/api/lessons/`): genereren, ophalen, bewerken, verwijderen.

**Dit is allemaal bruikbaar als bouwsteen voor "de inhoud van één les uit de
wachtrij", maar mist nog totaal de planner-laag erboven.** Die ontbrekende
laag — het weekrooster per leraar, de wachtrij per vak/groep, en de dagelijkse
match daartussen (zie "Ritme + Wachtrij" hierboven) — is precies waar ik jouw
plan voor wil.

## Eigen onderzoek naar Gynzy en vergelijkbare producten

Lees eerst **`docs/gynzy-onderzoek/00-overzicht.md`** (en de 3 bestanden
waar dat naar verwijst) — een eigen dossier met observaties over hoe Gynzy,
LessonUp, Prowise Presenter, Squla en Junior Einstein dit soort dingen
aanpakken. Relevant voor jouw plan, onder andere:

- Gynzy navigeert primair op **vak**, leerjaar is een filter daarbinnen.
- Gynzy's **dagschema-sjabloon** is precies dit idee: een tijdlijn met
  vakblokken plus ingeplande activiteiten (bv. een spel om 13.00 uur) —
  bewijs dat dit een haalbaar, herkenbaar concept is, opgebouwd uit kleinere
  herbruikbare onderdelen (geen apart, nieuw systeem).
- Losse digibord-widgets (timer, verkeerslicht) zijn een verwacht onderdeel.
- Onderscheid tussen "bibliotheek" (alle beschikbare content browsen) en
  "eigen verzameling/dagplanning" (wat de leraar zelf heeft samengesteld).

## Content-gronding (waar de lesinhoud vandaan komt)

- **Wereldoriëntatie-vakken** (mens en natuur, mens en maatschappij,
  burgerschap, kunst en cultuur): al haalbaar nu. TULE (SLO's publieke
  leerlijn-tool) geeft een legitieme, gratis leerlijn-volgorde per
  groep-cluster. Klasflix heeft dit al deels uitgewerkt:
  `docs/slo-kerndoelen-po-2025.json` en `docs/slo-leergebied-mapping.json`
  in de Schooltv-search-repo (nog te kopiëren hierheen) koppelen onze
  bestaande video-tags aan de 9 SLO-2025-leergebieden.
- **Rekenen/taal/spelling/lezen**: NIET zomaar te doen door een bestaande
  commerciële methode (Wereld in Getallen, Pluspunt, e.d.) te kopiëren —
  dat is auteursrechtelijk gevoelig. Vereist een **eigen, nieuw ontworpen
  leerlijn**, gegrond in publieke wetenschappelijke bronnen. Dit is een apart,
  groter ontwerptraject — niet in scope voor een eerste versie, maar wel
  nodig voor de einddoelstelling ("alle vakken"). Er is hier al grondig
  onderzoek naar gedaan in de Schooltv-search-repo — **lees
  `../Schooltv-search/docs/PLAN-rekenmethode-oefensysteem.md` voordat je hier
  iets over concludeert**, met name:
  - **Clements & Sarama** ("learning trajectories") — een gepubliceerde,
    vrij te gebruiken wetenschappelijke basis voor de volgorde van
    reken-deelconcepten (bv. subitizing vóór tellen). De site
    learningtrajectories.org zelf is auteursrechtelijk beschermd, de
    onderliggende gepubliceerde onderzoeksliteratuur niet.
  - **AVI/CLIB** — leestekst-moeilijkheidsnormen (zinslengte/
    woordcomplexiteit) voor leesvaardigheid; exacte normtabellen zijn niet
    publiek, vereist mogelijk navraag bij de uitgever/Cito-documentatie.
  - **NEON** (en de bredere open-leermateriaal-beweging) — heeft al een
    gevalideerde, evidence-based curriculum-backbone gebouwd voor
    kernmethodes, en **mist zelf video** — precies onze sterkte. Een
    partnership is een reëel alternatief voor volledig zelf een leerlijn
    ontwerpen, maar (sectie 11 van dat document) pas interessant zodra wij
    zelf iets bewezen hebben om mee aan te komen.
  - **Khan Academy NL** (youtube.com/c/khanacademynederlands) — Nederlandse
    rekenuitleg-video's, CC BY-NC-SA-licentie (dus niet-commercieel gebruik
    alleen — relevant als je dit ooit als brondata wilt gebruiken).

## Data-architectuur (mijn voorstel — graag kritisch tegen het licht houden)

Om dubbel werk en dubbele data te voorkomen, stel ik voor dat dit project
**dezelfde onderliggende databases als Klasflix deelt**, maar geen eigen
schema-beheer voert op de bestanden die Klasflix al beheert:

- **`../Schooltv-search/data/app.db`** (gebruikers/sessies/inloggen) — alleen
  lezen/schrijven op de al bestaande tabellen (`users`, `sessions`), geen
  eigen migraties hierop. Zo hoeft een leraar niet apart in te loggen.
- **`../Schooltv-search/data/schooltv.db`** (de videobibliotheek,
  25.000+ video's met transcripten/tags) — alleen lezen. Geen zware
  hybride-AI-zoekfunctie nodig (dat vereist `@xenova/transformers` +
  `sqlite-vec`, best zwaar); een simpele eigen query op titel/vak/groep-tags
  is waarschijnlijk genoeg voor "kies een video voor dit dagblok".
- **Een eigen `data/leerlijn.db`**, met een eigen migratie-systeem, voor
  alles wat specifiek van dit project is: lessen, dagplanningen,
  standaard-bundels, enzovoort. Voorkomt dat migratie-versienummers van dit
  project en van Klasflix zelf ooit botsen op hetzelfde gedeelde bestand.

**Ik heb dit zelf bedacht maar niet grondig getoetst — graag jouw kritische
blik hierop, en gerust een ander voorstel als dat beter is.**

**Technische restrictie om rekening mee te houden:** we gebruiken geen ORM
(geen Prisma) — de bestaande code praat rechtstreeks met SQLite via
`better-sqlite3` (raw SQL, prepared statements, handmatige migraties, zie
`lib/app-db.ts`/`lib/db.ts` als voorbeeld). SQLite ondersteunt sowieso geen
foreign keys over aparte databasebestanden heen. Dat betekent: een
verwijzing vanuit `leerlijn.db` naar bijvoorbeeld een `user_id` (in `app.db`)
of een `video_id`/`item_id` (in `schooltv.db`) is altijd een "losse" ID zonder
database-afgedwongen integriteit — die moet in de applicatielaag opgelost en
gevalideerd worden (bv. bij het opslaan controleren of het item echt bestaat).
Houd de drie schema's verder volledig onafhankelijk van elkaar.

Dit brengt ook een fouttolerantie-eis met zich mee: als een video-ID waar een
les naar verwijst later niet meer blijkt te bestaan in `schooltv.db` (bv.
verwijderd), mag dat de planner of de klasweergave nooit laten crashen —
toon in dat geval een nette melding aan de leraar in plaats van een kale
foutmelding.

## Wat ik van je vraag

Denk niet meteen in code, maar in een **concreet, gefaseerd bouwplan** —
zoals we dat bij het eerdere Klasflix-werk ook deden (kleine, geteste
stappen, elke stap gecommit en geverifieerd voor je door naar de volgende
gaat). Neem in elk geval mee:

1. **Het datamodel voor "Ritme + Wachtrij"**: hoe leggen we een leraar z'n
   weekrooster vast (tijdslot → vak), en hoe leggen we de wachtrij-positie
   per vak/groep vast (welke les is de eerstvolgende)? En: een leraar kan
   ook een **eenmalige uitzondering voor vandaag** willen (les X even
   overslaan, iets anders invullen) zonder z'n vaste rooster of de
   wachtrij-volgorde blijvend te wijzigen — dat vraagt om een lichte, niet-
   destructieve manier om "vandaag even anders" vast te leggen, los van de
   twee stabiele instellingen.
   - **Lesstatus**: een les duurt zelden precies het geplande blok — de bel
     gaat, de gymles begint, en de les was pas tot en met blok 3 van de 5.
     Denk aan drie statussen (niet gestart / bezig, met een verwijzing naar
     het laatst getoonde blok / afgerond), zodat een onderbroken les de
     volgende keer **automatisch hervat** vanaf het juiste blok in plaats van
     van voren af aan te beginnen. Onze bestaande `InteractiveLessonPlayer`
     doet dit nu al lichtjes via `sessionStorage` (puur een vangnet tegen een
     ongelukkige refresh) — dit zou een **duurzame**, servergebonden versie
     daarvan worden, zodat het ook morgen nog klopt, niet alleen binnen
     dezelfde browsertab.
2. **Snelle, digibord-vriendelijke acties in plaats van slepen**: met
   Ritme+Wachtrij is de dagelijkse interactie klein — vooral "accepteer de
   klaargezette les" of "wissel 'm voor iets anders" of "schuif door naar
   volgende gelegenheid". Ontwerp dat als grote, makkelijk aan te tikken
   knoppen (geschikt voor een touchscreen-digibord voor de klas), niet als
   iets dat slepen vereist. Drag-and-drop mag wél de manier zijn waarop de
   leraar **eenmalig zijn weekrooster** instelt (dat gebeurt op een laptop,
   tijdens voorbereiding, niet live voor de klas).
   - **Wachtrij-inzicht/curatie** (los van de dagelijkse snelle acties): een
     leraar moet ergens — niet per se op het digibord, prima op een gewoon
     scherm tijdens voorbereiding — de wachtrij voor een vak kunnen inzien
     (bv. de komende 10 lessen) en herordenen, een les overslaan, of een
     zelfgemaakte les ertussen plaatsen. Denk aan een simpel, Spotify-
     playlist-achtig overzicht, geen ingewikkeld beheerscherm.
   - **Verouderde digibord-hardware**: de pc's achter digiborden op scholen
     draaien vaak op oude Windows-versies en verouderde browser-engines
     (soms ingebouwde Chromium-forks van de bordfabrikant). Houd de
     klasweergave en het dashboard lichtgewicht en backward-compatible:
     geen bleeding-edge web-API's, solide fallbacks voor fullscreen en
     16:9-video-schaling.
3. **Hoe het bestaande blokken-lesmodel** (hierboven beschreven) hierin past
   — waarschijnlijk ongewijzigd herbruikt als "wat er in één les zit die
   uit de wachtrij komt."
4. **Navigatie/dashboard-structuur** — met de Gynzy-inzichten in het
   achterhoofd (vak vs. groep als primaire as, bibliotheek vs. eigen
   verzameling).
5. **De opbouw van de leerlijn zelf** (los van de dagelijkse planner-laag):
   - **Volgorde/afhankelijkheden**: is een simpele, lineaire wachtrij per
     vak genoeg om mee te starten, of is een concept als "les B mag pas als
     les A gedaan is" (prerequisites) al vanaf het begin nodig? Mijn
     intuïtie: begin lineair/eenvoudig, maar ontwerp het datamodel niet zo
     rigide dat afhankelijkheden er later niet bij kunnen.
   - **Thematische clustering**: vooral bij wereldoriëntatie werken scholen
     vaak in blokken van 4-6 weken rond één thema (bv. "de Romeinen",
     "water"), niet met losse, ongerelateerde dagonderwerpen. Overweeg of
     lessen tot een "thema-pakket" moeten kunnen behoren, en hoe dat zich
     verhoudt tot de wachtrij per vak.
   - **SLO-doelen-dekking** (kán later): het zou waardevol zijn als een
     school kan zien welke SLO-kerndoelen al behandeld zijn op basis van
     afgeronde lessen (relevant voor verantwoording richting inspectie) —
     dit hoeft niet in de eerste versie, maar noteer het als iets waar het
     datamodel rekening mee kan houden (bv. door kerndoelen aan lessen te
     blijven koppelen, wat nu al deels gebeurt via de SLO-leergebied-mapping).
6. **Een concreet startpunt**: welk klein, afgebakend stukje bewijst het
   mechanisme het snelst (bijvoorbeeld: één week programma's voor één groep,
   één leergebied), voordat we opschalen naar een heel jaar/alle vakken.
   **Harde restrictie voor dit startpunt: uitsluitend Wereldoriëntatie**
   (mens en natuur, mens en maatschappij, burgerschap, kunst en cultuur) —
   daarvoor staan de Schooltv-video's, transcripten én de SLO-2025-mapping al
   klaar (zie "Content-gronding" hierboven). Laat rekenen/taal/spelling/lezen
   volledig buiten deze eerste fase; dat leidt alleen maar af van het
   Ritme+Wachtrij-mechanisme, dat sowieso vak-onafhankelijk moet werken.

Stel gerust verhelderende vragen voordat je een plan schrijft — ik heb tijd
zat en wil dit goed doen, niet snel.
