import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignRight,
  Bold,
  BookOpen,
  Check,
  Copy,
  Download,
  FileText,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  LayoutTemplate,
  List,
  ListOrdered,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Printer,
  Quote,
  Redo2,
  Underline,
  Undo2,
} from 'lucide-react';
import { copyTextSafely } from '../lib/citations';
import {
  computeDraftStats,
  ensureEditorHtml,
  escapeHtml,
  exportDraftAsPdf,
  exportDraftAsPlainText,
  exportDraftAsPrintHtml,
  sanitizeEditorHtml,
  stripHtmlToPlainText,
} from '../lib/exportDraft';
import { cleanScholarlyText, toArabicDigits } from '../lib/textFormat';
import type { SavedQuote } from '../types/tafsir';

const FONT_SIZE_OPTIONS = [12, 14, 15, 16, 18, 20, 24, 28];

interface ScholarEditorProps {
  projectId: string;
  draftTitle: string;
  draftBody: string;
  quotes: SavedQuote[];
  bibliography: string[];
  onChangeDraft: (title: string, htmlBody: string) => void;
  focusMode: boolean;
  onToggleFocusMode: () => void;
}

const SCHOLAR_TEMPLATES: { id: string; label: string; html: string }[] = [
  {
    id: 'lesson',
    label: 'خطة درس تفسيري',
    html: `<h2>التمهيد ومناسبة الآيات</h2><p>اكتب مدخلاً مختصراً يربط الآيات بسياق السورة...</p><h2>النص القرآني</h2><blockquote class="ayah-block">أدرج الآية الكريمة هنا</blockquote><h2>غريب الكلمات والإعراب المهم</h2><ul><li><strong>الكلمة:</strong> معناها وتوجيهها...</li></ul><h2>المعنى الإجمالي وأقوال المفسرين</h2><p>لخّص هنا ما اتفق عليه المفسرون وما اختلفوا فيه مع التوثيق...</p><h2>الفوائد التربوية والعقدية</h2><ol><li>الفائدة الأولى...</li><li>الفائدة الثانية...</li></ol><h2>الخاتمة والتطبيق العملي</h2><p>وصية عملية موجزة يخرج بها الطالب من الدرس.</p>`,
  },
  {
    id: 'paper',
    label: 'ورقة بحثية محرّرة',
    html: `<h2>المقدمة وأهمية الموضوع</h2><p>بيان قيمة المسألة ومكانتها في علوم التفسير...</p><h2>مشكلة البحث وأهدافه</h2><ul><li>السؤال الرئيس للبحث...</li><li>أهم الأهداف المرجوة...</li></ul><h2>عرض الأقوال والأدلة</h2><p>اعرض أقوال أئمة التفسير موثقةً بأسانيدها ومصادرها...</p><h2>المناقشة والترجيح</h2><p>قارن بين الأدلة وبيّن القول الراجح مع تعليل الترجيح...</p><h2>الخاتمة وأبرز النتائج</h2><ol><li>النتيجة الأولى...</li><li>النتيجة الثانية...</li></ol>`,
  },
  {
    id: 'masala',
    label: 'تحرير مسألة تفسيرية',
    html: `<h2>تحرير محل النزاع</h2><p>حدد الآية أو اللفظ المختلف فيه وموضع الاتفاق وموضع الخلاف...</p><h2>الأقوال الواردة في الآية</h2><h3>القول الأول</h3><p>نص القول ومن قال به وأدلته...</p><h3>القول الثاني</h3><p>نص القول ومن قال به وأدلته...</p><h2>القول الراجح ووجه الترجيح</h2><p>بيان الراجح بدلالات السياق واللغة وأصول التفسير...</p>`,
  },
];

