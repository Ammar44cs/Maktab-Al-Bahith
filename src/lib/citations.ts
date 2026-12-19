/**
 * Academic footnote citation formatter:
 * Format: (المؤلف، الكتاب، السورة: الآية)
 */
export function formatAcademicCitation(options: {
  attribution?: string;
  sourceName?: string;
  surahName?: string;
  surah?: number;
  ayah?: number;
  page?: number;
}): string {
  const { attribution, sourceName, surahName, surah, ayah, page } = options;

  let authorAndBook = '';
  const raw = (attribution ?? sourceName ?? '').trim();

  if (raw) {
    // Tafsir MCP commonly formats attributions like:
    // "تفسير الإمام الطبري (جامع البيان)، أبو جعفر الطبري (ت. 310هـ)"
    // We reorder to academic style: "المؤلف، الكتاب"
    const commaIdx = raw.indexOf('،');
    if (commaIdx !== -1) {
      const book = raw.slice(0, commaIdx).trim();
      const author = raw.slice(commaIdx + 1).trim();
      authorAndBook = `${author}، ${book}`;
    } else {
      authorAndBook = raw;
    }
  } else {
    authorAndBook = 'مركز تفسير للدراسات القرآنية';
  }

  let location = '';
  if (surahName && ayah !== undefined) {
    location = `${surahName}: ${ayah}`;
  } else if (surah !== undefined && ayah !== undefined) {
    location = `سورة ${surah}: ${ayah}`;
  } else if (surahName) {
    location = `سورة ${surahName}`;
  } else if (page !== undefined) {
    location = `ص ${page}`;
  }

  return location ? `(${authorAndBook}، ${location})` : `(${authorAndBook})`;
}

export function formatQuotedTextWithCitation(text: string, citation: string): string {
  const cleanText = text.trim();
  return `«${cleanText}»\n${citation}`;
}

export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export const QUOTE_KIND_LABELS: Record<string, string> = {
  ayah: 'آية قرآنية',
  tafsir: 'تفسير',
  nuzool: 'سبب نزول',
  qeraat: 'قراءات',
  word: 'تحليل كلمة',
  irab: 'إعراب آية',
  fawaed: 'فائدة صفحة',
  surah_stats: 'بطاقة سورة',
  search: 'شاهد بحثي',
  ai: 'استدلال مساعد',
};
