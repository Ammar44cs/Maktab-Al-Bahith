import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { toArabicDigits } from './textFormat';

const ALLOWED_TAGS = new Set([
  'H2',
  'H3',
  'P',
  'BR',
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'MARK',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
  'HR',
  'DIV',
  'SPAN',
  'SUP',
]);

/**
 * Sanitizes rich-text HTML from the local scholarly editor using DOMParser
 * so only safe formatting markup is stored or rendered.
 */
export function sanitizeEditorHtml(inputHtml: string): string {
  if (!inputHtml) return '';
  if (typeof DOMParser === 'undefined') return '';

  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${inputHtml}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';

  function cleanNode(node: Node): Node | null {
    if (node.nodeType === Node.TEXT_NODE) {
      return doc.createTextNode(node.textContent ?? '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }

    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();

    if (!ALLOWED_TAGS.has(tag)) {
      const frag = doc.createDocumentFragment();
      el.childNodes.forEach((child) => {
        const cleaned = cleanNode(child);
        if (cleaned) frag.appendChild(cleaned);
      });
      return frag;
    }

    const out = doc.createElement(tag.toLowerCase());

    if (tag === 'BLOCKQUOTE' && el.classList.contains('ayah-block')) {
      out.setAttribute('class', 'ayah-block');
    }

    const textAlign = el.style?.textAlign;
    if (textAlign && ['right', 'left', 'center', 'justify'].includes(textAlign)) {
      out.style.textAlign = textAlign;
    }

    const fontSize = el.style?.fontSize;
    if (fontSize) {
      const pxMatch = fontSize.match(/^(\d{1,2}(?:\.\d+)?)px$/);
      if (pxMatch) {
        const px = Number(pxMatch[1]);
        if (px >= 10 && px <= 44) {
          out.style.fontSize = `${px}px`;
        }
      }
    }

    el.childNodes.forEach((child) => {
      const cleaned = cleanNode(child);
      if (cleaned) out.appendChild(cleaned);
    });
    return out;
  }

  const outWrapper = doc.createElement('div');
  root.childNodes.forEach((child) => {
    const cleaned = cleanNode(child);
    if (cleaned) outWrapper.appendChild(cleaned);
  });
  return outWrapper.innerHTML;
}

/**
 * Migrates legacy plain-text drafts into clean HTML paragraphs for the rich editor.
 */
export function ensureEditorHtml(rawBody: string): string {
  if (!rawBody) return '';
  const hasHtml = /<\/?(p|h2|h3|div|br|blockquote|ul|ol|li|b|strong|i|em|u|mark|hr|sup)[\s>]/i.test(
    rawBody,
  );
  if (hasHtml) return sanitizeEditorHtml(rawBody);
  const escaped = rawBody
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return escaped
    .split(/\n{2,}/)
    .map((block) => `<p>${block.replace(/\n/g, '<br>')}</p>`)
    .join('');
}

export function stripHtmlToPlainText(html: string): string {
  if (!html) return '';
  if (typeof DOMParser === 'undefined') {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const formatted = html
    .replace(/<\/(p|h2|h3|div|blockquote|li)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<hr\s*\/?>/gi, '\n──────────\n');
  const parser = new DOMParser();
  const doc = parser.parseFromString(formatted, 'text/html');
  return (doc.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function computeDraftStats(html: string) {
  const plain = stripHtmlToPlainText(html);
  const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
  const chars = plain.replace(/\s/g, '').length;
  const readingMinutes = words > 0 ? Math.max(1, Math.ceil(words / 160)) : 0;
  return { words, chars, readingMinutes };
}

function buildPrintableInnerMarkup(title: string, bodyHtml: string, bibliography: string[]): string {
  const safeTitle = escapeHtml(title.trim() || 'مسودة بحث في التفسير');
  const safeBody = sanitizeEditorHtml(bodyHtml);
  const dateStr = new Date().toLocaleDateString('ar-SA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const bibMarkup =
    bibliography.length > 0
      ? `
      <div style="margin-top:32px;padding-top:16px;border-top:1px solid #d4c9b8;text-align:right;">
        <h2 style="font-family:'Amiri',Georgia,serif;font-size:20px;font-weight:700;color:#3d2f22;margin:0 0 10px;">قائمة المصادر والمراجع</h2>
        <div style="font-size:13px;line-height:1.95;color:#4a3f34;">
          ${bibliography
            .map(
              (ref, idx) =>
                `<div style="display:flex;align-items:flex-start;gap:8px;margin-bottom:4px;text-align:right;"><span style="flex-shrink:0;font-weight:600;color:#7a6a58;">${toArabicDigits(idx + 1)}.</span><span>${escapeHtml(ref)}</span></div>`,
            )
            .join('')}
        </div>
      </div>`
      : '';

  return `
    <div dir="rtl" style="font-family:'IBM Plex Sans Arabic',Tahoma,Arial,sans-serif;color:#221c16;background:#ffffff;line-height:2;font-size:15px;text-align:right;">
      <div style="border-bottom:1.5px solid #9a7638;padding-bottom:14px;margin-bottom:24px;">
        <div style="font-size:12px;color:#7a6a58;margin-bottom:4px;">مكتب الباحث في التفسير · ${escapeHtml(dateStr)}</div>
        <h1 style="font-family:'Amiri',Georgia,serif;font-size:30px;font-weight:700;color:#221c16;margin:0;line-height:1.4;">${safeTitle}</h1>
      </div>
      <div class="doc-body" style="font-size:15px;line-height:2.05;color:#221c16;text-align:right;">
        ${safeBody || '<p style="color:#7a6a58;">(لا يوجد نص بعد)</p>'}
      </div>
      ${bibMarkup}
    </div>
  `;
}

/**
 * Replaces native <ul>/<ol> markers with explicit right-aligned inline RTL Arabic
 * markers so html2canvas never misplaces bullets or numbers on the left edge.
 */
function normalizeRtlListsForPdf(container: HTMLElement): void {
  const lists = Array.from(container.querySelectorAll('ul, ol'));
  for (const list of lists) {
    const isOrdered = list.tagName === 'OL';
    const wrapper = document.createElement('div');
    wrapper.style.margin = '8px 0 12px';
    wrapper.style.paddingRight = '10px';
    wrapper.style.textAlign = 'right';

    const items = Array.from(list.children).filter((child) => child.tagName === 'LI');
    items.forEach((li, index) => {
      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.alignItems = 'flex-start';
      row.style.gap = '8px';
      row.style.marginBottom = '4px';
      row.style.lineHeight = '1.9';
      row.style.textAlign = 'right';
      row.dir = 'rtl';

      const marker = document.createElement('span');
      marker.textContent = isOrdered ? `${toArabicDigits(index + 1)}.` : '•';
      marker.style.flexShrink = '0';
      marker.style.fontWeight = '600';
      marker.style.color = '#6f5d4c';

      const body = document.createElement('div');
      body.style.flex = '1';
      body.style.textAlign = 'right';
      while (li.firstChild) {
        body.appendChild(li.firstChild);
      }

      row.appendChild(marker);
      row.appendChild(body);
      wrapper.appendChild(row);
    });

    list.replaceWith(wrapper);
  }
}

/**
 * Exports a real multi-page A4 PDF directly from the browser's shaped Arabic RTL DOM
 * using pure inline hex colors so Tailwind v4 OKLCH variables never break html2canvas.
 */
export async function exportDraftAsPdf(
  title: string,
  bodyHtml: string,
  bibliography: string[],
): Promise<void> {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = '794px'; // A4 width at 96 DPI
  host.style.padding = '52px 56px';
  host.style.backgroundColor = '#ffffff';
  host.style.color = '#221c16';
  host.style.boxSizing = 'border-box';
  host.innerHTML = `
    <style>
      .doc-body h2 { font-family:'Amiri',Georgia,serif; font-size:22px; font-weight:700; color:#3d2f22; margin:20px 0 8px; line-height:1.5; }
      .doc-body h3 { font-family:'Amiri',Georgia,serif; font-size:18px; font-weight:700; color:#2b2017; margin:16px 0 6px; line-height:1.5; }
      .doc-body p { margin:0 0 10px; line-height:2; }
      .doc-body blockquote { border-right:2.5px solid #9a7638; background:#f8f5ef; padding:10px 14px; margin:12px 0; border-radius:4px; line-height:1.95; }
      .doc-body blockquote.ayah-block { font-family:'Amiri',Georgia,serif; font-size:21px; text-align:center; border-right:none; border-top:1px solid #d4c9b8; border-bottom:1px solid #d4c9b8; padding:14px 16px; line-height:2.15; }
      .doc-body ul { list-style:disc; list-style-position:inside; padding-right:8px; margin:8px 0 12px; text-align:right; }
      .doc-body ol { list-style:arabic-indic; list-style-position:inside; padding-right:8px; margin:8px 0 12px; text-align:right; }
      .doc-body li { margin-bottom:4px; line-height:1.9; text-align:right; }
      .doc-body hr { border:none; border-top:1px solid #d4c9b8; margin:18px 0; }
      .doc-body mark { background:#efe2c4; color:#221c16; padding:0 3px; border-radius:2px; }
    </style>
    ${buildPrintableInnerMarkup(title, bodyHtml, bibliography)}
  `;
  normalizeRtlListsForPdf(host);
  document.body.appendChild(host);

  try {
    const canvas = await html2canvas(host, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
    });

    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidthMm = 210;
    const pageHeightMm = 297;
    const marginMm = 0; // padding already applied on host

    const imgWidthMm = pageWidthMm - marginMm * 2;
    const imgHeightMm = (canvas.height * imgWidthMm) / canvas.width;

    const imgData = canvas.toDataURL('image/jpeg', 0.94);

    let heightLeft = imgHeightMm;
    let position = 0;

    pdf.addImage(imgData, 'JPEG', marginMm, position, imgWidthMm, imgHeightMm);
    heightLeft -= pageHeightMm;

    while (heightLeft > 2) {
      position -= pageHeightMm;
      pdf.addPage();
      pdf.addImage(imgData, 'JPEG', marginMm, position, imgWidthMm, imgHeightMm);
      heightLeft -= pageHeightMm;
    }

    const safeFileName = (title.trim() || 'مسودة-بحث').replace(/[\\/:*?"<>|]/g, '-');
    pdf.save(`${safeFileName}.pdf`);
  } finally {
    host.remove();
  }
}

/**
 * Downloads a standalone RTL print-ready HTML file that opens in any browser
 * with crisp vector Arabic fonts and a dedicated Print/Save-as-PDF button.
 */
export function exportDraftAsPrintHtml(
  title: string,
  bodyHtml: string,
  bibliography: string[],
): void {
  const safeTitle = escapeHtml(title.trim() || 'مسودة بحث في التفسير');
  const fullHtml = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4; margin: 18mm 16mm; }
    body { background:#f6f3ed; margin:0; padding:24px; font-family:'IBM Plex Sans Arabic',Tahoma,Arial,sans-serif; color:#221c16; }
    .toolbar { max-width:794px; margin:0 auto 16px; display:flex; justify-content:space-between; align-items:center; gap:12px; }
    .print-btn { background:#4a3525; color:#fbf8f2; border:none; padding:10px 18px; border-radius:8px; font-family:inherit; font-size:13px; cursor:pointer; }
    .page { max-width:794px; margin:0 auto; background:#fff; padding:48px 54px; border:1px solid #dfd5c3; border-radius:10px; }
    .doc-body h2 { font-family:'Amiri',Georgia,serif; font-size:22px; font-weight:700; color:#3d2f22; margin:20px 0 8px; line-height:1.5; }
    .doc-body h3 { font-family:'Amiri',Georgia,serif; font-size:18px; font-weight:700; color:#2b2017; margin:16px 0 6px; line-height:1.5; }
    .doc-body p { margin:0 0 10px; line-height:2; }
    .doc-body blockquote { border-right:2.5px solid #9a7638; background:#f8f5ef; padding:10px 14px; margin:12px 0; border-radius:4px; line-height:1.95; }
    .doc-body blockquote.ayah-block { font-family:'Amiri',Georgia,serif; font-size:21px; text-align:center; border-right:none; border-top:1px solid #d4c9b8; border-bottom:1px solid #d4c9b8; padding:14px 16px; line-height:2.15; }
    .doc-body ul { list-style:disc; list-style-position:inside; padding-right:10px; margin:8px 0 12px; text-align:right; }
    .doc-body ol { list-style:arabic-indic; list-style-position:inside; padding-right:10px; margin:8px 0 12px; text-align:right; }
    .doc-body li { margin-bottom:4px; line-height:1.9; text-align:right; }
    .doc-body hr { border:none; border-top:1px solid #d4c9b8; margin:18px 0; }
    .doc-body mark { background:#efe2c4; color:#221c16; padding:0 3px; border-radius:2px; }
    @media print {
      body { background:#fff; padding:0; }
      .toolbar { display:none; }
      .page { border:none; border-radius:0; padding:0; max-width:none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span style="font-size:13px;color:#6f5d4c;">نسخة جاهزة للطباعة أو الحفظ كملف PDF من المتصفح</span>
    <button class="print-btn" onclick="window.print()">طباعة / حفظ كـ PDF</button>
  </div>
  <main class="page">
    ${buildPrintableInnerMarkup(title, bodyHtml, bibliography)}
  </main>
</body>
</html>`;

  const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const safeFileName = (title.trim() || 'مسودة-بحث').replace(/[\\/:*?"<>|]/g, '-');
  a.download = `${safeFileName}-طباعة.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function exportDraftAsPlainText(
  title: string,
  bodyHtml: string,
  bibliography: string[],
): void {
  const plainBody = stripHtmlToPlainText(bodyHtml);
  const bibSection =
    bibliography.length > 0
      ? `\n\n──────────\nقائمة المصادر والمراجع:\n${bibliography.map((b, i) => `${toArabicDigits(i + 1)}. ${b}`).join('\n')}`
      : '';
  const content = `${title.trim() || 'مسودة بحث في التفسير'}\n${'═'.repeat(30)}\n\n${plainBody}${bibSection}\n`;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const safeFileName = (title.trim() || 'مسودة-بحث').replace(/[\\/:*?"<>|]/g, '-');
  a.download = `${safeFileName}.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
