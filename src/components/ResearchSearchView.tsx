import { useMemo, useState } from 'react';
import { ArrowLeft, BookmarkPlus, Check, Copy, Loader2, Search } from 'lucide-react';
import { fetchJson } from '../lib/api';
import {
  copyTextSafely,
  formatAcademicCitation,
  formatQuotedTextWithCitation,
} from '../lib/citations';
import { cleanScholarlyText } from '../lib/textFormat';
import type {
  PendingQuoteDraft,
  RootStatsData,
  SurahMeta,
  TafsirSourceMeta,
} from '../types/tafsir';

interface ResearchSearchViewProps {
  surahs: SurahMeta[];
  tafsirSources: TafsirSourceMeta[];
  onJumpToAyah: (surah: number, ayah: number) => void;
  onSaveQuote: (draft: PendingQuoteDraft) => void;
}

interface QuranSearchHit {
  surah: number;
  ayah: number;
  text: string;
  snippet?: string;
}

interface TafsirSearchHit {
  surah: number;
  ayah: number;
  tafsir_excerpt?: string;
  tafsir_excerpt_raw?: string;
}

interface RootOccurrence {
  surah: number;
  ayah: number;
  word_no: number;
  word: string;
  total_occurrences_in_quran?: number;
}

type SearchMode = 'quran' | 'tafsir' | 'roots';

