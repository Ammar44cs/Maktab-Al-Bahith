import { useCallback, useEffect, useState } from 'react';
import type { PendingQuoteDraft, ResearchProject, SavedQuote } from '../types/tafsir';

const PROJECTS_STORAGE_KEY = 'tafsir_researcher_projects_v1';
const ACTIVE_PROJECT_KEY = 'tafsir_researcher_active_project_v1';

function createDefaultProject(): ResearchProject {
  return {
    id: 'proj-default',
    name: 'بحثي الأول في التفسير',
    description: 'مجلد افتراضي لحفظ الاقتباسات والملاحظات ومسودة البحث الأولى.',
    draftTitle: 'مسودة بحث / خطة درس',
    draftBody: '',
    quotes: [],
    updatedAt: new Date().toISOString(),
  };
}

function loadInitialProjects(): ResearchProject[] {
  if (typeof window === 'undefined') return [createDefaultProject()];
  try {
    const raw = window.localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) return [createDefaultProject()];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as ResearchProject[];
    }
  } catch {
    // Fallback to default
  }
  return [createDefaultProject()];
}

export function useResearchStore() {
  const [projects, setProjects] = useState<ResearchProject[]>(loadInitialProjects);
  const [activeProjectId, setActiveProjectId] = useState<string>(() => {
    if (typeof window === 'undefined') return 'proj-default';
    return window.localStorage.getItem(ACTIVE_PROJECT_KEY) ?? 'proj-default';
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
    } catch {
      // Ignore quota errors
    }
  }, [projects]);

  useEffect(() => {
    if (projects.some((p) => p.id === activeProjectId)) {
      window.localStorage.setItem(ACTIVE_PROJECT_KEY, activeProjectId);
    } else if (projects[0]) {
      setActiveProjectId(projects[0].id);
    }
  }, [activeProjectId, projects]);

  const addProject = useCallback((name: string, description = ''): ResearchProject => {
    const next: ResearchProject = {
      id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      description: description.trim(),
      draftTitle: name.trim(),
      draftBody: '',
      quotes: [],
      updatedAt: new Date().toISOString(),
    };
    setProjects((prev) => [next, ...prev]);
    setActiveProjectId(next.id);
    return next;
  }, []);

  const updateProjectMeta = useCallback((projectId: string, name: string, description: string) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? { ...p, name: name.trim() || p.name, description: description.trim(), updatedAt: new Date().toISOString() }
          : p,
      ),
    );
  }, []);

  const deleteProject = useCallback((projectId: string) => {
    setProjects((prev) => {
      const remaining = prev.filter((p) => p.id !== projectId);
      return remaining.length > 0 ? remaining : [createDefaultProject()];
    });
  }, []);

  const addQuoteToProject = useCallback(
    (projectId: string, draft: PendingQuoteDraft, note = ''): SavedQuote => {
      const newQuote: SavedQuote = {
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ...draft,
        note: note.trim(),
        savedAt: new Date().toISOString(),
      };
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                quotes: [newQuote, ...p.quotes],
                updatedAt: new Date().toISOString(),
              }
            : p,
        ),
      );
      setActiveProjectId(projectId);
      return newQuote;
    },
    [],
  );

  const updateQuoteNote = useCallback((projectId: string, quoteId: string, note: string) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? {
              ...p,
              quotes: p.quotes.map((q) => (q.id === quoteId ? { ...q, note } : q)),
              updatedAt: new Date().toISOString(),
            }
          : p,
      ),
    );
  }, []);

  const deleteQuote = useCallback((projectId: string, quoteId: string) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? {
              ...p,
              quotes: p.quotes.filter((q) => q.id !== quoteId),
              updatedAt: new Date().toISOString(),
            }
          : p,
      ),
    );
  }, []);

  const updateDraft = useCallback((projectId: string, draftTitle: string, draftBody: string) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? { ...p, draftTitle, draftBody, updatedAt: new Date().toISOString() }
          : p,
      ),
    );
  }, []);

  const exportBackupJson = useCallback(() => {
    return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), projects }, null, 2);
  }, [projects]);

  const importBackupJson = useCallback((rawJson: string): number => {
    const parsed = JSON.parse(rawJson) as { projects?: ResearchProject[] } | ResearchProject[];
    const incoming = Array.isArray(parsed) ? parsed : parsed?.projects;
    if (!Array.isArray(incoming) || incoming.length === 0) {
      throw new Error('ملف النسخة الاحتياطية لا يحتوي على مشاريع صالحة');
    }
    setProjects((prev) => {
      const existingIds = new Set(prev.map((p) => p.id));
      const merged = [...prev];
      for (const proj of incoming) {
        if (proj && typeof proj.name === 'string') {
          const safeProj: ResearchProject = {
            ...proj,
            id: existingIds.has(proj.id) ? `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` : proj.id,
            quotes: Array.isArray(proj.quotes) ? proj.quotes : [],
            draftTitle: typeof proj.draftTitle === 'string' ? proj.draftTitle : proj.name,
            draftBody: typeof proj.draftBody === 'string' ? proj.draftBody : '',
            updatedAt: proj.updatedAt || new Date().toISOString(),
          };
          merged.unshift(safeProj);
        }
      }
      return merged;
    });
    return incoming.length;
  }, []);

  const totalQuotesCount = projects.reduce((sum, p) => sum + p.quotes.length, 0);

  return {
    projects,
    activeProjectId,
    setActiveProjectId,
    totalQuotesCount,
    addProject,
    updateProjectMeta,
    deleteProject,
    addQuoteToProject,
    updateQuoteNote,
    deleteQuote,
    updateDraft,
    exportBackupJson,
    importBackupJson,
  };
}
