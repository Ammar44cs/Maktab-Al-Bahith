import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  FilePlus2,
  FolderPlus,
  Trash2,
  Upload,
} from 'lucide-react';
import { copyTextSafely, QUOTE_KIND_LABELS } from '../lib/citations';
import { escapeHtml } from '../lib/exportDraft';
import { cleanScholarlyText } from '../lib/textFormat';
import type { ResearchProject, SavedQuote } from '../types/tafsir';
import { ScholarEditor } from './ScholarEditor';

interface ProjectsWorkspaceViewProps {
  projects: ResearchProject[];
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onCreateProject: (name: string, description?: string) => ResearchProject;
  onUpdateProjectMeta: (id: string, name: string, description: string) => void;
  onDeleteProject: (id: string) => void;
  onUpdateQuoteNote: (projectId: string, quoteId: string, note: string) => void;
  onDeleteQuote: (projectId: string, quoteId: string) => void;
  onUpdateDraft: (projectId: string, title: string, body: string) => void;
  onExportBackup: () => string;
  onImportBackup: (rawJson: string) => number;
  onJumpToAyah: (surah: number, ayah: number) => void;
}

export function ProjectsWorkspaceView({
  projects,
  activeProjectId,
  onSelectProject,
  onCreateProject,
  onUpdateProjectMeta,
  onDeleteProject,
  onUpdateQuoteNote,
  onDeleteQuote,
  onUpdateDraft,
  onExportBackup,
  onImportBackup,
  onJumpToAyah,
}: ProjectsWorkspaceViewProps) {
  const [newProjectName, setNewProjectName] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const [workspaceMode, setWorkspaceMode] = useState<'quotes' | 'draft'>('draft');
  const [focusMode, setFocusMode] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId],
  );

  // Build unique bibliography list from saved quotes in active project
  const bibliography = useMemo(() => {
    if (!activeProject) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const q of activeProject.quotes) {
      const clean = q.citation.trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        list.push(clean);
      }
    }
    return list;
  }, [activeProject]);

  function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newProjectName.trim()) return;
    onCreateProject(newProjectName.trim());
    setNewProjectName('');
    setShowNewForm(false);
  }

  function handleInsertQuoteIntoDraft(quote: SavedQuote) {
    if (!activeProject) return;
    const safeText = escapeHtml(cleanScholarlyText(quote.text)).replace(/\n/g, '<br>');
    const safeCitation = escapeHtml(quote.citation);
    const noteMarkup = quote.note
      ? `<p><strong>ملاحظة الباحث:</strong> ${escapeHtml(cleanScholarlyText(quote.note))}</p>`
      : '';
    const block =
      quote.kind === 'ayah'
        ? `<blockquote class="ayah-block">﴿${safeText}﴾</blockquote><p style="text-align:center;"><span style="font-size:12px;">${safeCitation}</span></p>${noteMarkup}<p></p>`
        : `<blockquote>«${safeText}»<br><span>${safeCitation}</span></blockquote>${noteMarkup}<p></p>`;
    onUpdateDraft(activeProject.id, activeProject.draftTitle, `${activeProject.draftBody}${block}`);
    setWorkspaceMode('draft');
  }

  async function handleCopySingleQuote(quote: SavedQuote) {
    const cleanText = cleanScholarlyText(quote.text);
    const ok = await copyTextSafely(`«${cleanText}»\n${quote.citation}`);
    if (ok) {
      setCopiedKey(quote.id);
      setTimeout(() => setCopiedKey(null), 1800);
    }
  }

  function handleDownloadBackup() {
    const json = onExportBackup();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tafsir-research-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setBackupFeedback('تم تنزيل النسخة الاحتياطية بنجاح.');
    setTimeout(() => setBackupFeedback(null), 3000);
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const count = onImportBackup(String(reader.result ?? ''));
        setBackupFeedback(`تم استيراد ${count} مشروع بنجاح.`);
      } catch (err) {
        setBackupFeedback(err instanceof Error ? err.message : 'تعذر قراءة ملف النسخة الاحتياطية.');
      } finally {
        e.target.value = '';
        setTimeout(() => setBackupFeedback(null), 3500);
      }
    };
    reader.readAsText(file);
  }

  if (!activeProject) return null;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Projects Sidebar */}
      {!focusMode && (
        <aside className="space-y-4 lg:col-span-3 print:hidden">
          <div className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-4 dark:border-[#3D3933] dark:bg-[#272522]">
            <div className="flex items-center justify-between border-b border-[#DFD5C3] pb-3 dark:border-[#3D3933]">
              <h2 className="font-quran text-lg font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                مشاريع البحث
              </h2>
              <button
                type="button"
                onClick={() => setShowNewForm((v) => !v)}
                aria-label="مشروع جديد"
                className="rounded-md border border-[#DFD5C3] p-1.5 text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A]"
              >
                <FolderPlus className="h-4 w-4" />
              </button>
            </div>

            {showNewForm && (
              <form
                onSubmit={handleCreateSubmit}
                className="mt-3 space-y-2 border-b border-[#DFD5C3] pb-3 dark:border-[#3D3933]"
              >
                <input
                  type="text"
                  required
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="اسم المشروع الجديد..."
                  className="w-full rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-3 py-2 text-xs text-[#2B2017] focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
                />
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#4A3525] py-1.5 text-xs font-medium text-[#FBF8F2] cursor-pointer dark:bg-[#A88F68] dark:text-[#1F1E1C]"
                >
                  إنشاء المشروع
                </button>
              </form>
            )}

            <div className="mt-3 space-y-1.5">
              {projects.map((p) => {
                const isSelected = p.id === activeProject.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectProject(p.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-right text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#EFE7D8] font-semibold text-[#2B2017] dark:bg-[#2F2C28] dark:text-[#C5AE8A]'
                        : 'text-[#6F5D4C] hover:bg-[#F6F1E7] dark:text-[#9F978A] dark:hover:bg-[#1F1E1C]'
                    }`}
                  >
                    <span className="truncate">{p.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Local Backup Export / Import */}
            <div className="mt-5 space-y-2 border-t border-[#DFD5C3] pt-4 dark:border-[#3D3933]">
              <p className="text-[11px] leading-relaxed text-[#6F5D4C] dark:text-[#9F978A]">
                تُحفظ مشاريعك محلياً على جهازك. صدّر نسخة احتياطية عند الحاجة.
              </p>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DFD5C3] px-3 py-2 text-xs text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>تصدير نسخة احتياطية</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DFD5C3] px-3 py-2 text-xs text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>استيراد نسخة احتياطية</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </div>
              {backupFeedback && (
                <p className="text-[11px] text-[#9A7638] dark:text-[#C5AE8A]">{backupFeedback}</p>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Main Workspace Area */}
      <section className={`space-y-5 ${focusMode ? 'lg:col-span-12' : 'lg:col-span-9'}`}>
        {/* Project Header */}
        <div className="rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-5 dark:border-[#3D3933] dark:bg-[#272522] print:hidden">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex-1 space-y-2">
              <input
                type="text"
                value={activeProject.name}
                onChange={(e) =>
                  onUpdateProjectMeta(activeProject.id, e.target.value, activeProject.description)
                }
                aria-label="اسم المشروع"
                className="w-full bg-transparent font-quran text-2xl font-bold text-[#2B2017] focus:outline-none dark:text-[#DDD6C9]"
              />
              <input
                type="text"
                value={activeProject.description}
                onChange={(e) =>
                  onUpdateProjectMeta(activeProject.id, activeProject.name, e.target.value)
                }
                placeholder="أضف وصفاً مختصراً لموضوع البحث أو خطة الدرس..."
                aria-label="وصف المشروع"
                className="w-full bg-transparent text-xs text-[#6F5D4C] placeholder:text-[#6F5D4C]/60 focus:outline-none dark:text-[#9F978A]"
              />
            </div>
            {projects.length > 1 && (
              confirmDeleteId === activeProject.id ? (
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-[#6F5D4C] dark:text-[#9F978A]">تأكيد الحذف؟</span>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteProject(activeProject.id);
                      setConfirmDeleteId(null);
                    }}
                    className="rounded-md bg-rose-700 px-2.5 py-1 text-white hover:bg-rose-800 cursor-pointer"
                  >
                    نعم، احذف
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="rounded-md border border-[#DFD5C3] px-2.5 py-1 text-[#6F5D4C] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#9F978A]"
                  >
                    إلغاء
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(activeProject.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs text-rose-700 hover:bg-rose-50 cursor-pointer dark:border-rose-900/50 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>حذف المشروع</span>
                </button>
              )
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#DFD5C3] pt-3 dark:border-[#3D3933]">
            <button
              type="button"
              onClick={() => setWorkspaceMode('draft')}
              className={`rounded-lg px-4 py-2 text-xs font-medium cursor-pointer ${
                workspaceMode === 'draft'
                  ? 'bg-[#4A3525] text-[#FBF8F2] dark:bg-[#A88F68] dark:text-[#1F1E1C]'
                  : 'text-[#6F5D4C] hover:bg-[#EFE7D8] dark:text-[#9F978A] dark:hover:bg-[#3A3630]'
              }`}
            >
              محرر البحث وخطة الدرس
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode('quotes')}
              className={`rounded-lg px-4 py-2 text-xs font-medium cursor-pointer ${
                workspaceMode === 'quotes'
                  ? 'bg-[#4A3525] text-[#FBF8F2] dark:bg-[#A88F68] dark:text-[#1F1E1C]'
                  : 'text-[#6F5D4C] hover:bg-[#EFE7D8] dark:text-[#9F978A] dark:hover:bg-[#3A3630]'
              }`}
            >
              الاقتباسات والملاحظات
            </button>
          </div>
        </div>

        {/* Rich Draft Editor Mode */}
        {workspaceMode === 'draft' && (
          <ScholarEditor
            projectId={activeProject.id}
            draftTitle={activeProject.draftTitle}
            draftBody={activeProject.draftBody}
            quotes={activeProject.quotes}
            bibliography={bibliography}
            onChangeDraft={(title, htmlBody) => onUpdateDraft(activeProject.id, title, htmlBody)}
            focusMode={focusMode}
            onToggleFocusMode={() => setFocusMode((v) => !v)}
          />
        )}

        {/* Quotes Mode */}
        {workspaceMode === 'quotes' && (
          <div className="space-y-4">
            {activeProject.quotes.length === 0 ? (
              <div className="space-y-2 rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-10 text-center dark:border-[#3D3933] dark:bg-[#272522]">
                <p className="font-quran text-xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                  لا توجد اقتباسات محفوظة في هذا المشروع بعد
                </p>
                <p className="text-xs text-[#6F5D4C] dark:text-[#9F978A]">
                  من «المقارنة» أو «الاستقراء» أو «الأدوات»، اضغط «حفظ في مشروع» على أي آية أو
                  تفسير أو فائدة لحفظها هنا مع توثيقها.
                </p>
              </div>
            ) : (
              activeProject.quotes.map((quote) => {
                const isEditing = editingNoteId === quote.id;
                const displayQuoteText = cleanScholarlyText(quote.text);
                return (
                  <article
                    key={quote.id}
                    className="space-y-3 rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-5 dark:border-[#3D3933] dark:bg-[#272522]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#DFD5C3] pb-2.5 dark:border-[#3D3933]">
                      <div>
                        <div className="text-xs font-semibold text-[#9A7638] dark:text-[#C5AE8A]">
                          {QUOTE_KIND_LABELS[quote.kind] ?? 'اقتباس'} · {quote.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#6F5D4C] dark:text-[#9F978A]">
                          {quote.citation}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => handleInsertQuoteIntoDraft(quote)}
                          className="inline-flex items-center gap-1 rounded-md bg-[#EFE7D8] px-2.5 py-1 font-medium text-[#4A3525] hover:bg-[#DFD5C3] cursor-pointer dark:bg-[#2F2C28] dark:text-[#C5AE8A]"
                        >
                          <FilePlus2 className="h-3 w-3" />
                          <span>إدراج بالمسودة</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopySingleQuote(quote)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] px-2.5 py-1 text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A]"
                        >
                          {copiedKey === quote.id ? (
                            <Check className="h-3 w-3 text-[#9A7638]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>نسخ</span>
                        </button>
                        {quote.surah && quote.ayah && (
                          <button
                            type="button"
                            onClick={() => onJumpToAyah(quote.surah!, quote.ayah!)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] px-2.5 py-1 text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A]"
                          >
                            <span>للآية</span>
                            <ArrowLeft className="h-3 w-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteQuote(activeProject.id, quote.id)}
                          aria-label="حذف الاقتباس"
                          className="rounded-md border border-[#DFD5C3] p-1 text-rose-700 hover:bg-rose-50 cursor-pointer dark:border-[#3D3933] dark:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <p
                      dir="auto"
                      className={`whitespace-pre-line leading-[1.95] text-[#2B2017] dark:text-[#DDD6C9] ${
                        quote.kind === 'ayah' ? 'font-quran text-2xl' : 'text-sm'
                      }`}
                    >
                      {displayQuoteText}
                    </p>

                    {/* Note section */}
                    <div className="rounded-lg bg-[#F6F1E7] p-3 text-xs dark:bg-[#1F1E1C]">
                      {isEditing ? (
                        <div className="space-y-2">
                          <textarea
                            rows={2}
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            placeholder="اكتب ملاحظتك العلمية..."
                            className="w-full resize-none rounded-md border border-[#DFD5C3] bg-white p-2 text-xs text-[#2B2017] focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#272522] dark:text-[#DDD6C9]"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingNoteId(null)}
                              className="text-[#6F5D4C] hover:underline cursor-pointer"
                            >
                              إلغاء
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateQuoteNote(activeProject.id, quote.id, noteDraft);
                                setEditingNoteId(null);
                              }}
                              className="rounded bg-[#4A3525] px-3 py-1 text-[#FBF8F2] cursor-pointer dark:bg-[#A88F68] dark:text-[#1F1E1C]"
                            >
                              حفظ الملاحظة
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-[#6F5D4C] dark:text-[#9F978A]">
                            {quote.note ? (
                              <>
                                <strong className="text-[#4A3525] dark:text-[#C5AE8A]">
                                  ملاحظتك:{' '}
                                </strong>
                                {quote.note}
                              </>
                            ) : (
                              'لا توجد ملاحظة مضافة لهذا الاقتباس.'
                            )}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNoteId(quote.id);
                              setNoteDraft(quote.note);
                            }}
                            className="shrink-0 font-medium text-[#9A7638] hover:underline cursor-pointer dark:text-[#C5AE8A]"
                          >
                            {quote.note ? 'تعديل' : 'إضافة ملاحظة'}
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}
      </section>
    </div>
  );
}