function renderHighlightedSnippet(text: string) {
  const parts = text.split(/(<m>.*?<\/m>)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('<m>') && part.endsWith('</m>')) {
      return (
        <mark
          key={idx}
          className="rounded bg-[#9A7638]/20 px-1 text-[#2B2017] dark:bg-[#A88F68]/25 dark:text-[#DDD6C9]"
        >
          {part.slice(3, -4)}
        </mark>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function ResearchSearchView({
  surahs,
  tafsirSources,
  onJumpToAyah,
  onSaveQuote,
}: ResearchSearchViewProps) {
  const [mode, setMode] = useState<SearchMode>('quran');

  // Quran FTS5 state
  const [quranQuery, setQuranQuery] = useState('');
  const [quranHits, setQuranHits] = useState<QuranSearchHit[]>([]);
  const [loadingQuran, setLoadingQuran] = useState(false);

  // Parallel Tafsir search state
  const [tafsirQuery, setTafsirQuery] = useState('');
  const [searchSources, setSearchSources] = useState<string[]>(['katheer', 'saadi']);
  const [tafsirResults, setTafsirResults] = useState<Record<string, TafsirSearchHit[]>>({});
  const [loadingTafsir, setLoadingTafsir] = useState(false);

  // Root map state
  const [rootInput, setRootInput] = useState('');
  const [rootStats, setRootStats] = useState<RootStatsData | null>(null);
  const [rootHits, setRootHits] = useState<RootOccurrence[]>([]);
  const [loadingRoot, setLoadingRoot] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const surahMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const s of surahs) map.set(s.surah_no, s.name);
    return map;
  }, [surahs]);

  function getSurahLabel(surahNo: number): string {
    const name = surahMap.get(surahNo);
    return name ? `سورة ${name}` : `سورة رقم ${surahNo}`;
  }

  function getTafsirArabicName(slug: string): string {
    const meta = tafsirSources.find((s) => s.slug === slug);
    if (meta?.name_ar) return meta.name_ar;
    const fallbacks: Record<string, string> = {
      tabary: 'تفسير الطبري',
      katheer: 'تفسير ابن كثير',
      baghawy: 'تفسير البغوي',
      saadi: 'تفسير السعدي',
      moyassar: 'التفسير الميسر',
      qurtubi: 'تفسير القرطبي',
      ibn_ashur: 'التحرير والتنوير (ابن عاشور)',
      wasit: 'التفسير الوسيط',
      jalalayn: 'تفسير الجلالين',
      mukhtasar_ar: 'المختصر في التفسير',
      mathur: 'التفسير المأثور',
      ibn_atiyyah: 'تفسير ابن عطية',
      ibn_juzay: 'تفسير ابن جزي',
      nasafi: 'تفسير النسفي',
      razi: 'مفاتيح الغيب (الرازي)',
      alusi: 'روح المعاني (الآلوسي)',
    };
    return fallbacks[slug] ?? meta?.name ?? slug;
  }

  const arabicTafsirs = useMemo(
    () => tafsirSources.filter((s) => s.language === 'ar'),
    [tafsirSources],
  );

  const rootDistributionBySurah = useMemo(() => {
    const counts = new Map<number, number>();
    for (const hit of rootHits) {
      counts.set(hit.surah, (counts.get(hit.surah) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([surah, count]) => ({
        surah,
        name: surahMap.get(surah) ?? `سورة ${surah}`,
        count,
      }))
      .sort((a, b) => b.count - a.count);
  }, [rootHits, surahMap]);

  const maxSurahCount = rootDistributionBySurah[0]?.count ?? 1;

  async function handleSearchQuran(e: React.FormEvent) {
    e.preventDefault();
    const q = quranQuery.trim();
    if (!q) return;
    setLoadingQuran(true);
    setErrorMsg(null);
    try {
      const res = await fetchJson<{ result: { result?: QuranSearchHit[] } }>('/api/mcp/tool', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'search_quran_text',
          args: { query: q, limit: 25 },
        }),
      });
      setQuranHits(res.result?.result ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر البحث في القرآن');
    } finally {
      setLoadingQuran(false);
    }
  }

  function toggleSearchSource(slug: string) {
    setSearchSources((prev) => {
      if (prev.includes(slug)) {
        if (prev.length === 1) return prev;
        return prev.filter((s) => s !== slug);
      }
      if (prev.length >= 3) return [...prev.slice(1), slug];
      return [...prev, slug];
    });
  }

  async function handleSearchTafsirs(e: React.FormEvent) {
    e.preventDefault();
    const q = tafsirQuery.trim();
    if (!q || searchSources.length === 0) return;
    setLoadingTafsir(true);
    setErrorMsg(null);
    try {
      const entries = await Promise.all(
        searchSources.map(async (slug) => {
          const res = await fetchJson<{ result: { result?: TafsirSearchHit[] } }>('/api/mcp/tool', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: 'search_in_tafsir',
              args: { source: slug, query: q, limit: 10 },
            }),
          });
          return [slug, res.result?.result ?? []] as const;
        }),
      );
      setTafsirResults(Object.fromEntries(entries));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر البحث في التفاسير');
    } finally {
      setLoadingTafsir(false);
    }
  }

  async function handleSearchRoot(e: React.FormEvent, overrideRoot?: string) {
    e.preventDefault();
    const r = (overrideRoot ?? rootInput).trim();
    if (!r) return;
    if (overrideRoot) setRootInput(overrideRoot);
    setLoadingRoot(true);
    setErrorMsg(null);
    try {
      const [statsRes, occRes] = await Promise.all([
        fetchJson<{ result: RootStatsData }>('/api/mcp/tool', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'get_root_stats', args: { root: r } }),
        }),
        fetchJson<{ result: { result?: RootOccurrence[] } }>('/api/mcp/tool', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'find_root_occurrences', args: { root: r, limit: 100 } }),
        }),
      ]);
      setRootStats(statsRes.result ?? null);
      setRootHits(occRes.result?.result ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر جلب إحصاءات الجذر');
    } finally {
      setLoadingRoot(false);
    }
  }

  async function handleCopy(key: string, text: string, citation: string) {
    const ok = await copyTextSafely(formatQuotedTextWithCitation(text, citation));
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    }
  }

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-quran text-3xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
          الاستقراء البحثي وخريطة الجذور
        </h1>
        <p className="text-sm text-[#6F5D4C] dark:text-[#9F978A]">
          ابحث في ألفاظ القرآن الكريم، أو استقرئ مسألةً في ٣ تفاسير في آن واحد، أو ارسم خريطة
          توزيع جذر لغوي عبر السور.
        </p>
      </header>

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-1.5 border-b border-[#DFD5C3] pb-2 dark:border-[#3D3933]">
        {(
          [
            ['quran', 'بحث في نصوص القرآن'],
            ['tafsir', 'بحث متوازٍ في التفاسير'],
            ['roots', 'خريطة الجذور وإحصاءاتها'],
          ] as [SearchMode, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setMode(id);
              setErrorMsg(null);
            }}
            className={`rounded-lg px-4 py-2 text-xs font-medium cursor-pointer transition-colors ${
              mode === id
                ? 'bg-[#4A3525] text-[#FBF8F2] dark:bg-[#A88F68] dark:text-[#1F1E1C]'
                : 'text-[#6F5D4C] hover:bg-[#EFE7D8] dark:text-[#9F978A] dark:hover:bg-[#3A3630]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Mode 1: Quran Search */}
      {mode === 'quran' && (
        <div className="space-y-5">
          <form
            onSubmit={handleSearchQuran}
            className="flex flex-col gap-3 rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-5 sm:flex-row dark:border-[#3D3933] dark:bg-[#272522]"
          >
            <input
              type="text"
              value={quranQuery}
              onChange={(e) => setQuranQuery(e.target.value)}
              placeholder="اكتب لفظاً أو عبارة قرآنية... مثل: الرحمن، الصبر، أولي الألباب"
              className="flex-1 rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-4 py-2.5 text-sm text-[#2B2017] placeholder:text-[#6F5D4C]/60 focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
            />
            <button
              type="submit"
              disabled={loadingQuran || !quranQuery.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#4A3525] px-5 py-2.5 text-sm font-medium text-[#FBF8F2] hover:opacity-90 disabled:opacity-50 cursor-pointer dark:bg-[#A88F68] dark:text-[#1F1E1C]"
            >
              {loadingQuran ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              <span>بحث</span>
            </button>
          </form>

          {quranHits.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs text-[#6F5D4C] tabular-nums dark:text-[#9F978A]">
                تم العثور على {quranHits.length} آية مطابقة
              </p>
              {quranHits.map((hit, idx) => {
                const sName = surahMap.get(hit.surah);
                const sLabel = getSurahLabel(hit.surah);
                const citation = formatAcademicCitation({
                  sourceName: 'القرآن الكريم',
                  surahName: sName,
                  surah: hit.surah,
                  ayah: hit.ayah,
                });
                const key = `q-${idx}`;
                return (
                  <article
                    key={key}
                    className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-5 dark:border-[#3D3933] dark:bg-[#272522]"
                  >
                    <p className="font-quran text-2xl leading-[1.9] text-[#2B2017] dark:text-[#DDD6C9]">
                      {hit.snippet ? renderHighlightedSnippet(hit.snippet) : hit.text}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#DFD5C3] pt-3 text-xs dark:border-[#3D3933]">
                      <span className="text-[#9A7638] dark:text-[#C5AE8A]">
                        {sLabel} · الآية {hit.ayah}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopy(key, hit.text, citation)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] px-2.5 py-1 text-[11px] text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A]"
                        >
                          {copiedKey === key ? <Check className="h-3 w-3 text-[#9A7638]" /> : <Copy className="h-3 w-3" />}
                          <span>نسخ بالحاشية</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSaveQuote({
                              kind: 'ayah',
                              title: `${sLabel}: ${hit.ayah}`,
                              text: hit.text,
                              citation,
                              sourceName: 'القرآن الكريم',
                              surah: hit.surah,
                              ayah: hit.ayah,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] px-2.5 py-1 text-[11px] text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A]"
                        >
                          <BookmarkPlus className="h-3 w-3" />
                          <span>حفظ</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onJumpToAyah(hit.surah, hit.ayah)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#EFE7D8] px-2.5 py-1 text-[11px] font-medium text-[#4A3525] hover:bg-[#DFD5C3] cursor-pointer dark:bg-[#2F2C28] dark:text-[#C5AE8A]"
                        >
                          <span>فتح في المقارنة</span>
                          <ArrowLeft className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Mode 2: Parallel Multi-Tafsir Search */}
      {mode === 'tafsir' && (
        <div className="space-y-5">
          <form
            onSubmit={handleSearchTafsirs}
            className="space-y-4 rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-5 dark:border-[#3D3933] dark:bg-[#272522]"
          >
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={tafsirQuery}
                onChange={(e) => setTafsirQuery(e.target.value)}
                placeholder="مثال: العدل، التوكل، سبب النزول، النسخ..."
                className="flex-1 rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-4 py-2.5 text-sm text-[#2B2017] placeholder:text-[#6F5D4C]/60 focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
              />
              <button
                type="submit"
                disabled={loadingTafsir || !tafsirQuery.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#4A3525] px-5 py-2.5 text-sm font-medium text-[#FBF8F2] hover:opacity-90 disabled:opacity-50 cursor-pointer dark:bg-[#A88F68] dark:text-[#1F1E1C]"
              >
                {loadingTafsir ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                <span>بحث متوازٍ ({searchSources.length})</span>
              </button>
            </div>
            <div className="space-y-2">
              <p className="text-xs text-[#6F5D4C] dark:text-[#9F978A]">
                اختر من ١ إلى ٣ تفاسير للبحث المتوازي ({searchSources.length}/3 محدد)
              </p>
              <div className="flex flex-wrap gap-2">
                {(arabicTafsirs.length > 0
                  ? arabicTafsirs
                  : [
                      { slug: 'tabary', name_ar: 'تفسير الطبري' },
                      { slug: 'katheer', name_ar: 'تفسير ابن كثير' },
                      { slug: 'saadi', name_ar: 'تفسير السعدي' },
                      { slug: 'moyassar', name_ar: 'التفسير الميسر' },
                    ]
                ).map((src) => {
                  const selected = searchSources.includes(src.slug);
                  return (
                    <button
                      key={src.slug}
                      type="button"
                      onClick={() => toggleSearchSource(src.slug)}
                      className={`rounded-lg border px-3 py-1.5 text-xs cursor-pointer transition-colors ${
                        selected
                          ? 'border-[#4A3525] bg-[#4A3525] text-[#FBF8F2] font-medium dark:border-[#A88F68] dark:bg-[#A88F68] dark:text-[#1F1E1C]'
                          : 'border-[#DFD5C3] bg-[#F6F1E7] text-[#2B2017] hover:bg-[#EFE7D8] dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]'
                      }`}
                    >
                      {src.name_ar}
                    </button>
                  );
                })}
              </div>
            </div>
          </form>

          {Object.keys(tafsirResults).length > 0 && (
            <div
              className={`grid gap-5 ${
                searchSources.length === 1
                  ? 'grid-cols-1'
                  : searchSources.length === 2
                    ? 'grid-cols-1 lg:grid-cols-2'
                    : 'grid-cols-1 lg:grid-cols-3'
              }`}
            >
              {searchSources.map((slug) => {
                const srcMeta = tafsirSources.find((s) => s.slug === slug);
                const arabicName = getTafsirArabicName(slug);
                const hits = tafsirResults[slug] ?? [];
                return (
                  <section
                    key={slug}
                    className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-4 dark:border-[#3D3933] dark:bg-[#272522]"
                  >
                    <header className="mb-3 flex items-center justify-between border-b border-[#DFD5C3] pb-2.5 dark:border-[#3D3933]">
                      <h3 className="font-quran text-lg font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                        {arabicName}
                      </h3>
                      <span className="font-mono-code text-xs text-[#6F5D4C] tabular-nums dark:text-[#9F978A]">
                        {hits.length} نتيجة
                      </span>
                    </header>
                    {hits.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[#6F5D4C] dark:text-[#9F978A]">
                        لا توجد نتائج مطابقة في هذا المصدر.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {hits.map((hit, idx) => {
                          const sName = surahMap.get(hit.surah);
                          const sLabel = getSurahLabel(hit.surah);
                          const excerpt = cleanScholarlyText(
                            hit.tafsir_excerpt_raw ?? hit.tafsir_excerpt ?? '',
                          );
                          const citation = formatAcademicCitation({
                            attribution: srcMeta?.attribution,
                            sourceName: arabicName,
                            surahName: sName,
                            surah: hit.surah,
                            ayah: hit.ayah,
                          });
                          return (
                            <div
                              key={`${slug}-${idx}`}
                              className="rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] p-3.5 text-xs leading-[1.9] dark:border-[#3D3933] dark:bg-[#1F1E1C]"
                            >
                              <p className="text-[#2B2017] dark:text-[#DDD6C9]">{excerpt}</p>
                              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#DFD5C3] pt-2 dark:border-[#3D3933]">
                                <span className="text-[#9A7638] dark:text-[#C5AE8A]">
                                  {sLabel}: {hit.ayah}
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCopy(`${slug}-${idx}`, excerpt, citation)
                                    }
                                    className="text-[#4A3525] hover:underline cursor-pointer dark:text-[#C5AE8A]"
                                  >
                                    {copiedKey === `${slug}-${idx}` ? 'نُسخ' : 'نسخ بالحاشية'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onSaveQuote({
                                        kind: 'search',
                                        title: `${arabicName} · ${sLabel}: ${hit.ayah}`,
                                        text: excerpt,
                                        citation,
                                        sourceName: srcMeta?.attribution ?? arabicName,
                                        surah: hit.surah,
                                        ayah: hit.ayah,
                                      })
                                    }
                                    className="text-[#4A3525] hover:underline cursor-pointer dark:text-[#C5AE8A]"
                                  >
                                    حفظ
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onJumpToAyah(hit.surah, hit.ayah)}
                                    className="text-[#9A7638] hover:underline cursor-pointer dark:text-[#C5AE8A]"
                                  >
                                    فتح الآية
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Mode 3: Root Distribution Map & Stats */}
      {mode === 'roots' && (
        <div className="space-y-5">
          <form
            onSubmit={handleSearchRoot}
            className="space-y-3 rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-5 dark:border-[#3D3933] dark:bg-[#272522]"
          >
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={rootInput}
                onChange={(e) => setRootInput(e.target.value)}
                placeholder="أدخل الجذر اللغوي الثلاثي أو الرباعي... مثل: رحم، علم، صبر، هدي"
                className="flex-1 rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-4 py-2.5 text-sm text-[#2B2017] placeholder:text-[#6F5D4C]/60 focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
              />
              <button
                type="submit"
                disabled={loadingRoot || !rootInput.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#4A3525] px-5 py-2.5 text-sm font-medium text-[#FBF8F2] hover:opacity-90 disabled:opacity-50 cursor-pointer dark:bg-[#A88F68] dark:text-[#1F1E1C]"
              >
                {loadingRoot ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                <span>تحليل الجذر</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6F5D4C] dark:text-[#9F978A]">
              <span>جذور مقترحة:</span>
              {['رحم', 'علم', 'صبر', 'هدي', 'تقو', 'قلب'].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={(e) => handleSearchRoot(e, r)}
                  className="rounded-md border border-[#DFD5C3] bg-[#F6F1E7] px-2.5 py-1 text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#C5AE8A]"
                >
                  {r}
                </button>
              ))}
            </div>
          </form>

          {rootStats && (
            <div className="space-y-5">
              {!rootStats.found ? (
                <div className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-6 text-center text-sm text-[#6F5D4C] dark:border-[#3D3933] dark:bg-[#272522] dark:text-[#9F978A]">
                  لم يُعثر على الجذر «{rootStats.root}» في معجم جذور القرآن. تأكد من إدخال الحروف الأصلية مجردة.
                </div>
              ) : (
                <>
                  {/* Root summary metrics */}
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                    {[
                      { label: 'إجمالي الورود', val: rootStats.occurrences ?? 0 },
                      { label: 'عدد السور', val: rootStats.surahs_count ?? 0 },
                      { label: 'عدد الآيات', val: rootStats.ayahs_count ?? 0 },
                      { label: 'الصيغ المشتقة', val: rootStats.distinct_forms ?? 0 },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-4 dark:border-[#3D3933] dark:bg-[#272522]"
                      >
                        <div className="font-mono-code text-2xl font-semibold text-[#4A3525] tabular-nums dark:text-[#C5AE8A]">
                          {item.val.toLocaleString('en-US')}
                        </div>
                        <div className="mt-1 text-xs text-[#6F5D4C] dark:text-[#9F978A]">
                          {item.label}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Surah distribution chart */}
                  {rootDistributionBySurah.length > 0 && (
                    <section className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-6 dark:border-[#3D3933] dark:bg-[#272522]">
                      <h3 className="font-quran text-xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                        خريطة توزيع الجذر «{rootStats.root}» على السور
                      </h3>
                      <p className="mt-1 text-xs text-[#6F5D4C] dark:text-[#9F978A]">
                        مرتبة تنازلياً حسب عدد الشواهد ضمن أول {rootHits.length} موضع مسترجع
                      </p>
                      <div className="mt-5 space-y-2.5">
                        {rootDistributionBySurah.slice(0, 14).map((item) => (
                          <div key={item.surah} className="flex items-center gap-3 text-xs">
                            <span className="w-28 shrink-0 font-medium text-[#2B2017] dark:text-[#DDD6C9]">
                              {item.name}
                            </span>
                            <div className="flex-1 h-2.5 overflow-hidden rounded-full bg-[#EFE7D8] dark:bg-[#2F2C28]">
                              <div
                                className="h-full rounded-full bg-[#9A7638] dark:bg-[#A88F68]"
                                style={{ width: `${Math.max(4, (item.count / maxSurahCount) * 100)}%` }}
                              />
                            </div>
                            <span className="w-10 shrink-0 text-left font-mono-code tabular-nums text-[#6F5D4C] dark:text-[#9F978A]">
                              {item.count}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Occurrences list */}
                  <section className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-6 dark:border-[#3D3933] dark:bg-[#272522]">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-quran text-xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                        شواهد الجذر ({rootHits.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          const summary = `الجذر: ${rootStats.root}\nإجمالي الورود: ${rootStats.occurrences}\nعدد السور: ${rootStats.surahs_count}\nعدد الآيات: ${rootStats.ayahs_count}\nالصيغ المختلفة: ${rootStats.distinct_forms}`;
                          onSaveQuote({
                            kind: 'search',
                            title: `إحصاء جذر (${rootStats.root})`,
                            text: summary,
                            citation: `(معجم جذور القرآن الكريم، جذر: ${rootStats.root})`,
                            sourceName: 'معجم جذور القرآن الكريم',
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] px-2.5 py-1 text-[11px] font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A]"
                      >
                        <BookmarkPlus className="h-3 w-3" />
                        <span>حفظ الإحصاء</span>
                      </button>
                    </div>
                    <div className="divide-y divide-[#DFD5C3] dark:divide-[#3D3933]">
                      {rootHits.slice(0, 40).map((hit, idx) => {
                        const sName = surahMap.get(hit.surah) ?? `سورة ${hit.surah}`;
                        return (
                          <div
                            key={`${hit.surah}-${hit.ayah}-${hit.word_no}-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                          >
                            <div className="flex items-center gap-3">
                              <span className="font-quran text-lg font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                                {hit.word}
                              </span>
                              <span className="text-xs text-[#6F5D4C] dark:text-[#9F978A]">
                                {sName}: {hit.ayah} (كلمة {hit.word_no})
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onJumpToAyah(hit.surah, hit.ayah)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#9A7638] hover:underline cursor-pointer dark:text-[#C5AE8A]"
                            >
                              <span>فتح الآية</span>
                              <ArrowLeft className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
