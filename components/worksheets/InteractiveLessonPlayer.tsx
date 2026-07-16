"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Loader2, RotateCw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { KlasflixLogo } from "@/components/ui/brand-chrome";
import type { WorksheetQuestion } from "@/lib/worksheets";
import type { LessonBlock } from "@/lib/lessons";
import type { SearchItem } from "@/lib/types";
import { isYoutubeItem, youtubeVideoIdFromItem } from "@/lib/youtube-client";

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const POLL_MS = 300;
// Schooltv-speler is niet extern besturbaar (bevestigd: geen postMessage-brug,
// alleen same-origin play/pause/seek na eigen NPO-ondertekeningssleutel, die
// we niet hebben). We "gokken" daarom op basis van een eigen klok i.p.v. de
// echte afspeeltijd. Pauzeer expres iets LATER dan het geschatte moment (kans
// dat het antwoord al gegeven is, i.p.v. de vraag te vroeg te tonen). Bij
// hervatten spelen we maar een deel van die marge opnieuw af (niet de volle
// vertraging) -- anders voelt elke hervatting als een onnodige herhaling.
const SCHOOLTV_PAUSE_DELAY_SEC = 10;
const SCHOOLTV_RESUME_REWIND_SEC = 5;
// Voorkomt dat twee vragen die de AI toevallig vlak na elkaar in de video
// heeft geplaatst ook vlak na elkaar pauzeren. Vragen die minder dan dit
// aantal seconden uit elkaar liggen worden samengevoegd tot één pauzemoment
// (op het tijdstip van de LAATSTE van de twee) en daarna gewoon na elkaar
// getoond, zonder dat de video ertussen weer even afspeelt.
const MIN_GAP_BETWEEN_PAUSES_SEC = 20;
// Bijna alle bronvideo's zijn 16:9. Net als Netflix/YouTube: de video krijgt
// altijd zijn eigen verhouding, met zwarte balken eromheen i.p.v. uitrekken
// of (bij een derde-partij-iframe zoals player.ntr.nl) een vorm opdringen
// waar hun eigen pagina niet in past -- dat laatste was precies de oorzaak
// van de eerder gerapporteerde schuifbalk.
const VIDEO_ASPECT = 16 / 9;

type TimestampedQuestion = WorksheetQuestion & { timestampSec: number };

interface Stop {
  /** Moment waarop de video pauzeert -- het tijdstip van de LAATSTE vraag in de groep. */
  triggerAt: number;
  questions: TimestampedQuestion[];
}

interface YTPlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  destroy: () => void;
}

function progressStorageKey(key: string): string {
  return `klasflix-lesson-progress:${key}`;
}

// Alleen "bij welke vraag was ik" -- geen antwoorden, geen leerlingdata.
// Puur een vangnet tegen een ongelukkige refresh/sluiting midden in de les.
function readSavedStopIndex(key: string, stopCount: number): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.sessionStorage.getItem(progressStorageKey(key));
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n > 0 && n < stopCount ? n : 0;
  } catch {
    return 0;
  }
}

function blockProgressStorageKey(progressKey: string): string {
  return `klasflix-lesson-block-progress:${progressKey}`;
}

// Zelfde vangnet, maar dan op het niveau van "bij welk blok van de les was
// ik" (tekst/video/vraag) -- los van de per-video stop-voortgang hierboven.
function readSavedBlockIndex(progressKey: string, blockCount: number): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.sessionStorage.getItem(blockProgressStorageKey(progressKey));
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n > 0 && n < blockCount ? n : 0;
  } catch {
    return 0;
  }
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement,
        options: {
          videoId: string;
          host?: string;
          width?: number | string;
          height?: number | string;
          playerVars?: Record<string, number | string>;
          events?: { onReady?: () => void };
        },
      ) => YTPlayer;
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

// Laadt het IFrame-API-script hoogstens één keer (component kan meerdere
// keren gemount/unmount worden binnen dezelfde pagina-sessie).
function loadYoutubeApi(): Promise<void> {
  return new Promise((resolve) => {
    if (window.YT?.Player) {
      resolve();
      return;
    }
    if (!document.getElementById("youtube-iframe-api")) {
      const script = document.createElement("script");
      script.id = "youtube-iframe-api";
      script.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(script);
    }
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
  });
}

function schooltvSrcFor(playerLoc: string, startSec: number): string {
  return `${playerLoc}&start=${Math.max(0, Math.floor(startSec))}&autoplay=1`;
}

