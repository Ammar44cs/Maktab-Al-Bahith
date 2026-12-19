import { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Copy,
  Loader2,
  Rows3,
  Sparkles,
} from 'lucide-react';
import { fetchJson } from '../lib/api';
import {
  copyTextSafely,
  formatAcademicCitation,
  formatQuotedTextWithCitation,
} from '../lib/citations';
import { cleanScholarlyText } from '../lib/textFormat';
import type {
  AyahPayload,
  AyahSourcesCoverage,
  NuzoolEntry,
  PendingQuoteDraft,
  SurahMeta,
  TafsirEntry,
  TafsirSourceMeta,
} from '../types/tafsir';

interface CompareWorkbenchViewProps {
  surahs: SurahMeta[];
  tafsirSources: TafsirSourceMeta[];
  initialSelection: { surah: number; ayah: number } | null;
  onClearInitialSelection: () => void;
  onSaveQuote: (draft: PendingQuoteDraft) => void;
  onAskAssistant: (prompt: string) => void;
}

interface WordAnalysisResult {
  word_no: number;
  word: string;
  meaning?: string;
  irab?: string;
  sarf?: string;
  root?: string;
  frequency?: number;
}

interface QeraatEntry {
  word_no?: number;
  word?: string;
  variants?: { reader?: string; reading?: string }[];
  context_note?: string;
  note?: string;
}

type DetailTab = 'tafsir' | 'irab' | 'nuzool' | 'qeraat' | 'coverage';

const FALLBACK_TAFSIRS = ['tabary', 'katheer', 'saadi', 'moyassar'];