export function ScholarEditor({
  projectId,
  draftTitle,
  draftBody,
  quotes,
  bibliography,
  onChangeDraft,
  focusMode,
  onToggleFocusMode,
}: ScholarEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const templatesMenuRef = useRef<HTMLDivElement | null>(null);
  const isHydratedRef = useRef(false);
  const lastProjectIdRef = useRef<string>(projectId);
  const lastInsertedBodyRef = useRef<string>(draftBody);

  const [showTemplates, setShowTemplates] = useState(false);
  const [fontSizePx, setFontSizePx] = useState<number>(16);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  const stats = useMemo(() => computeDraftStats(draftBody), [draftBody]);

  // Hydrate contentEditable on mount, when project switches, or when external quote insertion updates draftBody
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const needsInitialHydration = !isHydratedRef.current;
    const projectChanged = lastProjectIdRef.current !== projectId;
    const externalChange = draftBody !== lastInsertedBodyRef.current;
    if (needsInitialHydration || projectChanged || externalChange) {
      el.innerHTML = ensureEditorHtml(draftBody);
      isHydratedRef.current = true;
      lastProjectIdRef.current = projectId;
      lastInsertedBodyRef.current = draftBody;
    }
  }, [projectId, draftBody]);

  // Close templates menu when clicking outside
  useEffect(() => {
    if (!showTemplates) return;
    function handleOutsideClick(e: MouseEvent) {
      if (templatesMenuRef.current && !templatesMenuRef.current.contains(e.target as Node)) {
        setShowTemplates(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showTemplates]);

  function flashStatus(msg: string) {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 2600);
  }

  function syncFromEditor() {
    const el = editorRef.current;
    if (!el) return;
    const clean = sanitizeEditorHtml(el.innerHTML);
    lastInsertedBodyRef.current = clean;
    onChangeDraft(draftTitle, clean);
  }

  function exec(command: string, value?: string) {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(command, false, value);
    syncFromEditor();
  }

  function applyFontSize(nextPx: number) {
    const clamped = Math.max(12, Math.min(36, nextPx));
    setFontSizePx(clamped);
    const el = editorRef.current;
    if (!el) return;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed && el.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      const span = document.createElement('span');
      span.style.fontSize = `${clamped}px`;
      try {
        range.surroundContents(span);
      } catch {
        const frag = range.extractContents();
        span.appendChild(frag);
        range.insertNode(span);
      }
      syncFromEditor();
    }
  }

  function insertHtmlSnippet(snippet: string) {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      document.execCommand('insertHTML', false, snippet);
    } else {
      el.innerHTML = `${el.innerHTML}${snippet}`;
    }
    syncFromEditor();
  }

  function insertSavedQuote(quote: SavedQuote) {
    const safeText = escapeHtml(cleanScholarlyText(quote.text)).replace(/\n/g, '<br>');
    const safeCitation = escapeHtml(quote.citation);
    const noteMarkup = quote.note
      ? `<p><strong>ملاحظة الباحث:</strong> ${escapeHtml(cleanScholarlyText(quote.note))}</p>`
      : '';
    const block =
      quote.kind === 'ayah'
        ? `<blockquote class="ayah-block">﴿${safeText}﴾</blockquote><p style="text-align:center;"><span style="font-size:12px;">${safeCitation}</span></p>${noteMarkup}<p></p>`
        : `<blockquote>«${safeText}»<br><span>${safeCitation}</span></blockquote>${noteMarkup}<p></p>`;
    insertHtmlSnippet(block);
    flashStatus(`أُدرج الاقتباس «${quote.title}» داخل المسودة.`);
  }

  function applyTemplate(templateHtml: string) {
    const el = editorRef.current;
    if (!el) return;
    const hasContent = stripHtmlToPlainText(el.innerHTML).length > 0;
    const nextHtml = hasContent ? `${el.innerHTML}<hr>${templateHtml}` : templateHtml;
    el.innerHTML = nextHtml;
    setShowTemplates(false);
    syncFromEditor();
    flashStatus(hasContent ? 'أُضيف القالب أسفل مسودتك الحالية.' : 'تم تحميل القالب الجاهز.');
  }

  async function handleCopyDraft() {
    const plain = stripHtmlToPlainText(draftBody);
    const bib =
      bibliography.length > 0
        ? `\n\n──────────\nقائمة المصادر والمراجع:\n${bibliography.map((b, i) => `${i + 1}. ${b}`).join('\n')}`
        : '';
    const ok = await copyTextSafely(`${draftTitle}\n\n${plain}${bib}`);
    if (ok) {
      setCopiedDraft(true);
      setTimeout(() => setCopiedDraft(false), 1800);
    }
  }

  async function handleExportPdf() {
    setExportingPdf(true);
    try {
      await exportDraftAsPdf(draftTitle, draftBody, bibliography);
      flashStatus('تم تنزيل ملف PDF بنجاح.');
    } catch {
      exportDraftAsPrintHtml(draftTitle, draftBody, bibliography);
      flashStatus('تم تنزيل صفحة جاهزة للطباعة؛ افتحها واضغط حفظ كـ PDF.');
    } finally {
      setExportingPdf(false);
    }
  }

  function handleExportPrintHtml() {
    exportDraftAsPrintHtml(draftTitle, draftBody, bibliography);
    flashStatus('تم تنزيل صفحة الطباعة الجاهزة (HTML).');
  }

  function handleExportTxt() {
    exportDraftAsPlainText(draftTitle, draftBody, bibliography);
    flashStatus('تم تنزيل النسخة النصية (.txt).');
  }

  const toolbarBtnClass =
    'inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-xs text-[#4A3525] transition-colors hover:bg-[#EFE7D8] cursor-pointer dark:text-[#DDD6C9] dark:hover:bg-[#3A3630]';

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] dark:border-[#3D3933] dark:bg-[#272522]">
        {/* Top export & utility bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DFD5C3] px-5 py-3 dark:border-[#3D3933]">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6F5D4C] dark:text-[#9F978A]">
            <span>{toArabicDigits(stats.words)} كلمة</span>
            <span>·</span>
            <span>{toArabicDigits(stats.readingMinutes)} دقيقة قراءة</span>
            <span>·</span>
            <span>حفظ تلقائي</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleFocusMode}
              title={focusMode ? 'إظهار القائمة الجانبية' : 'وضع التركيز والكتابة'}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DFD5C3] px-2.5 py-1.5 text-xs text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#DDD6C9] dark:hover:bg-[#3A3630]"
            >
              {focusMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{focusMode ? 'إنهاء التركيز' : 'وضع التركيز'}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyDraft}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DFD5C3] px-2.5 py-1.5 text-xs text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#DDD6C9] dark:hover:bg-[#3A3630]"
            >
              {copiedDraft ? <Check className="h-3.5 w-3.5 text-[#9A7638]" /> : <Copy className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{copiedDraft ? 'تم النسخ' : 'نسخ النص'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportTxt}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DFD5C3] px-2.5 py-1.5 text-xs text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#DDD6C9] dark:hover:bg-[#3A3630]"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>TXT</span>
            </button>

            <button
              type="button"
              onClick={handleExportPrintHtml}
              className="inline-flex items-center gap-1 rounded-lg border border-[#DFD5C3] px-2.5 py-1.5 text-xs text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#DDD6C9] dark:hover:bg-[#3A3630]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>صفحة طباعة</span>
            </button>

            <button
              type="button"
              disabled={exportingPdf}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4A3525] px-3.5 py-1.5 text-xs font-medium text-[#FBF8F2] hover:opacity-90 disabled:opacity-60 cursor-pointer dark:bg-[#A88F68] dark:text-[#1F1E1C]"
            >
              {exportingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{exportingPdf ? 'جارٍ التصدير...' : 'تنزيل PDF'}</span>
            </button>
          </div>
        </div>

        {/* Rich formatting toolbar */}
        <div className="flex flex-wrap items-center gap-1 border-b border-[#DFD5C3] bg-[#F6F1E7] px-4 py-2 dark:border-[#3D3933] dark:bg-[#2F2C28]">
          {/* Undo / Redo */}
          <button type="button" title="تراجع" onClick={() => exec('undo')} className={toolbarBtnClass}>
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button type="button" title="إعادة" onClick={() => exec('redo')} className={toolbarBtnClass}>
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          <span className="mx-1 h-4 w-px bg-[#DFD5C3] dark:bg-[#3D3933]" />

          {/* Headings / Paragraph */}
          <button
            type="button"
            title="عنوان رئيسي"
            onClick={() => exec('formatBlock', 'h2')}
            className={toolbarBtnClass}
          >
            <Heading2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="عنوان فرعي"
            onClick={() => exec('formatBlock', 'h3')}
            className={toolbarBtnClass}
          >
            <Heading3 className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="فقرة عادية"
            onClick={() => exec('formatBlock', 'p')}
            className={toolbarBtnClass}
          >
            <span className="font-medium">فقرة</span>
          </button>

          <span className="mx-1 h-4 w-px bg-[#DFD5C3] dark:bg-[#3D3933]" />

          {/* Font size selector + grow/shrink */}
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              title="تصغير الخط"
              onClick={() => applyFontSize(fontSizePx - 2)}
              className={`${toolbarBtnClass} px-1.5 font-semibold`}
            >
              أ-
            </button>
            <select
              aria-label="حجم الخط"
              value={fontSizePx}
              onChange={(e) => applyFontSize(Number(e.target.value))}
              className="h-8 rounded-md border border-[#DFD5C3] bg-[#FBF8F2] px-2 text-xs text-[#2B2017] focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#272522] dark:text-[#DDD6C9]"
            >
              {FONT_SIZE_OPTIONS.map((sz) => (
                <option key={sz} value={sz}>
                  {toArabicDigits(sz)}
                </option>
              ))}
            </select>
            <button
              type="button"
              title="تكبير الخط"
              onClick={() => applyFontSize(fontSizePx + 2)}
              className={`${toolbarBtnClass} px-1.5 font-semibold`}
            >
              أ+
            </button>
          </div>

          <span className="mx-1 h-4 w-px bg-[#DFD5C3] dark:bg-[#3D3933]" />

          {/* Inline styles */}
          <button type="button" title="عريض" onClick={() => exec('bold')} className={toolbarBtnClass}>
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button type="button" title="مائل" onClick={() => exec('italic')} className={toolbarBtnClass}>
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button type="button" title="تسطير" onClick={() => exec('underline')} className={toolbarBtnClass}>
            <Underline className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="تظليل هادئ"
            onClick={() => {
              const sel = window.getSelection();
              const selectedText = sel?.toString().trim();
              if (selectedText) {
                insertHtmlSnippet(`<mark>${escapeHtml(selectedText)}</mark>`);
              } else {
                insertHtmlSnippet('<mark>نص مظلل</mark> ');
              }
            }}
            className={toolbarBtnClass}
          >
            <Highlighter className="h-3.5 w-3.5" />
          </button>

          <span className="mx-1 h-4 w-px bg-[#DFD5C3] dark:bg-[#3D3933]" />

          {/* Lists & alignment */}
          <button
            type="button"
            title="قائمة نقطية"
            onClick={() => exec('insertUnorderedList')}
            className={toolbarBtnClass}
          >
            <List className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="قائمة مرقمة"
            onClick={() => exec('insertOrderedList')}
            className={toolbarBtnClass}
          >
            <ListOrdered className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="محاذاة لليمين"
            onClick={() => exec('justifyRight')}
            className={toolbarBtnClass}
          >
            <AlignRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="توسيط"
            onClick={() => exec('justifyCenter')}
            className={toolbarBtnClass}
          >
            <AlignCenter className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="ضبط النص"
            onClick={() => exec('justifyFull')}
            className={toolbarBtnClass}
          >
            <AlignJustify className="h-3.5 w-3.5" />
          </button>

          <span className="mx-1 h-4 w-px bg-[#DFD5C3] dark:bg-[#3D3933]" />

          {/* Scholarly blocks */}
          <button
            type="button"
            title="إدراج قالب آية قرآنية بخط أميري"
            onClick={() =>
              insertHtmlSnippet('<blockquote class="ayah-block">﴿اكتب الآية الكريمة هنا﴾</blockquote><p></p>')
            }
            className={`${toolbarBtnClass} gap-1`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">آية</span>
          </button>
          <button
            type="button"
            title="إدراج مربع اقتباس"
            onClick={() =>
              insertHtmlSnippet('<blockquote>«اكتب نص الاقتباس هنا» (المصدر)</blockquote><p></p>')
            }
            className={`${toolbarBtnClass} gap-1`}
          >
            <Quote className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">اقتباس</span>
          </button>
          <button
            type="button"
            title="إدراج فاصل"
            onClick={() => insertHtmlSnippet('<hr><p></p>')}
            className={toolbarBtnClass}
          >
            <Minus className="h-3.5 w-3.5" />
          </button>

          <div ref={templatesMenuRef} className="relative mr-auto">
            <button
              type="button"
              onClick={() => setShowTemplates((v) => !v)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#DFD5C3] bg-[#FBF8F2] px-2.5 text-xs font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:bg-[#272522] dark:text-[#C5AE8A] dark:hover:bg-[#3A3630]"
            >
              <LayoutTemplate className="h-3.5 w-3.5" />
              <span>قوالب جاهزة</span>
            </button>
            {showTemplates && (
              <div className="absolute left-0 top-9 z-20 w-56 rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-1.5 shadow-sm dark:border-[#3D3933] dark:bg-[#272522]">
                {SCHOLAR_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl.html)}
                    className="w-full rounded-lg px-3 py-2 text-right text-xs text-[#2B2017] hover:bg-[#EFE7D8] cursor-pointer dark:text-[#DDD6C9] dark:hover:bg-[#3A3630]"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Status notice */}
        {statusMessage && (
          <div className="border-b border-[#DFD5C3] bg-[#EFE7D8]/70 px-5 py-2 text-xs text-[#4A3525] dark:border-[#3D3933] dark:bg-[#2F2C28] dark:text-[#C5AE8A]">
            {statusMessage}
          </div>
        )}

        {/* Document title & rich writing sheet */}
        <div className="mx-auto max-w-4xl px-6 py-8 sm:px-10">
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => onChangeDraft(e.target.value, draftBody)}
            placeholder="عنوان البحث أو خطة الدرس..."
            className="w-full border-b border-[#DFD5C3] bg-transparent pb-3 font-quran text-3xl font-bold text-[#2B2017] placeholder:text-[#6F5D4C]/50 focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:text-[#DDD6C9] dark:placeholder:text-[#9F978A]/50"
          />

          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            onInput={syncFromEditor}
            onBlur={syncFromEditor}
            onPaste={(e) => {
              e.preventDefault();
              const plain = e.clipboardData.getData('text/plain');
              if (plain) {
                document.execCommand('insertText', false, plain);
                syncFromEditor();
              }
            }}
            data-placeholder="ابدأ كتابة بحثك أو خطة درسك هنا... أو اختر «قوالب جاهزة» من شريط الأدوات، أو أدرج اقتباساتك المحفوظة أدناه بضغطة واحدة."
            style={{ fontSize: `${fontSizePx}px` }}
            className="scholar-editor mt-6 min-h-[420px] leading-[2.05] text-[#2B2017] focus:outline-none dark:text-[#DDD6C9]"
          />

          {/* Quick insert quotes bar */}
          {quotes.length > 0 && (
            <div className="mt-8 space-y-2 border-t border-[#DFD5C3] pt-5 dark:border-[#3D3933]">
              <div className="text-xs font-medium text-[#6F5D4C] dark:text-[#9F978A]">
                إدراج مباشر من اقتباسات المشروع المحفوظة:
              </div>
              <div className="flex flex-wrap gap-2">
                {quotes.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => insertSavedQuote(q)}
                    className="rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-3 py-1.5 text-xs text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:bg-[#2F2C28] dark:text-[#C5AE8A] dark:hover:bg-[#3A3630]"
                  >
                    + {q.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Auto Bibliography */}
          {bibliography.length > 0 && (
            <div className="mt-8 space-y-2 border-t border-[#DFD5C3] pt-5 dark:border-[#3D3933]">
              <h3 className="font-quran text-xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                قائمة المصادر والمراجع (توليد تلقائي)
              </h3>
              <div className="space-y-1 text-xs leading-[1.9] text-[#6F5D4C] dark:text-[#9F978A]">
                {bibliography.map((ref, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-right">
                    <span className="shrink-0 font-semibold text-[#9A7638] dark:text-[#C5AE8A]">
                      {toArabicDigits(idx + 1)}.
                    </span>
                    <span>{ref}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <p className="text-center text-[11px] leading-relaxed text-[#6F5D4C] dark:text-[#9F978A]">
        يتم تنزيل ملف <strong>PDF</strong> مباشرةً دون الاعتماد على نافذة الطباعة المحظورة داخل
        المعاينة، كما يمكنك تنزيل <strong>صفحة طباعة (HTML)</strong> لفتحها في متصفحك وطباعتها
        بنصوص قابلة للنسخ والبحث.
      </p>
    </div>
  );
}