// Focus verplaatsen naar de "Verder"-knop zodra die verschijnt: anders blijft
// het toetsenbord "vast zitten" in bv. de YouTube-iframe (cross-origin, vangt
// geen keydown op onze eigen pagina af) en werkt spatie/Enter niet totdat de
// docent ergens buiten de video klikt. Sommige knoppen staan tegelijk in een
// brede-scherm-balk én een mobiele overlay (twee exemplaren in de DOM) --
// bewust het exemplaar zoeken dat op dit schermformaat zichtbaar is
// (offsetParent === null bij display:none via md:hidden/hidden).
function focusContinueButton(): void {
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-lesson-continue="true"]');
  for (const btn of buttons) {
    if (btn.offsetParent !== null) {
      btn.focus();
      break;
    }
  }
}

/** Toetsenbordbediening als een presentatie-clicker: spatie/Enter/pijl-rechts. */
function useAdvanceKey(onKey: () => void): void {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== " " && e.key !== "Enter" && e.key !== "ArrowRight") return;
      e.preventDefault();
      onKey();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onKey]);
}

/**
 * Eén "vraag"-blok in klasweergave: toont de vraag met opties/antwoordsleutel,
 * eerst "Toon antwoord" (of direct door bij meerkeuze na reveal), dan
 * "Volgende vraag"/"Verder". Wordt gebruikt voor zowel losse vraag-blokken
 * als quiz-blokken (een reeks vragen) en de pauzevragen binnen een video-blok.
 */
function QuestionCard({
  question,
  questionLabel,
  revealed,
  onReveal,
  onContinue,
  continueLabel,
}: {
  question: WorksheetQuestion;
  questionLabel: string;
  revealed: boolean;
  onReveal: () => void;
  onContinue: () => void;
  continueLabel: string;
}) {
  return (
    <>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground md:text-sm">
        {questionLabel}
      </p>
      <p className="mt-1.5 text-lg font-semibold text-foreground md:mt-3 md:text-2xl lg:text-[1.75rem] lg:leading-snug">
        {question.question}
      </p>

      {question.type === "multiple_choice" ? (
        <div className="mt-4 space-y-2 md:mt-6 md:space-y-3">
          {question.options.map((opt, oi) => {
            const isCorrect = question.correctIndex === oi;
            return (
              <div
                key={oi}
                className={cn(
                  "flex items-center gap-2 rounded-lg border-2 p-2.5 text-sm transition md:gap-3 md:p-3.5 md:text-base",
                  revealed && isCorrect
                    ? "border-po-text bg-po-bg/50 font-semibold text-po-text"
                    : "border-border text-foreground",
                )}
              >
                <span className="w-5 shrink-0 text-xs font-bold text-muted-foreground md:text-sm">
                  {LETTERS[oi]}
                </span>
                {opt}
                {revealed && isCorrect && (
                  <CheckCircle2 className="ml-auto h-4 w-4 shrink-0 text-po-text md:h-5 md:w-5" />
                )}
              </div>
            );
          })}
        </div>
      ) : (
        revealed && (
          <p className="mt-4 rounded-lg bg-secondary/40 p-3 text-sm text-foreground md:mt-6 md:p-4 md:text-base">
            {question.answer}
          </p>
        )
      )}

      <div className="mt-5 flex justify-end gap-2 md:mt-8">
        {!revealed && (
          <Button
            type="button"
            variant="outline"
            onClick={onReveal}
            className="md:h-11 md:px-5 md:text-base"
          >
            Toon antwoord
          </Button>
        )}
        <Button
          data-lesson-continue="true"
          type="button"
          onClick={onContinue}
          className="md:h-11 md:px-5 md:text-base"
        >
          {continueLabel}
        </Button>
      </div>
    </>
  );
}

/** Rustige titelslide voor een "tekst"-blok (lesdoel-intro, afsluiting). */
function SlideBlockView({
  titel,
  inhoud,
  onAdvance,
}: {
  titel?: string;
  inhoud: string;
  onAdvance: () => void;
}) {
  useAdvanceKey(onAdvance);
  useEffect(() => focusContinueButton(), []);

  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black p-4">
      <div className="w-full max-w-2xl rounded-2xl border-2 border-border bg-background p-8 text-center shadow-2xl md:p-12">
        {titel && (
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground md:text-sm">
            {titel}
          </p>
        )}
        <p className="mt-3 text-xl font-semibold leading-snug text-foreground md:text-3xl">{inhoud}</p>
        <Button
          data-lesson-continue="true"
          type="button"
          onClick={onAdvance}
          className="mt-8 md:h-11 md:px-6 md:text-base"
        >
          Verder
        </Button>
      </div>
    </div>
  );
}

