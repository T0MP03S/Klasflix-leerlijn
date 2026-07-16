export type Level = "po" | "vo" | "both" | "unknown";

export type MediaType =
  | "video"
  | "quiz"
  | "schoolplaat"
  | "tijdlijn"
  | "scrollverhaal"
  | "afspeellijst"
  | "podcast"
  | "overig";

export type TagKind =
  | "category" // schoolvak (Schooltv)
  | "sub_category" // subthema (Schooltv)
  | "program" // serie/programma (Schooltv)
  | "group" // groep/leerjaar
  | "ai_topic" // fijnmazig onderwerp (AI)
  | "ai_keyword" // trefwoord/entiteit (AI)
  | "curriculum" // leerlijn/kerndoel-hint (AI)
  | "leergebied"; // SLO-2025-leergebied, afgeleid van category/sub_category

export type TagSource = "schooltv" | "ai" | "mapping";

export type ContentSource = "schooltv" | "youtube" | "schatkamer";

export interface RawItem {
  id: string;
  url: string;
  mediaType: MediaType;
  title: string;
  description: string;
  theme?: string;
  thumbnail?: string;
  playerLoc?: string;
  npoId?: string;
  duration?: number;
  lastmod?: string;
  level: Level;
  source: "sitemap" | "search" | "item-page" | "youtube" | "schatkamer";
  contentSource?: ContentSource;
  youtubeId?: string;
  youtubeChannel?: string;
  categories?: string[];
  subCategories?: string[];
  programs?: string[];
  groups?: string[];
}

export interface Tag {
  kind: TagKind;
  value: string;
  slug: string;
  source: TagSource;
}

export interface SearchItem {
  id: string;
  url: string;
  mediaType: MediaType;
  title: string;
  description: string;
  theme: string | null;
  thumbnail: string | null;
  playerLoc: string | null;
  duration: number | null;
  level: Level;
  aiSummary: string | null;
  aiDifficulty: string | null;
  categories: string[];
  subCategories: string[];
  programs: string[];
  topics: string[];
  keywords: string[];
  curriculum: string[];
  leergebieden: string[];
  groups: string[];
  score?: number;
  ftsScore?: number;
  vecScore?: number;
  contentSource?: ContentSource;
  youtubeId?: string | null;
  youtubeChannel?: string | null;
  /** Bron van het transcript (NPO-ondertitels, YouTube-captions of Whisper). */
  transcriptSource?: "npo" | "whisper" | "youtube_caption";
  // Beste gevonden moment in de transcriptie (bij een zoekopdracht).
  moment?: { start: number; snippet: string } | null;
}

export interface FacetValue {
  value: string;
  count: number;
}

export type SearchPriority = "topic" | "balanced" | "duration";

export interface Interpreted {
  text: string;
  mediaTypes: string[];
  groups: string[];
  durationTarget?: number;
  durationMin?: number;
  durationMax?: number;
  /** Hoe de duur is geïnterpreteerd (voor UI). */
  durationMode?: "lesson-slot" | "around" | "range" | "short" | "long";
  /** Waar de ranking op let (onderwerp vs. lengte). */
  priority?: SearchPriority;
  /** Hoe de resultaten zijn gesorteerd. */
  sort?: SortMode;
}

export interface SearchResponse {
  total: number;
  items: SearchItem[];
  facets: {
    mediaType: FacetValue[];
    category: FacetValue[];
    subCategory: FacetValue[];
    program: FacetValue[];
    difficulty: FacetValue[];
    group: FacetValue[];
    contentSource: FacetValue[];
  };
  interpreted?: Interpreted;
}

export type SortMode = "relevance" | "recent";

export interface SearchParams {
  q?: string;
  level?: Level;
  mediaTypes?: string[];
  categories?: string[];
  subCategories?: string[];
  programs?: string[];
  difficulty?: string[];
  groups?: string[];
  contentSources?: string[];
  page?: number;
  pageSize?: number;
  mode?: "hybrid" | "keyword" | "semantic";
  smart?: boolean; // natuurlijke-taal interpretatie aan/uit (default aan)
  priority?: SearchPriority; // topic | balanced | duration
  sort?: SortMode; // relevance (default) of recent toegevoegd
}
