/**
 * Cleans internal Tafsir MCP editorial delimiter characters (¬ and ¥)
 * while preserving the complete verbatim scholarly note inside clean brackets.
 */
export function cleanScholarlyText(raw?: string | null): string {
  if (!raw) return '';
  let text = raw;

  // Replace paired ¬...¥ markers with clean Arabic-friendly brackets [...]
  text = text.replace(/¬([^¥]+)¥/g, (_match, inner: string) => {
    const trimmed = inner.trim();
    return trimmed ? ` [${trimmed}]` : '';
  });

  // Remove any remaining stray delimiter characters
  text = text.replace(/[¬¥]/g, '');

  // Clean up accidental double spaces before punctuation or brackets
  text = text.replace(/ {2,}/g, ' ').replace(/ ([.,،؛:])/g, '$1');

  return text.trim();
}

/**
 * Strips redundant leading bullet characters from Mushaf page fawaed items.
 */
export function cleanFawaedItem(raw?: string | null): string {
  return cleanScholarlyText(raw).replace(/^[•\-–—*]+\s*/u, '').trim();
}

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

/**
 * Converts Western digits (0-9) to Eastern Arabic-Indic digits (٠-٩).
 */
export function toArabicDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] ?? d);
}