/** Eén of meer vragen na elkaar, los van een video -- voor "vraag"- en "quiz"-blokken. */
function QuestionSequenceView({
  vragen,
  onAdvance,
}: {
  vragen: WorksheetQuestion[];
  onAdvance: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const question = vragen[index];
  const hasMore = index < vragen.length - 1;

  function next() {
    if (hasMore) {
      setIndex((i) => i + 1);
      setRevealed(false);
      return;
    }
    onAdvance();
  }

  useAdvanceKey(() => (revealed ? next() : setRevealed(true)));
  useEffect(() => focusContinueButton(), [index]);

  if (!question) return null;

  return (
    <div className="absolute inset-0 flex items-center justify-center bg-black p-4">
      <div className="w-full max-w-2xl rounded-2xl border-2 border-border bg-background p-6 shadow-2xl md:p-10">
        <QuestionCard
          question={question}
          questionLabel={`Vraag ${index + 1} van ${vragen.length}`}
          revealed={revealed}
          onReveal={() => setRevealed(true)}
          onContinue={next}
          continueLabel={hasMore ? "Volgende vraag" : "Verder"}
        />
      </div>
    </div>
  );
}

/**
 * Eén "video"-blok: speelt de video af en pauzeert vanzelf op elk moment
 * waarop een pauzevraag hoort, toont de vraag, hervat zodra de leraar op
 * "Verder" klikt. Roept `onAdvance` aan zodra de laatste pauzevraag is
 * afgehandeld (of meteen als de video/vragen niet afspeelbaar blijken).
 *
 * YouTube: precies, via de IFrame Player API (echte pause/getCurrentTime).
 * Schooltv: bij benadering, via een eigen klok (zie SCHOOLTV_PAUSE_DELAY_SEC)
 * — er bestaat geen manier om deze speler van buitenaf te besturen of de
 * actuele afspeeltijd uit te lezen.
 */
function VideoBlockView({
  item,
  pauzevragen,
  resumeKey,
  onAdvance,
}: {
  item: SearchItem;
  pauzevragen: WorksheetQuestion[];
  resumeKey: string;
  onAdvance: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const clockRef = useRef<{ videoTimeAtLoad: number; loadedAt: number }>({
    videoTimeAtLoad: 0,
    loadedAt: Date.now(),
  });

  // Past de video (YouTube-div of Schooltv-iframe) op een 16:9-oppervlak dat
  // zo groot mogelijk binnen de beschikbare ruimte past -- inclusief het
  // moment dat de rechterbalk in-/uitschuift, zodat de video netjes meekrimpt
  // i.p.v. vervormt of z'n verhouding kwijtraakt.
  const [videoSize, setVideoSize] = useState({ width: 0, height: 0 });
  // Toont "kantel je telefoon" alleen wanneer het echt helpt: smal scherm
  // (telefoon, geen tablet/desktop) én de letterboxing daadwerkelijk fors is.
  const [showRotateHint, setShowRotateHint] = useState(false);
  const [rotateHintDismissed, setRotateHintDismissed] = useState(false);
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const compute = () => {
      const { width: w, height: h } = el.getBoundingClientRect();
      if (w <= 0 || h <= 0) return;
      const fitWidth = Math.min(w, h * VIDEO_ASPECT);
      const fitHeight = fitWidth / VIDEO_ASPECT;
      setVideoSize({ width: fitWidth, height: fitHeight });
      setShowRotateHint(w < 768 && fitHeight < h * 0.5);
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fromYoutube = isYoutubeItem(item);
  const videoId = fromYoutube ? youtubeVideoIdFromItem(item) : null;
  const schooltvPlayable = !fromYoutube && !!item.playerLoc?.includes("player.ntr.nl");
  const [schooltvSrc, setSchooltvSrc] = useState<string | null>(null);

  const stops = useMemo(() => {
    const sorted = pauzevragen
      .filter((q): q is TimestampedQuestion => typeof q.timestampSec === "number")
      .sort((a, b) => a.timestampSec - b.timestampSec);
    const result: Stop[] = [];
    for (const q of sorted) {
      const last = result[result.length - 1];
      if (last && q.timestampSec - last.triggerAt < MIN_GAP_BETWEEN_PAUSES_SEC) {
        // Te dichtbij de vorige vraag -- samen tonen bij één pauze i.p.v. de
        // video er nog een keer voor te onderbreken.
        last.questions.push(q);
        last.triggerAt = q.timestampSec;
      } else {
        result.push({ triggerAt: q.timestampSec, questions: [q] });
      }
    }
    return result;
  }, [pauzevragen]);

  const [ready, setReady] = useState(false);
  const [nextIndex, setNextIndex] = useState(() => readSavedStopIndex(resumeKey, stops.length));
  const [activeStop, setActiveStop] = useState<Stop | null>(null);
  const [questionInStop, setQuestionInStop] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const unplayable = fromYoutube
    ? !videoId || stops.length === 0
    : !schooltvPlayable || stops.length === 0;

  // Kan niet afgespeeld worden (geen playable video of geen pauzevragen) --
  // meteen door naar het volgende blok i.p.v. de les hier vast te laten lopen.
  useEffect(() => {
    if (unplayable) onAdvance();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unplayable]);

  // Onthoudt alleen "bij welke vraag was ik" (geen antwoorden) zodat een
  // ongelukkige refresh/sluiting midden in de les niet betekent dat je
  // helemaal opnieuw moet beginnen.
  useEffect(() => {
    if (typeof window === "undefined" || nextIndex === 0) return;
    try {
      window.sessionStorage.setItem(progressStorageKey(resumeKey), String(nextIndex));
    } catch {
      // sessionStorage kan uitgeschakeld zijn (privacymodus) -- geen probleem, gewoon geen vangnet.
    }
  }, [nextIndex, resumeKey]);

  useAdvanceKey(() => {
    if (!activeStop) return;
    if (!revealed) {
      setRevealed(true);
    } else {
      continuePlaying();
    }
  });

  useEffect(() => {
    if (activeStop) focusContinueButton();
  }, [activeStop]);

  // --- YouTube: precieze besturing via de IFrame Player API ---
  useEffect(() => {
    if (!fromYoutube || !videoId || !containerRef.current) return;
    let cancelled = false;
    loadYoutubeApi().then(() => {
      if (cancelled || !containerRef.current || !window.YT) return;
      playerRef.current = new window.YT.Player(containerRef.current, {
        videoId,
        host: "https://www.youtube-nocookie.com",
        width: "100%",
        height: "100%",
        playerVars: { autoplay: 1, rel: 0 },
        events: {
          onReady: () => {
            // Bij hervatten (opgeslagen voortgang): meteen doorspoelen naar waar
            // de vorige keer gebleven was, i.p.v. weer bij het begin te kijken.
            const resumeStop = nextIndex > 0 ? stops[nextIndex - 1] : null;
            if (resumeStop) playerRef.current?.seekTo(resumeStop.triggerAt, true);
            setReady(true);
          },
        },
      });
    });
    return () => {
      cancelled = true;
      playerRef.current?.destroy();
      playerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromYoutube, videoId]);

  useEffect(() => {
    if (!fromYoutube || !ready || activeStop) return;
    const next = stops[nextIndex];
    if (!next) return;
    pollRef.current = setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      if (player.getCurrentTime() >= next.triggerAt) {
        player.pauseVideo();
        setActiveStop(next);
        setQuestionInStop(0);
        setRevealed(false);
      }
    }, POLL_MS);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [fromYoutube, ready, nextIndex, activeStop, stops]);

  // --- Schooltv: gok-modus via een eigen klok, geen echte terugkoppeling ---
  useEffect(() => {
    if (!schooltvPlayable || !item.playerLoc) return;
    // Bij hervatten (opgeslagen voortgang): start bij het vorige pauzemoment
    // i.p.v. weer helemaal bij het begin -- zelfde formule als een normale
    // hervatting via continuePlaying() (triggerAt + pauzevertraging - marge).
    const resumeStop = nextIndex > 0 ? stops[nextIndex - 1] : null;
    const startAt = resumeStop
      ? Math.max(0, resumeStop.triggerAt + SCHOOLTV_PAUSE_DELAY_SEC - SCHOOLTV_RESUME_REWIND_SEC)
      : 0;
    setSchooltvSrc(schooltvSrcFor(item.playerLoc, startAt));
    clockRef.current = { videoTimeAtLoad: startAt, loadedAt: Date.now() };
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schooltvPlayable]);

  useEffect(() => {
    if (!schooltvPlayable || !ready || activeStop) return;
    const next = stops[nextIndex];
    if (!next) return;
    const target = next.triggerAt + SCHOOLTV_PAUSE_DELAY_SEC;
    pollRef.current = setInterval(() => {
      const estimated =
        clockRef.current.videoTimeAtLoad + (Date.now() - clockRef.current.loadedAt) / 1000;
      if (estimated >= target) {
        setSchooltvSrc(null); // "pauzeren" = de iframe volledig weghalen (stopt beeld + geluid)
        setActiveStop(next);
        setQuestionInStop(0);
        setRevealed(false);
      }
    }, POLL_MS);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [schooltvPlayable, ready, nextIndex, activeStop, stops]);

  function continuePlaying() {
    if (!activeStop) return;
    // Nog een vraag te gaan binnen dezelfde pauze (samengevoegd omdat ze
    // vlak na elkaar in de video staan) -- gewoon doorklikken, video blijft
    // gepauzeerd, niet opnieuw afspelen.
    if (questionInStop < activeStop.questions.length - 1) {
      setQuestionInStop((i) => i + 1);
      setRevealed(false);
      return;
    }
    const finishedStop = activeStop;
    const isLast = nextIndex >= stops.length - 1;
    setActiveStop(null);
    setQuestionInStop(0);
    setRevealed(false);
    if (isLast) {
      try {
        window.sessionStorage.removeItem(progressStorageKey(resumeKey));
      } catch {
        // zie hierboven
      }
      onAdvance();
      return;
    }
    if (fromYoutube) {
      playerRef.current?.playVideo();
    } else if (schooltvPlayable && item.playerLoc) {
      // Herstart een stukje vóór het pauzemoment (niet de volle vertraging
      // terug) -- kleine overlap als vangnet, zonder dat elke hervatting
      // aanvoelt als een onnodige herhaling.
      const resumeAt = finishedStop.triggerAt + SCHOOLTV_PAUSE_DELAY_SEC - SCHOOLTV_RESUME_REWIND_SEC;
      setSchooltvSrc(schooltvSrcFor(item.playerLoc, resumeAt));
      clockRef.current = { videoTimeAtLoad: resumeAt, loadedAt: Date.now() };
    }
    setNextIndex((i) => i + 1);
  }

  if (unplayable) return null;

  const activeQuestion = activeStop ? activeStop.questions[questionInStop] : null;
  const hasMoreInStop = !!activeStop && questionInStop < activeStop.questions.length - 1;
  const totalQuestions = stops.reduce((sum, s) => sum + s.questions.length, 0);
  const questionsBeforeActiveStop = stops
    .slice(0, nextIndex)
    .reduce((sum, s) => sum + s.questions.length, 0);
  const questionNumber = questionsBeforeActiveStop + questionInStop + 1;

  // Herbruikt in zowel de rechterbalk (breder scherm) als de overlay-kaart
  // (mobiel, te weinig ruimte voor een aparte balk naast de video).
  const questionBody = activeQuestion && (
    <QuestionCard
      question={activeQuestion}
      questionLabel={`Vraag ${questionNumber} van ${totalQuestions}`}
      revealed={revealed}
      onReveal={() => setRevealed(true)}
      onContinue={continuePlaying}
      continueLabel={hasMoreInStop ? "Volgende vraag" : "Verder"}
    />
  );

  return (
    <>
      <div ref={stageRef} className="relative flex h-full min-w-0 flex-1 items-center justify-center bg-black">
        <div style={{ width: videoSize.width || undefined, height: videoSize.height || undefined }}>
          {fromYoutube ? (
            <div ref={containerRef} className="h-full w-full" />
          ) : (
            schooltvSrc && (
              <iframe
                src={schooltvSrc}
                title={item.title}
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                allowFullScreen
                scrolling="no"
                className="h-full w-full"
              />
            )
          )}
        </div>

        {fromYoutube && !ready && (
          <div className="absolute inset-0 flex items-center justify-center bg-black">
            <Loader2 className="h-8 w-8 animate-spin text-white/60" />
          </div>
        )}

        {showRotateHint && !rotateHintDismissed && (
          <div className="absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/10 py-1.5 pl-3 pr-1.5 text-xs font-medium text-white/80">
            <RotateCw className="h-3.5 w-3.5 shrink-0" />
            Kantel je telefoon voor een groter beeld
            <button
              type="button"
              onClick={() => setRotateHintDismissed(true)}
              className="shrink-0 rounded-full p-1 hover:bg-white/10 hover:text-white"
              aria-label="Melding sluiten"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Breder scherm: video schaalt naar links, vraag verschijnt in een vaste balk rechts */}
      <div
        className={cn(
          "relative hidden h-full shrink-0 flex-col overflow-y-auto bg-background transition-[width] duration-300 ease-out md:flex",
          activeQuestion ? "w-full max-w-[460px] border-l border-white/10" : "w-0",
        )}
      >
        {activeQuestion && (
          <>
            <div className="absolute right-5 top-5">
              <KlasflixLogo size="sm" />
            </div>
            <div className="flex flex-1 flex-col justify-center px-6 py-8 md:px-8">{questionBody}</div>
          </>
        )}
      </div>

      {/* Mobiel: te weinig ruimte naast de video voor een aparte balk */}
      {activeQuestion && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70 p-4 md:hidden">
          <div className="w-full max-w-xl rounded-2xl border-2 border-border bg-background p-6 shadow-2xl">
            {questionBody}
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Leraar-geleide, klassikale digibord-weergave van een volledige les: speelt
 * de `blocks`-array van een Lesson na elkaar af (tekst-slide / video met
 * pauzevragen / losse vraag / quiz). Geen leerlingdata, geen opgeslagen
 * antwoorden — puur afspelen + tonen, met een sessionStorage-vangnet tegen
 * een ongelukkige refresh/sluiting midden in de les.
 */
export function InteractiveLessonPlayer({
  title,
  blocks,
  items,
  progressKey,
  onClose,
}: {
  /** Titel in de header — bv. de video- of lestitel. */
  title: string;
  blocks: LessonBlock[];
  /** Video-items die door "video"-blokken worden aangesproken, per itemId. */
  items: Record<string, SearchItem>;
  /** Unieke sleutel voor het voortgangs-vangnet (bv. worksheet- of lesson-id). */
  progressKey: string;
  onClose: () => void;
}) {
  const [blockIndex, setBlockIndex] = useState(() => readSavedBlockIndex(progressKey, blocks.length));

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      if (blockIndex > 0 && blockIndex < blocks.length) {
        window.sessionStorage.setItem(blockProgressStorageKey(progressKey), String(blockIndex));
      } else {
        window.sessionStorage.removeItem(blockProgressStorageKey(progressKey));
      }
    } catch {
      // sessionStorage kan uitgeschakeld zijn (privacymodus) -- geen probleem, gewoon geen vangnet.
    }
  }, [blockIndex, blocks.length, progressKey]);

  // Zelfde patroon als PlayerModal: body-scroll vergrendelen zolang deze
  // fullscreen-overlay open is (anders blijft de onderliggende pagina-
  // scrollbar zichtbaar/actief) + Escape sluit de les.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  function advance() {
    setBlockIndex((i) => i + 1);
  }

  const done = blockIndex >= blocks.length;
  const currentBlock = done ? null : blocks[blockIndex];
  const currentItem = currentBlock?.type === "video" ? items[currentBlock.itemId] : undefined;
  const showGuessBadge = !!currentItem && !isYoutubeItem(currentItem);

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-black">
      <div className="flex items-center justify-between px-4 py-3">
        <span className="truncate text-sm font-medium text-white/80">{title}</span>
        <div className="flex items-center gap-2">
          {showGuessBadge && (
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/70">
              Geschatte pauzemomenten
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-md p-1.5 text-white/70 hover:bg-white/10 hover:text-white"
            aria-label="Sluiten"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="relative flex flex-1 overflow-hidden">
        {currentBlock?.type === "video" && currentItem && (
          <VideoBlockView
            key={blockIndex}
            item={currentItem}
            pauzevragen={currentBlock.pauzevragen}
            resumeKey={`${progressKey}:${blockIndex}`}
            onAdvance={advance}
          />
        )}
        {currentBlock?.type === "tekst" && (
          <SlideBlockView
            key={blockIndex}
            titel={currentBlock.titel}
            inhoud={currentBlock.inhoud}
            onAdvance={advance}
          />
        )}
        {currentBlock?.type === "vraag" && (
          <QuestionSequenceView key={blockIndex} vragen={[currentBlock.vraag]} onAdvance={advance} />
        )}
        {currentBlock?.type === "quiz" && (
          <QuestionSequenceView key={blockIndex} vragen={currentBlock.vragen} onAdvance={advance} />
        )}

        {done && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/80 p-4">
            <div className="rounded-2xl border-2 border-border bg-background p-6 text-center shadow-2xl">
              <p className="text-lg font-semibold text-foreground">Klaar!</p>
              <p className="mt-1 text-sm text-muted-foreground">De hele les is doorlopen.</p>
              <Button type="button" className="mt-4" onClick={onClose}>
                Sluiten
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
