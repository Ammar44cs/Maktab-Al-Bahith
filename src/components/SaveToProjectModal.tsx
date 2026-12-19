import { useEffect, useState } from 'react';
import { BookmarkPlus, FolderPlus, X } from 'lucide-react';
import { QUOTE_KIND_LABELS } from '../lib/citations';
import { cleanScholarlyText } from '../lib/textFormat';
import type { PendingQuoteDraft, ResearchProject } from '../types/tafsir';

interface SaveToProjectModalProps {
  pendingQuote: PendingQuoteDraft | null;
  projects: ResearchProject[];
  activeProjectId: string;
  onClose: () => void;
  onCreateProject: (name: string) => ResearchProject;
  onConfirmSave: (projectId: string, draft: PendingQuoteDraft, note: string) => void;
}

export function SaveToProjectModal({
  pendingQuote,
  projects,
  activeProjectId,
  onClose,
  onCreateProject,
  onConfirmSave,
}: SaveToProjectModalProps) {
  const [selectedProjectId, setSelectedProjectId] = useState(activeProjectId);
  const [note, setNote] = useState('');
  const [showNewProject, setShowNewProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');

  useEffect(() => {
    if (pendingQuote) {
      setSelectedProjectId(activeProjectId);
      setNote('');
      setShowNewProject(false);
      setNewProjectName('');
    }
  }, [pendingQuote, activeProjectId]);

  useEffect(() => {
    if (!pendingQuote) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [pendingQuote, onClose]);

  if (!pendingQuote) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingQuote) return;
    let targetId = selectedProjectId;
    if (showNewProject && newProjectName.trim()) {
      const created = onCreateProject(newProjectName.trim());
      targetId = created.id;
    }
    if (!targetId && projects[0]) {
      targetId = projects[0].id;
    }
    onConfirmSave(targetId, pendingQuote, note);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-quote-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-6 dark:border-[#3D3933] dark:bg-[#272522]">
        <div className="flex items-start justify-between gap-4 border-b border-[#DFD5C3] pb-4 dark:border-[#3D3933]">
          <div>
            <h2
              id="save-quote-title"
              className="font-quran text-xl font-bold text-[#2B2017] dark:text-[#DDD6C9]"
            >
              حفظ الاقتباس في مشروع
            </h2>
            <p className="mt-0.5 text-xs text-[#6F5D4C] dark:text-[#9F978A]">
              {QUOTE_KIND_LABELS[pendingQuote.kind] ?? 'اقتباس'} · {pendingQuote.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-lg p-1.5 text-[#6F5D4C] hover:bg-[#EFE7D8] dark:text-[#9F978A] dark:hover:bg-[#3A3630] cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Quote preview */}
          <div className="rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] p-3.5 dark:border-[#3D3933] dark:bg-[#1F1E1C]">
            <p className="max-h-32 overflow-y-auto whitespace-pre-line text-sm leading-relaxed text-[#2B2017] dark:text-[#DDD6C9]">
              {cleanScholarlyText(pendingQuote.text)}
            </p>
            <p className="mt-2 border-t border-[#DFD5C3] pt-2 text-xs text-[#9A7638] dark:border-[#3D3933] dark:text-[#C5AE8A]">
              الحاشية المعتمدة: {pendingQuote.citation}
            </p>
          </div>

          {/* Project selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="quote-project-select"
                className="text-xs font-medium text-[#2B2017] dark:text-[#DDD6C9]"
              >
                المشروع المستهدف
              </label>
              <button
                type="button"
                onClick={() => setShowNewProject((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#9A7638] hover:underline cursor-pointer dark:text-[#C5AE8A]"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                <span>{showNewProject ? 'اختيار مشروع حالي' : 'مشروع جديد'}</span>
              </button>
            </div>

            {showNewProject ? (
              <input
                type="text"
                required
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder="مثال: بحث سورة العصر أو خطة درس الفاتحة"
                className="w-full rounded-lg border border-[#DFD5C3] bg-white px-3.5 py-2.5 text-sm text-[#2B2017] placeholder:text-[#6F5D4C]/60 focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
              />
            ) : (
              <select
                id="quote-project-select"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full rounded-lg border border-[#DFD5C3] bg-white px-3.5 py-2.5 text-sm text-[#2B2017] focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.quotes.length})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Note input */}
          <div className="space-y-1.5">
            <label
              htmlFor="quote-note-input"
              className="text-xs font-medium text-[#2B2017] dark:text-[#DDD6C9]"
            >
              ملاحظة الباحث (اختياري)
            </label>
            <textarea
              id="quote-note-input"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="سجّل وجه الاستدلال أو تعليقك العلمي على هذا الشاهد..."
              className="w-full resize-none rounded-lg border border-[#DFD5C3] bg-white px-3.5 py-2.5 text-sm text-[#2B2017] placeholder:text-[#6F5D4C]/60 focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#DFD5C3] px-4 py-2 text-sm text-[#6F5D4C] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:text-[#9F978A] dark:hover:bg-[#3A3630]"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4A3525] px-5 py-2 text-sm font-medium text-[#FBF8F2] transition-opacity hover:opacity-90 cursor-pointer dark:bg-[#A88F68] dark:text-[#1F1E1C]"
            >
              <BookmarkPlus className="h-4 w-4" />
              <span>حفظ الاقتباس</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
