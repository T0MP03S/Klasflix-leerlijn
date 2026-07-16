"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Loader2,
  Trash2,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  PlayCircle,
  Plus,
  FileText,
  Video,
  HelpCircle,
  ListChecks,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Lesson, LessonBlock } from "@/lib/lessons";
import type { WorksheetQuestion } from "@/lib/worksheets";
import type { SearchItem } from "@/lib/types";
import { InteractiveLessonPlayer } from "@/components/worksheets/InteractiveLessonPlayer";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

const BLOCK_LABELS: Record<LessonBlock["type"], string> = {
  tekst: "Tekst",
  video: "Video",
  vraag: "Vraag",
  quiz: "Quiz",
};

const BLOCK_ICONS: Record<LessonBlock["type"], typeof FileText> = {
  tekst: FileText,
  video: Video,
  vraag: HelpCircle,
  quiz: ListChecks,
};

function emptyQuestion(type: "open" | "multiple_choice"): WorksheetQuestion {
  return type === "open"
    ? { type: "open", question: "Nieuwe vraag (pas aan)", answer: "Modelantwoord (pas aan)" }
    : {
        type: "multiple_choice",
        question: "Nieuwe vraag (pas aan)",
        options: ["Optie A", "Optie B", "Optie C", "Optie D"],
        correctIndex: 0,
      };
}

/** Zelfde bewerk-UI per vraag als WorksheetEditor, hier losgetrokken zodat
 * hij herbruikt kan worden binnen tekst-onafhankelijke vraag/quiz-blokken
 * én binnen de pauzevragen van een video-blok. */
