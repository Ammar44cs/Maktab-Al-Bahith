import { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  BookMarked,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  Library,
  Loader2,
  Search,
} from 'lucide-react';
import { fetchJson } from '../lib/api';
import {
  copyTextSafely,
  formatAcademicCitation,
  formatQuotedTextWithCitation,
} from '../lib/citations';
import { cleanFawaedItem, cleanScholarlyText, toArabicDigits } from '../lib/textFormat';
import type {
  PageFawaedData,
  PendingQuoteDraft,
  SurahMeta,
  SurahStatsData,
  TafsirSourceMeta,
} from '../types/tafsir';

export type ScholarToolSubTab = 'fawaed' | 'surah' | 'sources';

interface ScholarToolsViewProps {
  surahs: SurahMeta[];
  tafsirSources: TafsirSourceMeta[];
  scienceSources: TafsirSourceMeta[];
  activeSubTab: ScholarToolSubTab;
  onChangeSubTab: (tab: ScholarToolSubTab) => void;
  onSaveQuote: (draft: PendingQuoteDraft) => void;
}

interface SurahInfoData {
  surah_no: number;
  names?: string[];
  revelation_type?: string;
  ayah_count?: number;
  revelation_order?: number;
  virtues?: string;
  objectives?: string;
  intro_ar?: string;
}

interface MushafPageMeta {
  page: number;
  juz: number | null;
  surahs: { surah_no: number; name: string; fromAyah: number; toAyah: number }[];
}

function parseVirtuesItems(raw: string): { id: number; title: string; body: string }[] {
  const cleaned = cleanScholarlyText(raw);
  // Split primarily on bracketed hadith numbers like [79], [130] while keeping headers readable
  const parts = cleaned.split(/(?=\[\d+\]\s)/u).map((p) => p.trim()).filter(Boolean);
  if (parts.length <= 1) {
    // Fallback: split by blank lines or single newlines if long
    const lines = cleaned.split(/\n{1,}/u).map((l) => l.trim()).filter(Boolean);
    return lines.map((line, i) => ({
      id: i + 1,
      title: line.slice(0, 72) + (line.length > 72 ? '...' : ''),
      body: line,
    }));
  }
  return parts.map((part, i) => {
    const firstLine = part.split('\n')[0]?.trim() ?? part;
    const shortPreview = firstLine.replace(/\[[^\]]{15,}\]/g, '').trim();
    return {
      id: i + 1,
      title: shortPreview.slice(0, 80) + (shortPreview.length > 80 ? '...' : ''),
      body: part,
    };
  });
}

function stripBracketFootnotes(text: string): string {
  return text.replace(/\s*\[[^\]]+\]/g, '').replace(/ {2,}/g, ' ').trim();
}

const LANGUAGE_LABELS: Record<string, string> = {
  all: 'جميع اللغات',
  ar: 'العربية',
  en: 'الإنجليزية',
  bn: 'البنغالية',
  ru: 'الروسية',
};

const COVERAGE_LABELS: Record<string, string> = {
  full: 'كامل القرآن',
  near_full: 'شبه كامل',
  sparse: 'انتقائي / مواضع محددة',
};