export function CompareWorkbenchView({
  surahs,
  tafsirSources,
  initialSelection,
  onClearInitialSelection,
  onSaveQuote,
  onAskAssistant,
}: CompareWorkbenchViewProps) {
  const [surahNo, setSurahNo] = useState(1);
  const [ayahNo, setAyahNo] = useState(1);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(['tabary', 'katheer', 'saadi']);
  const [layoutMode, setLayoutMode] = useState<'grid' | 'stack'>('grid');
  const [detailTab, setDetailTab] = useState<DetailTab>('tafsir');

  const [ayahData, setAyahData] = useState<AyahPayload | null>(null);
  const [tafsirs, setTafsirs] = useState<TafsirEntry[]>([]);
  const [tafsirParts, setTafsirParts] = useState<Record<string, number>>({});
  const [loadingPartSlug, setLoadingPartSlug] = useState<string | null>(null);
  const [nuzoolEntries, setNuzoolEntries] = useState<NuzoolEntry[]>([]);
  const [qeraatEntries, setQeraatEntries] = useState<QeraatEntry[]>([]);
  const [qeraatHasVariants, setQeraatHasVariants] = useState(false);
  const [coverage, setCoverage] = useState<AyahSourcesCoverage | null>(null);

  const [loadingMain, setLoadingMain] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Word analysis state
  const [selectedWordNo, setSelectedWordNo] = useState<number | null>(null);
  const [wordAnalysis, setWordAnalysis] = useState<WordAnalysisResult | null>(null);
  const [loadingWord, setLoadingWord] = useState(false);

  // Feedback for copy buttons
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const currentSurah = useMemo(
    () => surahs.find((s) => s.surah_no === surahNo) ?? null,
    [surahs, surahNo],
  );
  const maxAyahs = currentSurah?.ayah_count ?? 7;

  const availableTafsirs = useMemo(() => {
    if (tafsirSources.length > 0) return tafsirSources;
    return FALLBACK_TAFSIRS.map((slug, idx) => ({
      slug,
      source_id: idx + 1,
      source_class: 'tafsir',
      content_type: 'tafsir',
      name: slug,
      name_ar:
        slug === 'tabary'
          ? 'تفسير الطبري'
          : slug === 'katheer'
            ? 'تفسير ابن كثير'
            : slug === 'saadi'
              ? 'تفسير السعدي'
              : 'التفسير الميسر',
      attribution: slug,
      language: 'ar',
      coverage: 'full',
      coverage_kind: 'full',
    }));
  }, [tafsirSources]);

  const coverageMap = useMemo(() => {
    const map = new Map<string, boolean>();
    if (coverage?.sources) {
      for (const s of coverage.sources) {
        map.set(s.slug, Boolean(s.covered));
      }
    }
    return map;
  }, [coverage]);

  // Apply deep-link selection from Home / Search / Projects
  useEffect(() => {
    if (initialSelection) {
      setSurahNo(initialSelection.surah);
      setAyahNo(initialSelection.ayah);
      onClearInitialSelection();
    }
  }, [initialSelection, onClearInitialSelection]);

  // Clamp ayah number when changing surah
  useEffect(() => {
    if (currentSurah && ayahNo > currentSurah.ayah_count) {
      setAyahNo(1);
    }
  }, [currentSurah, ayahNo]);

  // Fetch core ayah + coverage + secondary sciences
  useEffect(() => {
    let cancelled = false;
    async function loadAyahBundle() {
      setLoadingMain(true);
      setErrorMsg(null);
      setSelectedWordNo(null);
      setWordAnalysis(null);
      setTafsirParts({});

      try {
        const [ayahRes, tafsirRes, nuzoolRes, qeraatRes, covRes] = await Promise.all([
          fetchJson<{ result: AyahPayload }>('/api/mcp/tool', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: 'fetch_ayah',
              args: { surah: surahNo, ayah: ayahNo, include: ['irab'] },
            }),
          }),
          selectedSlugs.length > 0
            ? fetchJson<{ result: { tafsirs?: TafsirEntry[] } }>('/api/mcp/tool', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  name: 'fetch_tafsir',
                  args: {
                    surah: surahNo,
                    ayah: ayahNo,
                    sources: selectedSlugs,
                    max_chars: 3200,
                    part: 1,
                  },
                }),
              })
            : Promise.resolve({ result: { tafsirs: [] } }),
          fetchJson<{ result: { sources?: NuzoolEntry[] } }>('/api/mcp/tool', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: 'fetch_nuzool_reason',
              args: { surah: surahNo, ayah: ayahNo },
            }),
          }).catch(() => ({ result: { sources: [] } })),
          fetchJson<{ result: { has_variants?: boolean; qeraat_entries?: QeraatEntry[] } }>(
            '/api/mcp/tool',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                name: 'get_qeraat_variants',
                args: { surah: surahNo, ayah: ayahNo },
              }),
            },
          ).catch(() => ({ result: { has_variants: false, qeraat_entries: [] } })),
          fetchJson<{ result: AyahSourcesCoverage }>('/api/mcp/tool', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: 'list_sources_for_ayah',
              args: { surah: surahNo, ayah: ayahNo },
            }),
          }).catch(() => ({ result: null as unknown as AyahSourcesCoverage })),
        ]);

        if (cancelled) return;
        setAyahData(ayahRes.result ?? null);
        setTafsirs(tafsirRes.result?.tafsirs ?? []);
        setNuzoolEntries(nuzoolRes.result?.sources ?? []);
        setQeraatHasVariants(Boolean(qeraatRes.result?.has_variants));
        setQeraatEntries(qeraatRes.result?.qeraat_entries ?? []);
        setCoverage(covRes.result ?? null);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'تعذر جلب بيانات الآية من الخادم');
        }
      } finally {
        if (!cancelled) setLoadingMain(false);
      }
    }

    loadAyahBundle();
    return () => {
      cancelled = true;
    };
  }, [surahNo, ayahNo, selectedSlugs]);

  async function handleWordClick(wordNo: number) {
    setSelectedWordNo(wordNo);
    setLoadingWord(true);
    setWordAnalysis(null);
    try {
      const res = await fetchJson<{ result: WordAnalysisResult }>('/api/mcp/tool', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'analyze_word',
          args: { surah: surahNo, ayah: ayahNo, word_no: wordNo },
        }),
      });
      setWordAnalysis(res.result ?? null);
    } catch {
      setWordAnalysis(null);
    } finally {
      setLoadingWord(false);
    }
  }

  async function handleChangeTafsirPart(sourceSlug: string, nextPart: number) {
    setLoadingPartSlug(sourceSlug);
    try {
      const res = await fetchJson<{ result: { tafsirs?: TafsirEntry[] } }>('/api/mcp/tool', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'fetch_tafsir',
          args: {
            surah: surahNo,
            ayah: ayahNo,
            sources: [sourceSlug],
            max_chars: 3200,
            part: nextPart,
          },
        }),
      });
      const updatedEntry = res.result?.tafsirs?.[0];
      if (updatedEntry) {
        setTafsirs((prev) =>
          prev.map((item) => (item.source === sourceSlug ? updatedEntry : item)),
        );
        setTafsirParts((prev) => ({ ...prev, [sourceSlug]: nextPart }));
      }
    } finally {
      setLoadingPartSlug(null);
    }
  }

  function toggleTafsirSlug(slug: string) {
    setSelectedSlugs((prev) => {
      if (prev.includes(slug)) {
        if (prev.length === 1) return prev;
        return prev.filter((s) => s !== slug);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), slug];
      }
      return [...prev, slug];
    });
  }

  async function handleCopy(key: string, text: string, citation: string) {
    const ok = await copyTextSafely(formatQuotedTextWithCitation(text, citation));
    if (ok) {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    }
  }

  function handlePrevAyah() {
    if (ayahNo > 1) {
      setAyahNo((n) => n - 1);
    } else if (surahNo > 1) {
      const prevSurah = surahs.find((s) => s.surah_no === surahNo - 1);
      setSurahNo(surahNo - 1);
      setAyahNo(prevSurah?.ayah_count ?? 1);
    }
  }

  function handleNextAyah() {
    if (ayahNo < maxAyahs) {
      setAyahNo((n) => n + 1);
    } else if (surahNo < 114) {
      setSurahNo(surahNo + 1);
      setAyahNo(1);
    }
  }

  const surahName = currentSurah?.name ?? `سورة ${surahNo}`;
  const ayahWords = useMemo(() => {
    const raw = (ayahData?.text_uthmani ?? ayahData?.text ?? '').trim();
    return raw ? raw.split(/\s+/) : [];
  }, [ayahData]);

  const ayahCitation = formatAcademicCitation({
    sourceName: 'القرآن الكريم',
    surahName,
    surah: surahNo,
    ayah: ayahNo,
  });

  const validNuzoolEntries = useMemo(
    () => nuzoolEntries.filter((e) => e.available !== false && Boolean(e.text?.trim())),
    [nuzoolEntries],
  );
  const nuzoolUnavailableReason = useMemo(
    () => nuzoolEntries.find((e) => e.reason)?.reason ?? null,
    [nuzoolEntries],
  );

  const gridColsClass =
    layoutMode === 'stack' || tafsirs.length <= 1
      ? 'grid-cols-1'
      : tafsirs.length === 2
        ? 'grid-cols-1 lg:grid-cols-2'
        : tafsirs.length === 3
          ? 'grid-cols-1 lg:grid-cols-3'
          : 'grid-cols-1 lg:grid-cols-2 xl:grid-cols-4';

  return (
    <div className="space-y-6">
      {/* Selector bar */}
      <section className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-4 sm:p-5 dark:border-[#3D3933] dark:bg-[#272522]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[200px] space-y-1.5">
              <label
                htmlFor="compare-surah"
                className="text-xs font-medium text-[#6F5D4C] dark:text-[#9F978A]"
              >
                السورة
              </label>
              <select
                id="compare-surah"
                value={surahNo}
                onChange={(e) => {
                  setSurahNo(Number(e.target.value));
                  setAyahNo(1);
                }}
                className="w-full rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-3 py-2 text-sm text-[#2B2017] focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
              >
                {surahs.map((s) => (
                  <option key={s.surah_no} value={s.surah_no}>
                    {s.surah_no}. {s.name} ({s.ayah_count} آية)
                  </option>
                ))}
              </select>
            </div>

            <div className="w-28 space-y-1.5">
              <label
                htmlFor="compare-ayah"
                className="text-xs font-medium text-[#6F5D4C] dark:text-[#9F978A]"
              >
                رقم الآية
              </label>
              <input
                id="compare-ayah"
                type="number"
                min={1}
                max={maxAyahs}
                value={ayahNo}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(maxAyahs, Number(e.target.value) || 1));
                  setAyahNo(val);
                }}
                className="w-full rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-3 py-2 font-mono-code text-sm text-[#2B2017] tabular-nums focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevAyah}
                disabled={surahNo === 1 && ayahNo === 1}
                aria-label="الآية السابقة"
                className="inline-flex h-[38px] items-center gap-1 rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-3 text-xs font-medium text-[#4A3525] hover:bg-[#EFE7D8] disabled:opacity-40 cursor-pointer dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
              >
                <ChevronRight className="h-4 w-4" />
                <span>السابقة</span>
              </button>
              <button
                type="button"
                onClick={handleNextAyah}
                disabled={surahNo === 114 && ayahNo === maxAyahs}
                aria-label="الآية التالية"
                className="inline-flex h-[38px] items-center gap-1 rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-3 text-xs font-medium text-[#4A3525] hover:bg-[#EFE7D8] disabled:opacity-40 cursor-pointer dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
              >
                <span>التالية</span>
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[#6F5D4C] dark:text-[#9F978A]">
            {coverage && (
              <span className="tabular-nums">
                تغطية الآية: <strong className="text-[#4A3525] dark:text-[#C5AE8A]">{coverage.covered_count}</strong> من{' '}
                {coverage.total_sources} مصدراً
              </span>
            )}
            <button
              type="button"
              onClick={() =>
                onAskAssistant(
                  `قارن بإيجاز موثّق بين تفسير الطبري وابن كثير والسعدي لقوله تعالى في سورة ${surahName} الآية ${ayahNo}.`,
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFD5C3] bg-[#EFE7D8]/70 px-3 py-2 font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:bg-[#2F2C28] dark:text-[#C5AE8A]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>اسأل المساعد عن هذه الآية</span>
            </button>
          </div>
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Ayah Display Card with clickable words */}
      <section className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-6 sm:p-8 dark:border-[#3D3933] dark:bg-[#272522]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DFD5C3] pb-3.5 text-xs text-[#6F5D4C] dark:border-[#3D3933] dark:text-[#9F978A]">
          <div>
            سورة {surahName} · الآية <span className="font-mono-code tabular-nums">{ayahNo}</span>
            {currentSurah?.revelation_type ? ` · ${currentSurah.revelation_type}` : ''}
            {ayahData?.word_count ? ` · ${ayahData.word_count} كلمات` : ''}
          </div>
          {ayahData && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy('ayah', ayahData.text_uthmani ?? ayahData.text, ayahCitation)}
                className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] px-2.5 py-1 text-[11px] font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A] dark:hover:bg-[#3A3630]"
              >
                {copiedKey === 'ayah' ? (
                  <Check className="h-3 w-3 text-[#9A7638]" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>{copiedKey === 'ayah' ? 'نُسخت' : 'نسخ بالحاشية'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onSaveQuote({
                    kind: 'ayah',
                    title: `${surahName}: ${ayahNo}`,
                    text: ayahData.text_uthmani ?? ayahData.text,
                    citation: ayahCitation,
                    sourceName: 'القرآن الكريم',
                    surah: surahNo,
                    ayah: ayahNo,
                  })
                }
                className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] px-2.5 py-1 text-[11px] font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A] dark:hover:bg-[#3A3630]"
              >
                <BookmarkPlus className="h-3 w-3" />
                <span>حفظ</span>
              </button>
            </div>
          )}
        </div>

        {loadingMain ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-[#6F5D4C] dark:text-[#9F978A]">
            <Loader2 className="h-4 w-4 animate-spin text-[#9A7638]" />
            <span>جارٍ تحميل الآية ومصادرها...</span>
          </div>
        ) : (
          <div className="pt-6 text-center">
            <p className="font-quran text-3xl leading-[2.2] text-[#2B2017] sm:text-4xl dark:text-[#DDD6C9]">
              {ayahWords.map((word, idx) => {
                const wNo = idx + 1;
                const isSelected = selectedWordNo === wNo;
                return (
                  <button
                    key={`${wNo}-${word}`}
                    type="button"
                    onClick={() => handleWordClick(wNo)}
                    className={`mx-1 inline-block rounded-lg px-1.5 py-0.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#EFE7D8] text-[#4A3525] ring-1 ring-[#9A7638] dark:bg-[#2F2C28] dark:text-[#C5AE8A] dark:ring-[#A88F68]'
                        : 'hover:bg-[#EFE7D8]/70 dark:hover:bg-[#3A3630]'
                    }`}
                  >
                    {word}
                  </button>
                );
              })}
            </p>
            <p className="mt-3 text-xs text-[#6F5D4C] dark:text-[#9F978A]">
              انقر على أي كلمة من الآية لعرض معناها وإعرابها وصرفها وجذرها وتكرارها
            </p>
          </div>
        )}

        {/* Word Analysis Drawer */}
        {(loadingWord || wordAnalysis) && (
          <div className="mt-6 rounded-xl border border-[#DFD5C3] bg-[#F6F1E7] p-5 dark:border-[#3D3933] dark:bg-[#1F1E1C]">
            {loadingWord ? (
              <div className="flex items-center gap-2 text-xs text-[#6F5D4C] dark:text-[#9F978A]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9A7638]" />
                <span>جارٍ تحليل الكلمة...</span>
              </div>
            ) : wordAnalysis ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFD5C3] pb-2.5 dark:border-[#3D3933]">
                  <div className="flex items-baseline gap-3">
                    <span className="font-quran text-2xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                      {wordAnalysis.word}
                    </span>
                    {wordAnalysis.root && (
                      <span className="text-xs text-[#9A7638] dark:text-[#C5AE8A]">
                        الجذر: {wordAnalysis.root}
                      </span>
                    )}
                    {wordAnalysis.frequency !== undefined && (
                      <span className="font-mono-code text-xs text-[#6F5D4C] tabular-nums dark:text-[#9F978A]">
                        التكرار: {wordAnalysis.frequency} مرة
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const wordText = [
                          `الكلمة: ${wordAnalysis.word}`,
                          wordAnalysis.meaning ? `المعنى: ${wordAnalysis.meaning}` : '',
                          wordAnalysis.irab ? `الإعراب: ${wordAnalysis.irab}` : '',
                          wordAnalysis.sarf ? `الصرف: ${wordAnalysis.sarf}` : '',
                          wordAnalysis.root ? `الجذر: ${wordAnalysis.root}` : '',
                          wordAnalysis.frequency !== undefined
                            ? `التكرار في القرآن: ${wordAnalysis.frequency}`
                            : '',
                        ]
                          .filter(Boolean)
                          .join('\n');
                        const citation = formatAcademicCitation({
                          sourceName: 'تحليل ألفاظ القرآن الكريم',
                          surahName,
                          surah: surahNo,
                          ayah: ayahNo,
                        });
                        onSaveQuote({
                          kind: 'word',
                          title: `تحليل «${wordAnalysis.word}» · ${surahName}: ${ayahNo}`,
                          text: wordText,
                          citation,
                          sourceName: 'تحليل ألفاظ القرآن الكريم',
                          surah: surahNo,
                          ayah: ayahNo,
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] bg-[#FBF8F2] px-2.5 py-1 text-[11px] font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:bg-[#272522] dark:text-[#C5AE8A]"
                    >
                      <BookmarkPlus className="h-3 w-3" />
                      <span>حفظ التحليل</span>
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-3 text-sm leading-[1.8]">
                  <div>
                    <div className="text-xs font-semibold text-[#9A7638] dark:text-[#C5AE8A]">
                      المعنى
                    </div>
                    <p className="mt-1 text-[#2B2017] dark:text-[#DDD6C9]">
                      {wordAnalysis.meaning || 'غير متوفر لهذه الكلمة'}
                    </p>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#9A7638] dark:text-[#C5AE8A]">
                      الإعراب
                    </div>
                    <p className="mt-1 text-[#2B2017] dark:text-[#DDD6C9]">
                      {wordAnalysis.irab || 'غير متوفر لهذه الكلمة'}
                    </p>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#9A7638] dark:text-[#C5AE8A]">
                      الصرف
                    </div>
                    <p className="mt-1 text-[#2B2017] dark:text-[#DDD6C9]">
                      {wordAnalysis.sarf || 'غير متوفر لهذه الكلمة'}
                    </p>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {/* Secondary detail tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DFD5C3] pb-2 dark:border-[#3D3933]">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ['tafsir', `التفاسير المقارنة (${selectedSlugs.length})`],
              ['irab', `إعراب الآية`],
              ['nuzool', `أسباب النزول (${validNuzoolEntries.length})`],
              ['qeraat', `القراءات (${qeraatEntries.length})`],
              ['coverage', `تغطية المصادر${coverage ? ` (${coverage.covered_count}/${coverage.total_sources})` : ''}`],
            ] as [DetailTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setDetailTab(id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                detailTab === id
                  ? 'bg-[#4A3525] text-[#FBF8F2] dark:bg-[#A88F68] dark:text-[#1F1E1C]'
                  : 'text-[#6F5D4C] hover:bg-[#EFE7D8] dark:text-[#9F978A] dark:hover:bg-[#3A3630]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {detailTab === 'tafsir' && (
          <div className="flex items-center gap-1 text-xs">
            <button
              type="button"
              onClick={() => setLayoutMode('grid')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 cursor-pointer ${
                layoutMode === 'grid'
                  ? 'bg-[#EFE7D8] text-[#4A3525] font-medium dark:bg-[#2F2C28] dark:text-[#C5AE8A]'
                  : 'text-[#6F5D4C] dark:text-[#9F978A]'
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              <span>جنباً إلى جنب</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('stack')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 cursor-pointer ${
                layoutMode === 'stack'
                  ? 'bg-[#EFE7D8] text-[#4A3525] font-medium dark:bg-[#2F2C28] dark:text-[#C5AE8A]'
                  : 'text-[#6F5D4C] dark:text-[#9F978A]'
              }`}
            >
              <Rows3 className="h-3.5 w-3.5" />
              <span>متتابع</span>
            </button>
          </div>
        )}
      </div>

      {/* Tab Content: Side-by-side Tafsir Comparison */}
      {detailTab === 'tafsir' && (
        <div className="space-y-5">
          {/* Source picker */}
          <div className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-4 dark:border-[#3D3933] dark:bg-[#272522]">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6F5D4C] dark:text-[#9F978A]">
              <span>اختر من ١ إلى ٤ تفاسير للمقارنة ({selectedSlugs.length}/4 محدد)</span>
              <span>العلامة (غير متوفر) تعني أن المصدر انتقائي ولا يغطي هذه الآية</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {availableTafsirs.map((src) => {
                const isSelected = selectedSlugs.includes(src.slug);
                const covered = coverageMap.has(src.slug) ? coverageMap.get(src.slug) : true;
                return (
                  <button
                    key={src.slug}
                    type="button"
                    onClick={() => toggleTafsirSlug(src.slug)}
                    className={`rounded-lg border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#4A3525] bg-[#4A3525] text-[#FBF8F2] font-medium dark:border-[#A88F68] dark:bg-[#A88F68] dark:text-[#1F1E1C]'
                        : covered
                          ? 'border-[#DFD5C3] bg-[#F6F1E7] text-[#2B2017] hover:bg-[#EFE7D8] dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9] dark:hover:bg-[#3A3630]'
                          : 'border-[#DFD5C3]/70 bg-transparent text-[#6F5D4C]/65 line-through dark:border-[#3D3933] dark:text-[#9F978A]'
                    }`}
                  >
                    {src.name_ar || src.name}
                    {src.language && src.language !== 'ar' ? ` (${src.language})` : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Comparison Columns */}
          {loadingMain ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] py-16 text-sm text-[#6F5D4C] dark:border-[#3D3933] dark:bg-[#272522] dark:text-[#9F978A]">
              <Loader2 className="h-4 w-4 animate-spin text-[#9A7638]" />
              <span>جارٍ جلب التفاسير للمقارنة...</span>
            </div>
          ) : tafsirs.length === 0 ? (
            <div className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-8 text-center text-sm text-[#6F5D4C] dark:border-[#3D3933] dark:bg-[#272522] dark:text-[#9F978A]">
              لا توجد نصوص تفسيرية متاحة للمصادر المحددة في هذه الآية. جرّب اختيار مصدر آخر.
            </div>
          ) : (
            <div className={`grid gap-5 ${gridColsClass}`}>
              {tafsirs.map((entry) => {
                const cleanedText = cleanScholarlyText(entry.text);
                const citation = formatAcademicCitation({
                  attribution: entry.attribution,
                  sourceName: entry.source,
                  surahName,
                  surah: surahNo,
                  ayah: ayahNo,
                });
                const currentPart = tafsirParts[entry.source] ?? entry.part ?? 1;
                const totalParts = entry.total_parts ?? 1;
                const key = `tafsir-${entry.source}`;

                return (
                  <article
                    key={entry.source}
                    className="flex flex-col rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] dark:border-[#3D3933] dark:bg-[#272522]"
                  >
                    <header className="space-y-2 border-b border-[#DFD5C3] p-4 dark:border-[#3D3933]">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-quran text-lg font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                            {entry.attribution?.split('،')[0] || entry.source}
                          </h3>
                          <p className="mt-0.5 text-[11px] text-[#6F5D4C] dark:text-[#9F978A]">
                            {entry.attribution}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleCopy(key, cleanedText, citation)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] px-2.5 py-1 text-[11px] font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A] dark:hover:bg-[#3A3630]"
                        >
                          {copiedKey === key ? (
                            <Check className="h-3 w-3 text-[#9A7638]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedKey === key ? 'تم النسخ' : 'نسخ بالحاشية'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSaveQuote({
                              kind: 'tafsir',
                              title: `${entry.attribution?.split('،')[0] || entry.source} · ${surahName}: ${ayahNo}`,
                              text: cleanedText,
                              citation,
                              sourceName: entry.attribution || entry.source,
                              surah: surahNo,
                              ayah: ayahNo,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] px-2.5 py-1 text-[11px] font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A] dark:hover:bg-[#3A3630]"
                        >
                          <BookmarkPlus className="h-3 w-3" />
                          <span>حفظ في مشروع</span>
                        </button>
                      </div>
                    </header>

                    <div
                      dir="auto"
                      className="flex-1 whitespace-pre-line p-5 text-[15px] leading-[2] text-[#2B2017] dark:text-[#DDD6C9]"
                    >
                      {cleanedText}
                    </div>

                    {totalParts > 1 && (
                      <footer className="flex items-center justify-between border-t border-[#DFD5C3] px-4 py-2.5 text-xs text-[#6F5D4C] dark:border-[#3D3933] dark:text-[#9F978A]">
                        <span className="tabular-nums">
                          الجزء {currentPart} من {totalParts}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={currentPart <= 1 || loadingPartSlug === entry.source}
                            onClick={() => handleChangeTafsirPart(entry.source, currentPart - 1)}
                            className="rounded border border-[#DFD5C3] px-2.5 py-1 hover:bg-[#EFE7D8] disabled:opacity-40 cursor-pointer dark:border-[#3D3933] dark:hover:bg-[#3A3630]"
                          >
                            السابق
                          </button>
                          <button
                            type="button"
                            disabled={currentPart >= totalParts || loadingPartSlug === entry.source}
                            onClick={() => handleChangeTafsirPart(entry.source, currentPart + 1)}
                            className="rounded border border-[#DFD5C3] px-2.5 py-1 hover:bg-[#EFE7D8] disabled:opacity-40 cursor-pointer dark:border-[#3D3933] dark:hover:bg-[#3A3630]"
                          >
                            {loadingPartSlug === entry.source ? '...' : 'التالي'}
                          </button>
                        </div>
                      </footer>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab Content: Ayah I'rab */}
      {detailTab === 'irab' && (
        <section className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-6 dark:border-[#3D3933] dark:bg-[#272522]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DFD5C3] pb-3.5 dark:border-[#3D3933]">
            <div>
              <h3 className="font-quran text-xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                إعراب الآية الكامل
              </h3>
              <p className="text-xs text-[#6F5D4C] dark:text-[#9F978A]">
                سورة {surahName} · الآية {ayahNo}
              </p>
            </div>
            {ayahData?.irab && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      'irab',
                      ayahData.irab || '',
                      formatAcademicCitation({
                        sourceName: 'إعراب القرآن الكريم',
                        surahName,
                        surah: surahNo,
                        ayah: ayahNo,
                      }),
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] px-2.5 py-1 text-[11px] font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A]"
                >
                  {copiedKey === 'irab' ? <Check className="h-3 w-3 text-[#9A7638]" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedKey === 'irab' ? 'تم النسخ' : 'نسخ بالحاشية'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSaveQuote({
                      kind: 'irab',
                      title: `إعراب ${surahName}: ${ayahNo}`,
                      text: ayahData.irab || '',
                      citation: formatAcademicCitation({
                        sourceName: 'إعراب القرآن الكريم',
                        surahName,
                        surah: surahNo,
                        ayah: ayahNo,
                      }),
                      sourceName: 'إعراب القرآن الكريم',
                      surah: surahNo,
                      ayah: ayahNo,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] px-2.5 py-1 text-[11px] font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A]"
                >
                  <BookmarkPlus className="h-3 w-3" />
                  <span>حفظ</span>
                </button>
              </div>
            )}
          </div>
          <div className="mt-4 whitespace-pre-line text-[15px] leading-[2] text-[#2B2017] dark:text-[#DDD6C9]">
            {cleanScholarlyText(ayahData?.irab) || 'لا يتوفر إعراب تفصيلي مسجل لهذه الآية.'}
          </div>
        </section>
      )}

      {/* Tab Content: Asbab al-Nuzool */}
      {detailTab === 'nuzool' && (
        <div className="space-y-4">
          {validNuzoolEntries.length === 0 ? (
            <div className="space-y-4 rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-8 text-center dark:border-[#3D3933] dark:bg-[#272522]">
              <p className="text-sm font-medium text-[#2B2017] dark:text-[#DDD6C9]">
                {nuzoolUnavailableReason || 'لم يثبت سبب نزول مدوّن لهذه الآية في مصادر أسباب النزول.'}
              </p>
              <p className="text-xs text-[#6F5D4C] dark:text-[#9F978A]">
                معظم آيات القرآن نزلت ابتداءً بلا سبب خاص (تتوفر أسباب نزول موثقة لـ ٢٠١ آية). جرّب أحد هذه الشواهد:
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {[
                  { label: 'البقرة: ١٤٤ (تحويل القبلة)', surah: 2, ayah: 144 },
                  { label: 'الإخلاص: ١', surah: 112, ayah: 1 },
                  { label: 'المسد: ١', surah: 111, ayah: 1 },
                  { label: 'الضحى: ١', surah: 93, ayah: 1 },
                ].map((sample) => (
                  <button
                    key={`${sample.surah}-${sample.ayah}`}
                    type="button"
                    onClick={() => {
                      setSurahNo(sample.surah);
                      setAyahNo(sample.ayah);
                    }}
                    className="rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-3 py-1.5 text-xs text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:bg-[#2F2C28] dark:text-[#C5AE8A]"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            validNuzoolEntries.map((item, idx) => {
              const text = cleanScholarlyText(item.text);
              const citation = formatAcademicCitation({
                attribution: item.attribution,
                sourceName: item.source ?? 'أسباب النزول',
                surahName,
                surah: surahNo,
                ayah: ayahNo,
              });
              const key = `nuzool-${idx}`;
              return (
                <article
                  key={key}
                  className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-6 dark:border-[#3D3933] dark:bg-[#272522]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFD5C3] pb-3 dark:border-[#3D3933]">
                    <div className="text-xs font-semibold text-[#4A3525] dark:text-[#C5AE8A]">
                      {item.attribution || item.source || 'أسباب النزول'}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(key, text, citation)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] px-2.5 py-1 text-[11px] font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A]"
                      >
                        {copiedKey === key ? <Check className="h-3 w-3 text-[#9A7638]" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedKey === key ? 'تم النسخ' : 'نسخ بالحاشية'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSaveQuote({
                            kind: 'nuzool',
                            title: `سبب نزول ${surahName}: ${ayahNo}`,
                            text,
                            citation,
                            sourceName: item.attribution || item.source || 'أسباب النزول',
                            surah: surahNo,
                            ayah: ayahNo,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] px-2.5 py-1 text-[11px] font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A]"
                      >
                        <BookmarkPlus className="h-3 w-3" />
                        <span>حفظ</span>
                      </button>
                    </div>
                  </div>
                  <p className="mt-4 whitespace-pre-line text-[15px] leading-[2] text-[#2B2017] dark:text-[#DDD6C9]">
                    {text}
                  </p>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Tab Content: Qeraat Variants */}
      {detailTab === 'qeraat' && (
        <section className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-6 dark:border-[#3D3933] dark:bg-[#272522]">
          {!qeraatHasVariants || qeraatEntries.length === 0 ? (
            <p className="text-center text-sm text-[#6F5D4C] dark:text-[#9F978A]">
              لا توجد خلافات قرائية مسجلة في هذه الآية.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DFD5C3] pb-3 dark:border-[#3D3933]">
                <h3 className="font-quran text-xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                  جدول القراءات القرآنية للآية
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    const summary = qeraatEntries
                      .map((entry) => {
                        const vars = (entry.variants ?? [])
                          .map((v) => `${v.reader}: ${v.reading}`)
                          .join(' | ');
                        return `${entry.word ?? ''}: ${vars}${entry.note ? ` (${entry.note})` : ''}`;
                      })
                      .join('\n');
                    onSaveQuote({
                      kind: 'qeraat',
                      title: `قراءات ${surahName}: ${ayahNo}`,
                      text: summary,
                      citation: formatAcademicCitation({
                        sourceName: 'مصدر القراءات القرآنية',
                        surahName,
                        surah: surahNo,
                        ayah: ayahNo,
                      }),
                      sourceName: 'القراءات القرآنية',
                      surah: surahNo,
                      ayah: ayahNo,
                    });
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] px-2.5 py-1 text-[11px] font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A]"
                >
                  <BookmarkPlus className="h-3 w-3" />
                  <span>حفظ الجدول</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead>
                    <tr className="border-b border-[#DFD5C3] text-xs text-[#6F5D4C] dark:border-[#3D3933] dark:text-[#9F978A]">
                      <th className="py-2.5 pl-4 font-semibold">الكلمة</th>
                      <th className="py-2.5 pl-4 font-semibold">أوجه القراءة والقراء</th>
                      <th className="py-2.5 font-semibold">ملاحظة وتوجيه</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DFD5C3] dark:divide-[#3D3933]">
                    {qeraatEntries.map((entry, idx) => (
                      <tr key={idx}>
                        <td className="py-3 pl-4 font-quran text-lg font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                          {entry.word || '—'}
                        </td>
                        <td className="py-3 pl-4 space-y-1 text-xs leading-relaxed">
                          {(entry.variants ?? []).map((v, vIdx) => (
                            <div key={vIdx}>
                              <span className="font-semibold text-[#4A3525] dark:text-[#C5AE8A]">
                                {v.reading}
                              </span>
                              <span className="text-[#6F5D4C] dark:text-[#9F978A]">
                                {' '}
                                — {v.reader}
                              </span>
                            </div>
                          ))}
                        </td>
                        <td className="py-3 text-xs leading-relaxed text-[#6F5D4C] dark:text-[#9F978A]">
                          {entry.note || entry.context_note || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Tab Content: Coverage table for this ayah */}
      {detailTab === 'coverage' && (
        <section className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-6 dark:border-[#3D3933] dark:bg-[#272522]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-quran text-xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                كاشف تغطية المصادر لهذه الآية
              </h3>
              <p className="text-xs text-[#6F5D4C] dark:text-[#9F978A]">
                يوضّح أي من الـ {coverage?.total_sources ?? 36} مصدراً يحتوي على مادة علمية حول سورة{' '}
                {surahName}: {ayahNo}
              </p>
            </div>
          </div>
          {coverage?.sources ? (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className="border-b border-[#DFD5C3] text-[#6F5D4C] dark:border-[#3D3933] dark:text-[#9F978A]">
                    <th className="py-2.5 pl-4 font-semibold">المصدر</th>
                    <th className="py-2.5 pl-4 font-semibold">النوع</th>
                    <th className="py-2.5 pl-4 font-semibold">اللغة</th>
                    <th className="py-2.5 font-semibold">الحالة في هذه الآية</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFD5C3] dark:divide-[#3D3933]">
                  {coverage.sources.map((src) => (
                    <tr key={src.slug}>
                      <td className="py-2.5 pl-4 font-medium text-[#2B2017] dark:text-[#DDD6C9]">
                        {src.name_ar || src.name}
                      </td>
                      <td className="py-2.5 pl-4 text-[#6F5D4C] dark:text-[#9F978A]">
                        {src.source_class === 'science' ? 'علوم قرآن' : 'تفسير'}
                      </td>
                      <td className="py-2.5 pl-4 font-mono-code text-[#6F5D4C] dark:text-[#9F978A]">
                        {src.language}
                      </td>
                      <td className="py-2.5 font-medium">
                        {src.covered ? (
                          <span className="text-[#4A3525] dark:text-[#C5AE8A]">متوفر</span>
                        ) : (
                          <span className="text-[#6F5D4C]/60 dark:text-[#9F978A]">غير مشمول</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-[#6F5D4C] dark:text-[#9F978A]">لا توجد بيانات تغطية متاحة.</p>
          )}
        </section>
      )}
    </div>
  );
}