function QuestionEditorCard({
  question,
  onChange,
  onRemove,
}: {
  question: WorksheetQuestion;
  onChange: (patch: Partial<WorksheetQuestion>) => void;
  onRemove: () => void;
}) {
  return (
    <div className="rounded-xl border border-border bg-secondary/20 p-3">
      <div className="flex items-start justify-between gap-2">
        <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-foreground">
          {question.type === "open" ? "Open vraag" : "Meerkeuze"}
        </span>
        <button
          type="button"
          onClick={onRemove}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
          aria-label="Vraag verwijderen"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <textarea
        value={question.question}
        onChange={(e) => onChange({ question: e.target.value })}
        rows={2}
        className="mt-2 w-full rounded-lg border-2 border-input bg-background px-3 py-2 text-sm font-medium shadow-sm outline-none focus:border-accent"
      />

      {question.type === "open" ? (
        <div className="mt-2">
          <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Modelantwoord
          </label>
          <textarea
            value={question.answer}
            onChange={(e) => onChange({ answer: e.target.value })}
            rows={2}
            className="mt-1.5 w-full rounded-lg border-2 border-input bg-background px-3 py-2 text-sm shadow-sm outline-none focus:border-accent"
          />
        </div>
      ) : (
        <div className="mt-2 space-y-1.5">
          {question.options.map((opt, oi) => {
            const isCorrect = question.correctIndex === oi;
            return (
              <div
                key={oi}
                className={cn(
                  "flex items-center gap-2 rounded-lg border-2 p-1.5 transition",
                  isCorrect ? "border-po-text bg-po-bg/50" : "border-transparent",
                )}
              >
                <input
                  type="radio"
                  checked={isCorrect}
                  onChange={() => onChange({ correctIndex: oi })}
                  aria-label={`${LETTERS[oi]} is het juiste antwoord`}
                />
                <span
                  className={cn(
                    "w-5 text-xs font-bold",
                    isCorrect ? "text-po-text" : "text-muted-foreground",
                  )}
                >
                  {LETTERS[oi]}
                </span>
                <input
                  value={opt}
                  onChange={(e) => {
                    const options = [...question.options];
                    options[oi] = e.target.value;
                    onChange({ options });
                  }}
                  className="flex h-8 w-full rounded-md border-2 border-input bg-background px-2 text-sm shadow-sm outline-none focus:border-accent"
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function LessonEditor({
  lesson,
  items,
}: {
  lesson: Lesson;
  /** Video-items voor "video"-blokken, per itemId. */
  items: Record<string, SearchItem>;
}) {
  const [blocks, setBlocks] = useState<LessonBlock[]>(lesson.blocks);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const addMenuRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  function moveBlock(index: number, dir: -1 | 1) {
    setBlocks((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function removeBlock(index: number) {
    setBlocks((prev) => prev.filter((_, i) => i !== index));
  }

  function updateBlock(index: number, next: LessonBlock) {
    setBlocks((prev) => prev.map((b, i) => (i === index ? next : b)));
  }

  function addBlock(block: LessonBlock) {
    setBlocks((prev) => [...prev, block]);
    setAddMenuOpen(false);
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/lessons/${lesson.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blocks }),
      });
      const data = (await res.json()) as { lesson?: Lesson; error?: string };
      if (!res.ok || !data.lesson) {
        setError(data.error || "Opslaan mislukt");
        return;
      }
      setBlocks(data.lesson.blocks);
      setSavedAt(Date.now());
    } catch {
      setError("Er is iets misgegaan. Probeer het opnieuw.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!confirm("Les permanent verwijderen?")) return;
    setDeleting(true);
    try {
      await fetch(`/api/lessons/${lesson.id}`, { method: "DELETE" });
      router.push("/mijn-lessen");
      router.refresh();
    } catch {
      setError("Verwijderen mislukt.");
      setDeleting(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <a
          href="/mijn-lessen"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Mijn lessen
        </a>
      </div>

      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">{lesson.itemTitle}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {lesson.leergebied} · {lesson.groep} · {blocks.length} blokken
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={() => setPlaying(true)} className="gap-1.5" disabled={blocks.length === 0}>
            <PlayCircle className="h-4 w-4" />
            Start les
          </Button>
          <Button type="button" onClick={save} disabled={saving || blocks.length === 0}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Opslaan
          </Button>
          <Button type="button" variant="outline" onClick={remove} disabled={deleting}>
            {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      <div className="mt-6 space-y-4">
        {blocks.map((block, i) => {
          const Icon = BLOCK_ICONS[block.type];
          return (
            <div key={i} className="rounded-2xl border-2 border-border bg-background p-5 shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary font-display text-sm font-bold text-foreground">
                    {i + 1}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-foreground">
                    <Icon className="h-3.5 w-3.5" />
                    {BLOCK_LABELS[block.type]}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveBlock(i, -1)}
                    disabled={i === 0}
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30"
                    aria-label="Blok omhoog"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveBlock(i, 1)}
                    disabled={i === blocks.length - 1}
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-30"
                    aria-label="Blok omlaag"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeBlock(i)}
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                    aria-label="Blok verwijderen"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-3">
                {block.type === "tekst" && (
                  <div className="space-y-2">
                    <input
                      value={block.titel ?? ""}
                      onChange={(e) => updateBlock(i, { ...block, titel: e.target.value })}
                      placeholder="Titel (optioneel, bv. Lesdoel)"
                      className="w-full rounded-lg border-2 border-input bg-background px-3 py-2 text-xs font-semibold uppercase tracking-wide shadow-sm outline-none focus:border-accent"
                    />
                    <textarea
                      value={block.inhoud}
                      onChange={(e) => updateBlock(i, { ...block, inhoud: e.target.value })}
                      rows={2}
                      className="w-full rounded-lg border-2 border-input bg-background px-3 py-2 text-sm font-medium shadow-sm outline-none focus:border-accent"
                    />
                  </div>
                )}

                {block.type === "video" && (
                  <div>
                    <p className="text-sm text-muted-foreground">
                      {items[block.itemId]?.title ?? block.itemId}
                    </p>
                    <div className="mt-2 space-y-2">
                      {block.pauzevragen.map((q, qi) => (
                        <QuestionEditorCard
                          key={qi}
                          question={q}
                          onChange={(patch) =>
                            updateBlock(i, {
                              ...block,
                              pauzevragen: block.pauzevragen.map((pq, pqi) =>
                                pqi === qi ? ({ ...pq, ...patch } as WorksheetQuestion) : pq,
                              ),
                            })
                          }
                          onRemove={() =>
                            updateBlock(i, {
                              ...block,
                              pauzevragen: block.pauzevragen.filter((_, pqi) => pqi !== qi),
                            })
                          }
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateBlock(i, { ...block, pauzevragen: [...block.pauzevragen, emptyQuestion("open")] })
                      }
                      className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Pauzevraag toevoegen
                    </button>
                  </div>
                )}

                {block.type === "vraag" && (
                  <QuestionEditorCard
                    question={block.vraag}
                    onChange={(patch) =>
                      updateBlock(i, { ...block, vraag: { ...block.vraag, ...patch } as WorksheetQuestion })
                    }
                    onRemove={() => removeBlock(i)}
                  />
                )}

                {block.type === "quiz" && (
                  <div className="space-y-2">
                    {block.vragen.map((q, qi) => (
                      <QuestionEditorCard
                        key={qi}
                        question={q}
                        onChange={(patch) =>
                          updateBlock(i, {
                            ...block,
                            vragen: block.vragen.map((vq, vqi) =>
                              vqi === qi ? ({ ...vq, ...patch } as WorksheetQuestion) : vq,
                            ),
                          })
                        }
                        onRemove={() =>
                          updateBlock(i, { ...block, vragen: block.vragen.filter((_, vqi) => vqi !== qi) })
                        }
                      />
                    ))}
                    <button
                      type="button"
                      onClick={() => updateBlock(i, { ...block, vragen: [...block.vragen, emptyQuestion("open")] })}
                      className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Quizvraag toevoegen
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div ref={addMenuRef} className="relative mt-4 inline-flex">
        <Button
          type="button"
          variant="outline"
          onClick={() => setAddMenuOpen((v) => !v)}
          className="gap-1.5"
          aria-expanded={addMenuOpen}
          aria-haspopup="true"
        >
          <Plus className="h-4 w-4" />
          Blok toevoegen
        </Button>
        {addMenuOpen && (
          <div className="absolute left-0 top-full z-10 mt-1 w-56 rounded-lg border border-border bg-background p-1 shadow-lg">
            <button
              type="button"
              onClick={() => addBlock({ type: "tekst", titel: "", inhoud: "Nieuwe tekst (pas aan)" })}
              className="block w-full rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-secondary"
            >
              Tekst-slide
            </button>
            <button
              type="button"
              onClick={() => addBlock({ type: "vraag", vraag: emptyQuestion("open") })}
              className="block w-full rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-secondary"
            >
              Open vraag
            </button>
            <button
              type="button"
              onClick={() => addBlock({ type: "vraag", vraag: emptyQuestion("multiple_choice") })}
              className="block w-full rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-secondary"
            >
              Meerkeuzevraag
            </button>
            <button
              type="button"
              onClick={() => addBlock({ type: "quiz", vragen: [emptyQuestion("multiple_choice")] })}
              className="block w-full rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-secondary"
            >
              Quiz
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mt-6 flex items-center gap-3">
        <Button type="button" onClick={save} disabled={saving || blocks.length === 0}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Opslaan
        </Button>
        {savedAt && <span className="text-xs text-muted-foreground">Opgeslagen ✓</span>}
      </div>

      {playing && (
        <InteractiveLessonPlayer
          title={lesson.itemTitle}
          blocks={blocks}
          items={items}
          progressKey={lesson.id}
          onClose={() => setPlaying(false)}
        />
      )}
    </div>
  );
}
