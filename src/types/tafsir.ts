export interface SurahMeta {
  surah_no: number;
  name: string;
  revelation_type: string;
  ayah_count: number;
  revelation_order?: number;
}

export interface TafsirSourceMeta {
  slug: string;
  source_id: number;
  source_class: string;
  content_type: string;
  name: string;
  name_ar: string;
  attribution: string;
  language: string;
  coverage: string;
  coverage_kind: string;
  coverage_note?: string;
  covered_ayahs?: number;
  total_ayahs?: number;
  usage_hint?: string;
  covered?: boolean;
}

export interface AyahSourcesCoverage {
  surah: number;
  ayah: number;
  total_sources: number;
  covered_count: number;
  uncovered_count: number;
  sources: TafsirSourceMeta[];
}

export interface QuranOverviewData {
  total_surahs: number;
  total_ayahs: number;
  total_words: number;
  total_unique_roots: number;
  makki_surahs: number;
  madani_surahs: number;
  mushaf_pages: number;
  ayahs_with_nuzool_info: number;
}

export interface PageFawaedData {
  page: number;
  fawaed_count: number;
  items: string[];
}

export interface SurahStatsData {
  surah_no: number;
  name: string;
  revelation_type?: string;
  revelation_order?: number;
  surah_class?: string;
  ayah_count?: number;
  unique_ayah_count?: number;
  repeated_ayahs?: string;
  word_count?: number;
  char_count?: number;
  haraka_count?: number;
  begin_type?: string;
  longest_word?: string;
  most_freq_word?: string;
  most_freq_char?: string;
  sujud?: string;
  chars_not_occurred?: string;
  chars_in_every_ayah?: string;
  names_info?: string;
}

export interface RootStatsData {
  root: string;
  found: boolean;
  occurrences?: number;
  surahs_count?: number;
  ayahs_count?: number;
  distinct_forms?: number;
}

export interface McpToolDef {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface McpResourceDef {
  uri: string;
  name?: string;
  description?: string;
  mimeType?: string;
}

export interface McpStatusResponse {
  ok: boolean;
  health?: {
    ok: boolean;
    latencyMs: number;
    details: unknown;
  };
  session?: {
    endpoint: string;
    sessionId: string | null;
    protocolVersion: string;
    serverInfo: { name: string; version: string } | null;
    instructions: string | null;
    tools: McpToolDef[];
    resources: McpResourceDef[];
    connectedAt: string | null;
  };
  error?: string;
}

export interface AyahPayload {
  surah: number;
  ayah: number;
  text: string;
  text_uthmani?: string;
  text_simple?: string;
  tajweed?: string | null;
  irab?: string | null;
  word_count?: number;
}

export interface TafsirEntry {
  source: string;
  attribution: string;
  text: string;
  part?: number;
  total_parts?: number;
  has_more?: boolean;
}

export interface NuzoolEntry {
  source?: string;
  attribution?: string;
  text?: string;
  available?: boolean;
  reason?: string;
  part?: number;
  total_parts?: number;
  has_more?: boolean;
}

export interface ToolTraceItem {
  id: string;
  name: string;
  args: Record<string, unknown>;
  durationMs: number;
  isError: boolean;
  preview: string;
  data: unknown;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  toolTrace?: ToolTraceItem[];
  model?: string;
  createdAt: string;
}

export type QuoteKind =
  | 'ayah'
  | 'tafsir'
  | 'nuzool'
  | 'qeraat'
  | 'word'
  | 'irab'
  | 'fawaed'
  | 'surah_stats'
  | 'search'
  | 'ai';

export interface SavedQuote {
  id: string;
  kind: QuoteKind;
  title: string;
  text: string;
  citation: string;
  sourceName: string;
  surah?: number;
  ayah?: number;
  page?: number;
  note: string;
  savedAt: string;
}

export interface ResearchProject {
  id: string;
  name: string;
  description: string;
  draftTitle: string;
  draftBody: string;
  quotes: SavedQuote[];
  updatedAt: string;
}

export interface PendingQuoteDraft {
  kind: QuoteKind;
  title: string;
  text: string;
  citation: string;
  sourceName: string;
  surah?: number;
  ayah?: number;
  page?: number;
}

export type WorkspaceTab =
  | 'home'
  | 'compare'
  | 'search'
  | 'tools'
  | 'researcher'
  | 'projects';
