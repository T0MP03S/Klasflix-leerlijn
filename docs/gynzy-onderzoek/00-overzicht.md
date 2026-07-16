# Gynzy & vergelijkbare producten — onderzoeksdossier

Dit mapje bundelt eigen onderzoek naar Gynzy en vergelijkbare
digibord-/oefenplatforms, als inspiratiebron voor het Klasflix-leerlijn-project.
**Geen letterlijke overnames**: geen volledige transcripten van Gynzy's
tutorial-video's, geen kopieën van hun schermen/beeldmateriaal. Alles hieronder
is eigen samenvatting/observatie/analyse, met bronvermelding waar relevant.

## Bestanden in dit mapje

- **`01-gynzy-tutorial-index.md`** — gestructureerd overzicht van alle 37
  tutorials op gynzy.com/nl-nl/tutorials: titel, categorie, korte beschrijving.
  Puur op basis van de publieke tutorial-pagina zelf (tekst), geen video's nodig.
- **`02-gynzy-product-observaties.md`** — eigen, beschrijvende aantekeningen op
  basis van het daadwerkelijk bekijken van 5 tutorial-video's (frame-voor-frame,
  niet de audio/tekst). Laat zien hoe Gynzy's eigen leeromgeving er概 uitziet:
  navigatiestructuur, les-editor, quiz-editor, oefenreeksen, lesjablonen.
  Puur beschrijvend, geen letterlijke tekst uit de video's.
- **`03-vergelijkbare-producten.md`** — korte vergelijking met LessonUp,
  Prowise Presenter, Squla en Junior Einstein, gebaseerd op publieke
  informatie (webzoekopdrachten, juli 2026).

## Belangrijkste inzichten voor ons eigen project (samengevat)

1. **Vak is de primaire navigatie-as bij Gynzy, niet groep.** Hun
   "Bibliotheek"-scherm heeft een vakkenlijst als hoofdnavigatie
   (Rekenen & Wiskunde, Taal/Nederlands, Spelling, Engels, Wereldoriëntatie,
   Kunstzinnige oriëntatie, Bewegingsonderwijs, Digitale geletterdheid,
   Thema's, Extra's) — "Leerjaar" is een **filter binnen** die vakkenlijst,
   geen aparte eerste navigatiestap. Overweeg dit voor onze eigen dashboard-IA
   in plaats van "eerst groep, dan vak".
2. **Contenttype is een expliciete, zichtbare categorie**: Tool, Instructieles,
   Sjabloon, Activiteit, Lesidee, Oefenreeks, Klassenquiz. Dat is een rijkere
   taxonomie dan ons huidige `tekst|video|vraag|quiz`-blokmodel — de moeite
   waard om (een deel van) over te nemen naarmate het project groeit.
3. **"Bibliotheek" (browsen/ontdekken) en "Lesmap" (eigen verzameling) zijn
   apart.** Bibliotheek is de catalogus van al het beschikbare materiaal;
   Lesmap lijkt de plek waar een leraar zijn eigen samengestelde lessen
   bewaart. Onze huidige opzet (één lijst met "mijn lessen") mist dat
   onderscheid tussen "ontdekken" en "mijn eigen spullen".
4. **Instructielessen volgen letterlijk de EDI-fasenaamgeving** als tabs
   bovenaan de les-editor: Introductie / Instructie / Inoefening / Afsluiting.
   Dat bevestigt ons IGDI/EDI-gebaseerde blokkenmodel, maar Gynzy's versie
   heeft een expliciete **Introductie-fase los van Instructie** (wij hebben nu
   alleen een lesdoel-tekstblok, geen apart introductie-blok) en is een
   **volledige slide-deck** (12 slides voor 1 les), niet 4 losse blokken.
5. **Losse digibord-widgets bestaan écht en worden los op elke slide
   geplaatst**: een countdown-timer met start/reset, en een
   "verkeerslicht"-widget (rood/oranje/groen, waarschijnlijk voor
   geluidsniveau/klassenmanagement). Bevestigt de Fase-7-backlog-post over
   digibord-widgets.
6. **Klassenquiz-editor heeft een "Genereer vragen"-AI-knop**, een
   herordenbare vragenlijst, per-vraag-timer (bv. 30s), en ondersteunt
   afbeeldingen bij vragen (bv. een topografiekaart). Dicht bij wat wij al
   met AI-gegenereerde vragen doen, plus een paar features die wij nog niet
   hebben (per-vraag-timer, kaart-vragen).
7. **Oefenreeksen zijn losse, op zichzelf staande opgaven-sets** (in het
   geobserveerde voorbeeld: 46 sorteer-opgaven), met voortgangsindicator en
   voorlees-knop (tekst-naar-spraak) — geen gekoppelde video, puur oefenen.
8. **Lesjablonen omvatten letterlijk hele dagschema's** ("Planning" met
   tijdsblokken 08.30–14.00, incl. een geplande "Alpaca-race"-activiteit om
   13.00) plus losse onderdelen zoals klasafspraken en reflectievragen. Dit
   is precies de "complete schooldag"-ambitie die eerder is besproken —
   Gynzy heeft 'm al gebouwd, als sjabloon-systeem bovenop losse
   les-onderdelen, niet als één monolithisch ding.

Zie de losse bestanden voor de volledige details per onderwerp.