export function ScholarToolsView({
  surahs,
  tafsirSources,
  scienceSources,
  activeSubTab,
  onChangeSubTab,
  onSaveQuote,
}: ScholarToolsViewProps) {
  // Fawaed state
  const [pageNo, setPageNo] = useState(1);
  const [fawaedData, setFawaedData] = useState<PageFawaedData | null>(null);
  const [pageMeta, setPageMeta] = useState<MushafPageMeta | null>(null);
  const [loadingFawaed, setLoadingFawaed] = useState(false);

  // Surah Card state
  const [surahNo, setSurahNo] = useState(1);
  const [surahInfo, setSurahInfo] = useState<SurahInfoData | null>(null);
  const [surahStats, setSurahStats] = useState<SurahStatsData | null>(null);
  const [loadingSurah, setLoadingSurah] = useState(false);
  const [expandedVirtues, setExpandedVirtues] = useState<Record<number, boolean>>({});
  const [showAllVirtues, setShowAllVirtues] = useState(false);
  const [hideVirtueFootnotes, setHideVirtueFootnotes] = useState(true);

  // Sources library filter state
  const [sourceQuery, setSourceQuery] = useState('');
  const [sourceClassFilter, setSourceClassFilter] = useState<'all' | 'tafsir' | 'science'>('all');
  const [languageFilter, setLanguageFilter] = useState('all');

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Load Mushaf page fawaed + exact surah name(s) & ayah range
  useEffect(() => {
    if (activeSubTab !== 'fawaed') return;
    let cancelled = false;
    async function loadFawaed() {
      setLoadingFawaed(true);
      setErrorMsg(null);
      try {
        const [fawaedRes, metaRes] = await Promise.allSettled([
          fetchJson<{ result: PageFawaedData }>('/api/mcp/tool', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'get_page_fawaed', args: { page: pageNo } }),
          }),
          fetchJson<{ ok: boolean } & MushafPageMeta>(`/api/mushaf/page/${pageNo}`),
        ]);
        if (cancelled) return;
        if (fawaedRes.status === 'fulfilled') {
          setFawaedData(fawaedRes.value.result ?? null);
        } else {
          setErrorMsg('تعذر جلب فوائد الصفحة');
        }
        if (metaRes.status === 'fulfilled' && metaRes.value.ok) {
          setPageMeta(metaRes.value);
        } else {
          setPageMeta(null);
        }
      } finally {
        if (!cancelled) setLoadingFawaed(false);
      }
    }
    loadFawaed();
    return () => {
      cancelled = true;
    };
  }, [activeSubTab, pageNo]);

  // Reset virtue expansion when switching surah
  useEffect(() => {
    setExpandedVirtues({});
    setShowAllVirtues(false);
  }, [surahNo]);

  // Load Surah Info + Statistics
  useEffect(() => {
    if (activeSubTab !== 'surah') return;
    let cancelled = false;
    async function loadSurahCard() {
      setLoadingSurah(true);
      setErrorMsg(null);
      try {
        const [infoRes, statsRes] = await Promise.all([
          fetchJson<{ result: SurahInfoData }>('/api/mcp/tool', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'fetch_surah_info', args: { surah: surahNo } }),
          }),
          fetchJson<{ result: SurahStatsData }>('/api/mcp/tool', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'get_surah_statistics', args: { surah: surahNo } }),
          }),
        ]);
        if (!cancelled) {
          setSurahInfo(infoRes.result ?? null);
          setSurahStats(statsRes.result ?? null);
        }
      } catch (err) {
        if (!cancelled) setErrorMsg(err instanceof Error ? err.message : 'تعذر جلب بطاقة السورة');
      } finally {
        if (!cancelled) setLoadingSurah(false);
      }
    }
    loadSurahCard();
    return () => {
      cancelled = true;
    };
  }, [activeSubTab, surahNo]);

  const allSourcesList = useMemo(() => {
    const merged = [...tafsirSources, ...scienceSources];
    const q = sourceQuery.trim().toLowerCase();
    return merged.filter((src) => {
      if (sourceClassFilter !== 'all' && src.source_class !== sourceClassFilter) return false;
      if (languageFilter !== 'all' && src.language !== languageFilter) return false;
      if (q) {
        const hay = `${src.name_ar} ${src.name} ${src.attribution} ${src.slug}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tafsirSources, scienceSources, sourceQuery, sourceClassFilter, languageFilter]);

  const availableLanguages = useMemo(() => {
    const set = new Set<string>();
    for (const src of [...tafsirSources, ...scienceSources]) {
      if (src.language) set.add(src.language);
    }
    return ['all', ...Array.from(set)];
  }, [tafsirSources, scienceSources]);

  async function handleCopy(key: string, text: string, citation: string) {
    const ok = await copyTextSafely(formatQuotedTextWithCitation(text, citation));
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    }
  }

  const currentSurahName =
    surahs.find((s) => s.surah_no === surahNo)?.name ?? surahStats?.name ?? `سورة ${surahNo}`;

  function buildSurahCardText() {
    const lines = [
      `بطاقة سورة ${currentSurahName}`,
      surahStats?.revelation_type ? `نوع النزول: ${surahStats.revelation_type}` : '',
      surahStats?.revelation_order ? `ترتيب النزول: ${surahStats.revelation_order}` : '',
      surahStats?.ayah_count ? `عدد الآيات: ${surahStats.ayah_count}` : '',
      surahStats?.word_count ? `عدد الكلمات: ${surahStats.word_count}` : '',
      surahStats?.char_count ? `عدد الحروف: ${surahStats.char_count}` : '',
      surahStats?.longest_word ? `أطول كلمة: ${surahStats.longest_word}` : '',
      surahStats?.most_freq_word ? `أكثر كلمة تكراراً: ${surahStats.most_freq_word}` : '',
      surahInfo?.objectives ? `\nمقاصد السورة:\n${cleanScholarlyText(surahInfo.objectives)}` : '',
      surahInfo?.virtues ? `\nفضائل السورة:\n${cleanScholarlyText(surahInfo.virtues)}` : '',
      surahInfo?.intro_ar ? `\nمقدمة تعريفية:\n${cleanScholarlyText(surahInfo.intro_ar)}` : '',
    ];
    return lines.filter(Boolean).join('\n');
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-quran text-3xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
          الأدوات العلمية المساندة
        </h1>
        <p className="text-sm text-[#6F5D4C] dark:text-[#9F978A]">
          فوائد صفحات المصحف الشريف، وبطاقات السور الإحصائية والمقاصدية، ومكتبة المصادر المعتمدة
          وبيان تغطيتها.
        </p>
      </header>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#DFD5C3] pb-2 dark:border-[#3D3933]">
        {(
          [
            ['fawaed', 'فوائد صفحات المصحف', BookMarked],
            ['surah', 'بطاقة السورة والمقاصد', FileText],
            ['sources', `مكتبة المصادر (${tafsirSources.length + scienceSources.length})`, Library],
          ] as [ScholarToolSubTab, string, typeof BookMarked][]
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              onChangeSubTab(id);
              setErrorMsg(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium cursor-pointer transition-colors ${
              activeSubTab === id
                ? 'bg-[#4A3525] text-[#FBF8F2] dark:bg-[#A88F68] dark:text-[#1F1E1C]'
                : 'text-[#6F5D4C] hover:bg-[#EFE7D8] dark:text-[#9F978A] dark:hover:bg-[#3A3630]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Sub-tab 1: Mushaf Page Fawaed */}
      {activeSubTab === 'fawaed' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-5 dark:border-[#3D3933] dark:bg-[#272522]">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1">
                <h2 className="font-quran text-xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                  تصفّح فوائد صفحات المصحف (١ – ٦٠٤)
                </h2>
                <p className="text-xs leading-relaxed text-[#6F5D4C] dark:text-[#9F978A]">
                  فوائد علمية وتدبرية مركزة مرتبطة برقم صفحة المصحف المدني، مناسبة لتحضير الورد
                  اليومي أو الخواطر والمجالس القرآنية.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={pageNo <= 1}
                  onClick={() => setPageNo((p) => Math.max(1, p - 1))}
                  className="inline-flex h-10 items-center gap-1 rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-3 text-xs font-medium text-[#4A3525] hover:bg-[#EFE7D8] disabled:opacity-40 cursor-pointer dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
                >
                  <ChevronRight className="h-4 w-4" />
                  <span>السابقة</span>
                </button>
                <input
                  type="number"
                  min={1}
                  max={604}
                  value={pageNo}
                  onChange={(e) => setPageNo(Math.max(1, Math.min(604, Number(e.target.value) || 1)))}
                  aria-label="رقم صفحة المصحف"
                  className="h-10 w-20 rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-2 text-center font-mono-code text-sm text-[#2B2017] tabular-nums focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
                />
                <button
                  type="button"
                  disabled={pageNo >= 604}
                  onClick={() => setPageNo((p) => Math.min(604, p + 1))}
                  className="inline-flex h-10 items-center gap-1 rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-3 text-xs font-medium text-[#4A3525] hover:bg-[#EFE7D8] disabled:opacity-40 cursor-pointer dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
                >
                  <span>التالية</span>
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {loadingFawaed ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-[#6F5D4C] dark:text-[#9F978A]">
              <Loader2 className="h-4 w-4 animate-spin text-[#9A7638]" />
              <span>جارٍ جلب فوائد الصفحة {pageNo}...</span>
            </div>
          ) : !fawaedData || fawaedData.items.length === 0 ? (
            <div className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-8 text-center text-sm text-[#6F5D4C] dark:border-[#3D3933] dark:bg-[#272522] dark:text-[#9F978A]">
              لا توجد فوائد مسجلة لهذه الصفحة حالياً.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Clear Surah(s) & Ayah Range Banner */}
              <div className="rounded-xl border border-[#DFD5C3] bg-[#EFE7D8]/70 px-5 py-3.5 dark:border-[#3D3933] dark:bg-[#2F2C28]">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-medium text-[#2B2017] dark:text-[#DDD6C9]">
                    صفحة {toArabicDigits(fawaedData.page)} من {toArabicDigits(604)}
                    {pageMeta?.juz ? ` · الجزء ${toArabicDigits(pageMeta.juz)}` : ''}
                    {` · ${toArabicDigits(fawaedData.fawaed_count)} فائدة`}
                  </div>
                  {pageMeta?.surahs && pageMeta.surahs.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#4A3525] dark:text-[#C5AE8A]">
                      <span className="font-semibold">
                        {pageMeta.surahs.length > 1 ? 'السور في هذه الصفحة:' : 'السورة:'}
                      </span>
                      {pageMeta.surahs.map((s, sIdx) => (
                        <span key={s.surah_no}>
                          {s.name} ({toArabicDigits(s.fromAyah)}–{toArabicDigits(s.toAyah)})
                          {sIdx < pageMeta.surahs.length - 1 ? ' · ' : ''}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                {pageMeta?.surahs && pageMeta.surahs.length > 1 && (
                  <p className="mt-1.5 text-[11px] text-[#6F5D4C] dark:text-[#9F978A]">
                    ملاحظة: هذه الصفحة تجمع أكثر من سورة، لذا تشمل الفوائد أدناه آيات هذه السور مجتمعةً بترتيب المصحف.
                  </p>
                )}
              </div>

              {fawaedData.items.map((rawItem, idx) => {
                const item = cleanFawaedItem(rawItem);
                const pageSurahsLabel =
                  pageMeta?.surahs && pageMeta.surahs.length > 0
                    ? pageMeta.surahs.map((s) => s.name).join('، ')
                    : undefined;
                const citation = formatAcademicCitation({
                  sourceName: 'فوائد صفحات المصحف الشريف',
                  surahName: pageSurahsLabel,
                  page: fawaedData.page,
                });
                const key = `fawaed-${fawaedData.page}-${idx}`;
                return (
                  <article
                    key={key}
                    className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-5 dark:border-[#3D3933] dark:bg-[#272522]"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <span className="text-xs font-semibold text-[#9A7638] dark:text-[#C5AE8A]">
                        فائدة {toArabicDigits(idx + 1)}
                        {pageSurahsLabel ? ` · ${pageSurahsLabel}` : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopy(key, item, citation)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] px-2.5 py-1 text-[11px] text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A]"
                        >
                          {copiedKey === key ? <Check className="h-3 w-3 text-[#9A7638]" /> : <Copy className="h-3 w-3" />}
                          <span>نسخ بالحاشية</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSaveQuote({
                              kind: 'fawaed',
                              title: `فائدة ${toArabicDigits(idx + 1)} · ص ${toArabicDigits(fawaedData.page)}${pageSurahsLabel ? ` (${pageSurahsLabel})` : ''}`,
                              text: item,
                              citation,
                              sourceName: 'فوائد صفحات المصحف الشريف',
                              page: fawaedData.page,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] px-2.5 py-1 text-[11px] text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A]"
                        >
                          <BookmarkPlus className="h-3 w-3" />
                          <span>حفظ</span>
                        </button>
                      </div>
                    </div>
                    <p className="mt-3 whitespace-pre-line text-[15px] leading-[1.95] text-[#2B2017] dark:text-[#DDD6C9]">
                      {item}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 2: Surah Card (Info + Stats) */}
      {activeSubTab === 'surah' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-4 rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-5 sm:flex-row sm:items-end sm:justify-between dark:border-[#3D3933] dark:bg-[#272522]">
            <div className="space-y-1.5 min-w-[240px]">
              <label
                htmlFor="surah-card-select"
                className="text-xs font-medium text-[#6F5D4C] dark:text-[#9F978A]"
              >
                اختر السورة لعرض بطاقتها التعريفية والإحصائية
              </label>
              <select
                id="surah-card-select"
                value={surahNo}
                onChange={(e) => setSurahNo(Number(e.target.value))}
                className="w-full rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-3.5 py-2.5 text-sm text-[#2B2017] focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
              >
                {surahs.map((s) => (
                  <option key={s.surah_no} value={s.surah_no}>
                    {s.surah_no}. {s.name} ({s.ayah_count} آية)
                  </option>
                ))}
              </select>
            </div>
            {(surahInfo || surahStats) && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      `surah-${surahNo}`,
                      buildSurahCardText(),
                      formatAcademicCitation({
                        sourceName: 'بطاقات وإحصاءات السور القرآنية',
                        surahName: currentSurahName,
                      }),
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFD5C3] px-3.5 py-2 text-xs font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A]"
                >
                  {copiedKey === `surah-${surahNo}` ? (
                    <Check className="h-3.5 w-3.5 text-[#9A7638]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>نسخ البطاقة كاملة</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSaveQuote({
                      kind: 'surah_stats',
                      title: `بطاقة سورة ${currentSurahName}`,
                      text: buildSurahCardText(),
                      citation: formatAcademicCitation({
                        sourceName: 'بطاقات وإحصاءات السور القرآنية',
                        surahName: currentSurahName,
                      }),
                      sourceName: 'بطاقات وإحصاءات السور القرآنية',
                      surah: surahNo,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#4A3525] px-3.5 py-2 text-xs font-medium text-[#FBF8F2] hover:opacity-90 cursor-pointer dark:bg-[#A88F68] dark:text-[#1F1E1C]"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  <span>حفظ في مشروع</span>
                </button>
              </div>
            )}
          </div>

          {loadingSurah ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-[#6F5D4C] dark:text-[#9F978A]">
              <Loader2 className="h-4 w-4 animate-spin text-[#9A7638]" />
              <span>جارٍ تحميل بطاقة سورة {currentSurahName}...</span>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Stats grid */}
              {surahStats && (
                <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                  {[
                    { label: 'نوع النزول', value: surahStats.revelation_type ?? '—' },
                    { label: 'ترتيب النزول', value: surahStats.revelation_order ?? '—' },
                    { label: 'عدد الآيات', value: surahStats.ayah_count ?? '—' },
                    { label: 'عدد الكلمات', value: surahStats.word_count ?? '—' },
                    { label: 'عدد الحروف', value: surahStats.char_count ?? '—' },
                    { label: 'عدد الحركات', value: surahStats.haraka_count ?? '—' },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-4 dark:border-[#3D3933] dark:bg-[#272522]"
                    >
                      <div className="font-mono-code text-xl font-semibold text-[#4A3525] tabular-nums dark:text-[#C5AE8A]">
                        {typeof item.value === 'number'
                          ? item.value.toLocaleString('en-US')
                          : item.value}
                      </div>
                      <div className="mt-1 text-xs text-[#6F5D4C] dark:text-[#9F978A]">
                        {item.label}
                      </div>
                    </div>
                  ))}
                </section>
              )}

              {/* Extra lexical facts */}
              {surahStats && (
                <section className="grid gap-4 rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-5 text-sm sm:grid-cols-2 lg:grid-cols-4 dark:border-[#3D3933] dark:bg-[#272522]">
                  <div>
                    <div className="text-xs text-[#9A7638] dark:text-[#C5AE8A]">أطول كلمة</div>
                    <div className="mt-1 font-quran text-xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                      {surahStats.longest_word || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#9A7638] dark:text-[#C5AE8A]">أكثر كلمة تكراراً</div>
                    <div className="mt-1 font-medium text-[#2B2017] dark:text-[#DDD6C9]">
                      {surahStats.most_freq_word || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#9A7638] dark:text-[#C5AE8A]">أكثر حرف تكراراً</div>
                    <div className="mt-1 font-medium text-[#2B2017] dark:text-[#DDD6C9]">
                      {surahStats.most_freq_char || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#9A7638] dark:text-[#C5AE8A]">مطلع السورة</div>
                    <div className="mt-1 font-medium text-[#2B2017] dark:text-[#DDD6C9]">
                      {surahStats.begin_type || '—'}
                    </div>
                  </div>
                </section>
              )}

              {/* Objectives, Virtues, Intro */}
              <div className="grid gap-5 lg:grid-cols-2">
                {surahInfo?.objectives && (
                  <article className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-6 dark:border-[#3D3933] dark:bg-[#272522]">
                    <h3 className="font-quran text-xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                      مقاصد السورة
                    </h3>
                    <p className="mt-3 whitespace-pre-line text-sm leading-[1.95] text-[#2B2017] dark:text-[#DDD6C9]">
                      {cleanScholarlyText(surahInfo.objectives)}
                    </p>
                  </article>
                )}
                {surahInfo?.virtues && (() => {
                  const virtueItems = parseVirtuesItems(surahInfo.virtues);
                  const visibleItems = showAllVirtues ? virtueItems : virtueItems.slice(0, 3);
                  return (
                    <article className="space-y-3 rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-6 dark:border-[#3D3933] dark:bg-[#272522]">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFD5C3] pb-3 dark:border-[#3D3933]">
                        <div>
                          <h3 className="font-quran text-xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                            فضائل السورة ({toArabicDigits(virtueItems.length)})
                          </h3>
                          <p className="text-[11px] text-[#6F5D4C] dark:text-[#9F978A]">
                            مقسمة لقراءة مريحة — اضغط على أي أثر لعرضه كاملاً أو حفظه
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setHideVirtueFootnotes((v) => !v)}
                          className="rounded-md border border-[#DFD5C3] bg-[#F6F1E7] px-2.5 py-1 text-[11px] text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:bg-[#2F2C28] dark:text-[#C5AE8A]"
                        >
                          {hideVirtueFootnotes ? 'إظهار التخريجات' : 'إخفاء التخريجات'}
                        </button>
                      </div>

                      <div className="space-y-2">
                        {visibleItems.map((item) => {
                          const isOpen = Boolean(expandedVirtues[item.id]);
                          const displayBody = hideVirtueFootnotes
                            ? stripBracketFootnotes(item.body)
                            : item.body;
                          return (
                            <div
                              key={item.id}
                              className="rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] dark:border-[#3D3933] dark:bg-[#1F1E1C]"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedVirtues((prev) => ({
                                    ...prev,
                                    [item.id]: !prev[item.id],
                                  }))
                                }
                                className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-right text-xs font-medium text-[#2B2017] cursor-pointer dark:text-[#DDD6C9]"
                              >
                                <span className="truncate">
                                  {toArabicDigits(item.id)}. {item.title}
                                </span>
                                <span className="shrink-0 text-[11px] text-[#9A7638] dark:text-[#C5AE8A]">
                                  {isOpen ? 'طي' : 'عرض'}
                                </span>
                              </button>
                              {isOpen && (
                                <div className="space-y-2 border-t border-[#DFD5C3] px-3.5 py-3 text-sm leading-[1.95] text-[#2B2017] dark:border-[#3D3933] dark:text-[#DDD6C9]">
                                  <p className="whitespace-pre-line">{displayBody}</p>
                                  <div className="flex justify-end gap-2 pt-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onSaveQuote({
                                          kind: 'surah_stats',
                                          title: `من فضائل سورة ${currentSurahName} (${toArabicDigits(item.id)})`,
                                          text: item.body,
                                          citation: formatAcademicCitation({
                                            sourceName: 'فضائل السور القرآنية',
                                            surahName: currentSurahName,
                                          }),
                                          sourceName: 'فضائل السور القرآنية',
                                          surah: surahNo,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 rounded border border-[#DFD5C3] px-2 py-0.5 text-[11px] text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A]"
                                    >
                                      <BookmarkPlus className="h-3 w-3" />
                                      <span>حفظ</span>
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {virtueItems.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setShowAllVirtues((v) => !v)}
                          className="w-full rounded-lg border border-[#DFD5C3] py-2 text-xs font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A] dark:hover:bg-[#3A3630]"
                        >
                          {showAllVirtues
                            ? 'عرض أول ٣ فضائل فقط'
                            : `عرض باقي الفضائل (${toArabicDigits(virtueItems.length - 3)} أخرى)`}
                        </button>
                      )}
                    </article>
                  );
                })()}
              </div>

              {surahInfo?.intro_ar && (
                <article className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-6 dark:border-[#3D3933] dark:bg-[#272522]">
                  <h3 className="font-quran text-xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                    التعريف بالسورة
                  </h3>
                  <p className="mt-3 whitespace-pre-line text-sm leading-[1.95] text-[#2B2017] dark:text-[#DDD6C9]">
                    {cleanScholarlyText(surahInfo.intro_ar)}
                  </p>
                </article>
              )}
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 3: Sources Library */}
      {activeSubTab === 'sources' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-5 md:flex-row md:items-center dark:border-[#3D3933] dark:bg-[#272522]">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6F5D4C]" />
              <input
                type="text"
                value={sourceQuery}
                onChange={(e) => setSourceQuery(e.target.value)}
                placeholder="ابحث باسم الكتاب أو المؤلف..."
                className="w-full rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] py-2.5 pl-4 pr-10 text-sm text-[#2B2017] placeholder:text-[#6F5D4C]/60 focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={sourceClassFilter}
                onChange={(e) => setSourceClassFilter(e.target.value as 'all' | 'tafsir' | 'science')}
                aria-label="تصفية حسب التصنيف"
                className="rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-3 py-2.5 text-xs text-[#2B2017] focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
              >
                <option value="all">الكل ({tafsirSources.length + scienceSources.length})</option>
                <option value="tafsir">التفاسير ({tafsirSources.length})</option>
                <option value="science">علوم القرآن ({scienceSources.length})</option>
              </select>

              <select
                value={languageFilter}
                onChange={(e) => setLanguageFilter(e.target.value)}
                aria-label="تصفية حسب اللغة"
                className="rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-3 py-2.5 text-xs text-[#2B2017] focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
              >
                {availableLanguages.map((lang) => (
                  <option key={lang} value={lang}>
                    {LANGUAGE_LABELS[lang] ?? lang}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="text-xs text-[#6F5D4C] tabular-nums dark:text-[#9F978A]">
            عرض {allSourcesList.length} مصدراً من أصل {tafsirSources.length + scienceSources.length}
          </p>

          {allSourcesList.length === 0 ? (
            <div className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-8 text-center text-sm text-[#6F5D4C] dark:border-[#3D3933] dark:bg-[#272522] dark:text-[#9F978A]">
              {tafsirSources.length + scienceSources.length === 0
                ? 'جارٍ تحميل قائمة المصادر من خادم مركز تفسير...'
                : 'لا توجد مصادر مطابقة للبحث أو التصفية الحالية.'}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
            {allSourcesList.map((src) => (
              <article
                key={`${src.source_class}-${src.slug}`}
                className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-5 dark:border-[#3D3933] dark:bg-[#272522]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-quran text-lg font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                      {src.name_ar || src.name}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#6F5D4C] dark:text-[#9F978A]">
                      {src.attribution}
                    </p>
                  </div>
                </div>
                <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#DFD5C3] pt-3 text-[11px] text-[#6F5D4C] dark:border-[#3D3933] dark:text-[#9F978A]">
                  <span className="font-medium text-[#4A3525] dark:text-[#C5AE8A]">
                    {src.source_class === 'science' ? 'علوم القرآن' : 'تفسير'}
                  </span>
                  <span>·</span>
                  <span>{LANGUAGE_LABELS[src.language] ?? src.language}</span>
                  <span>·</span>
                  <span>{COVERAGE_LABELS[src.coverage_kind] ?? src.coverage_note ?? src.coverage}</span>
                  {src.covered_ayahs !== undefined && (
                    <>
                      <span>·</span>
                      <span className="font-mono-code tabular-nums">
                        {src.covered_ayahs.toLocaleString('en-US')} آية
                      </span>
                    </>
                  )}
                </div>
              </article>
            ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
