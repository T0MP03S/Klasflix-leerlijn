import type { MediaType } from "./types";

export function formatDuration(seconds?: number | null): string {
  if (seconds == null || Number.isNaN(seconds) || seconds < 0) return "";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** "5:30" of "330" -> 330 seconden; leeg/ongeldig -> undefined. */
export function parseTimeInput(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const m = trimmed.match(/^(\d+):(\d{1,2})$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  return undefined;
}

// Korte, leesbare duur: "45 sec", "5 min", "1 u 30 m".
export function humanDuration(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return "";
  if (seconds < 60) return `${Math.round(seconds)} sec`;
  const totalMin = Math.round(seconds / 60);
  if (totalMin < 60) return `${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m === 0 ? `${h} u` : `${h} u ${m} m`;
}

export const MEDIA_EMOJI: Record<string, string> = {
  video: "🎬",
  quiz: "❓",
  schoolplaat: "🖼️",
  tijdlijn: "📜",
  scrollverhaal: "📖",
  afspeellijst: "📂",
  podcast: "🎧",
  overig: "✨",
};

export const MEDIA_LABEL: Record<string, string> = {
  video: "Video",
  quiz: "Quiz",
  schoolplaat: "Schoolplaat",
  tijdlijn: "Tijdlijn",
  scrollverhaal: "Scrollverhaal",
  afspeellijst: "Afspeellijst",
  podcast: "Podcast",
  overig: "Overig",
};

export function mediaEmoji(t: MediaType | string): string {
  return MEDIA_EMOJI[t] ?? "✨";
}

export const DIFFICULTY_LABEL: Record<string, string> = {
  makkelijk: "Makkelijk",
  gemiddeld: "Gemiddeld",
  moeilijk: "Moeilijk",
};

export const TRANSCRIPT_LABEL: Record<"npo" | "whisper" | "youtube_caption", string> = {
  npo: "Officiële ondertitel (NPO)",
  whisper: "Automatisch getranscribeerd (Whisper)",
  youtube_caption: "YouTube-ondertitel",
};

export const CONTENT_SOURCE_LABEL: Record<"schooltv" | "youtube" | "schatkamer", string> = {
  schooltv: "Schooltv",
  youtube: "YouTube",
  schatkamer: "Schatkamer",
};
