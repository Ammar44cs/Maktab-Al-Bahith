import { useCallback, useEffect, useState } from 'react';
import { AiResearcherView } from './components/AiResearcherView';
import { CompareWorkbenchView } from './components/CompareWorkbenchView';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { McpSettingsModal } from './components/McpSettingsModal';
import { ProjectsWorkspaceView } from './components/ProjectsWorkspaceView';
import { ResearchSearchView } from './components/ResearchSearchView';
import { SaveToProjectModal } from './components/SaveToProjectModal';
import { ScholarToolsView, type ScholarToolSubTab } from './components/ScholarToolsView';
import { TopBar } from './components/TopBar';
import { useResearchStore } from './hooks/useResearchStore';
import { useTheme } from './hooks/useTheme';
import { fetchJson } from './lib/api';
import type {
  ChatMessage,
  McpStatusResponse,
  PendingQuoteDraft,
  QuranOverviewData,
  SurahMeta,
  TafsirSourceMeta,
  WorkspaceTab,
} from './types/tafsir';

const CHAT_STORAGE_KEY = 'tafsir_researcher_chat_v1';

function loadInitialChatMessages(): ChatMessage[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ChatMessage[]) : [];
  } catch {
    return [];
  }
}

interface ListAllSourcesResponse {
  tafsir_sources?: TafsirSourceMeta[];
  science_sources?: TafsirSourceMeta[];
  items?: TafsirSourceMeta[];
}

export function App() {
  const { theme, toggleTheme } = useTheme();
  const researchStore = useResearchStore();

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('home');
  const [scholarSubTab, setScholarSubTab] = useState<ScholarToolSubTab>('fawaed');
  const [status, setStatus] = useState<McpStatusResponse | null>(null);
  const [isReconnecting, setIsReconnecting] = useState(false);

  const [surahs, setSurahs] = useState<SurahMeta[]>([]);
  const [tafsirSources, setTafsirSources] = useState<TafsirSourceMeta[]>([]);
  const [scienceSources, setScienceSources] = useState<TafsirSourceMeta[]>([]);
  const [quranOverview, setQuranOverview] = useState<QuranOverviewData | null>(null);

  const [initialCompareSelection, setInitialCompareSelection] = useState<{
    surah: number;
    ayah: number;
  } | null>(null);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(loadInitialChatMessages);
  const [pendingQuote, setPendingQuote] = useState<PendingQuoteDraft | null>(null);
  const [isMcpModalOpen, setIsMcpModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chatMessages));
    } catch {
      // Ignore storage quota errors
    }
  }, [chatMessages]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2600);
  }, []);

  const loadMetadata = useCallback(async () => {
    const [statusRes, surahsRes, allSourcesRes, overviewRes] = await Promise.allSettled([
      fetchJson<McpStatusResponse>('/api/mcp/status'),
      fetchJson<{ ok: boolean; data?: SurahMeta[] }>('/api/mcp/resource?uri=quran://surahs'),
      fetchJson<{ result: ListAllSourcesResponse }>('/api/mcp/tool', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'list_all_sources', args: {} }),
      }),
      fetchJson<{ result: QuranOverviewData }>('/api/mcp/tool', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'get_quran_overview', args: {} }),
      }),
    ]);

    if (statusRes.status === 'fulfilled') {
      setStatus(statusRes.value);
    }

    if (surahsRes.status === 'fulfilled' && Array.isArray(surahsRes.value.data)) {
      setSurahs(surahsRes.value.data);
    }

    if (allSourcesRes.status === 'fulfilled') {
      const srcData = allSourcesRes.value.result;
      if (srcData?.tafsir_sources) {
        setTafsirSources(srcData.tafsir_sources);
      } else if (srcData?.items) {
        setTafsirSources(srcData.items.filter((s) => s.source_class !== 'science'));
      }
      if (srcData?.science_sources) {
        setScienceSources(srcData.science_sources);
      } else if (srcData?.items) {
        setScienceSources(srcData.items.filter((s) => s.source_class === 'science'));
      }
    }

    if (overviewRes.status === 'fulfilled' && overviewRes.value.result) {
      setQuranOverview(overviewRes.value.result);
    }
  }, []);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  async function handleReconnect() {
    setIsReconnecting(true);
    try {
      const data = await fetchJson<McpStatusResponse>('/api/mcp/connect', { method: 'POST' });
      setStatus(data);
      await loadMetadata();
      showToast('تم تحديث الاتصال بخادم مركز تفسير.');
    } catch {
      showToast('تعذر إعادة الاتصال بالخادم، يرجى المحاولة لاحقاً.');
    } finally {
      setIsReconnecting(false);
    }
  }

  function handleNavigate(tab: WorkspaceTab, subTool?: ScholarToolSubTab) {
    if (subTool) setScholarSubTab(subTool);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleJumpToAyah(surah: number, ayah: number) {
    setInitialCompareSelection({ surah, ayah });
    setActiveTab('compare');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleAskAssistant(prompt: string) {
    setPendingPrompt(prompt);
    setActiveTab('researcher');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleConfirmSaveQuote(projectId: string, draft: PendingQuoteDraft, note: string) {
    researchStore.addQuoteToProject(projectId, draft, note);
    const target = researchStore.projects.find((p) => p.id === projectId);
    showToast(`حُفظ الاقتباس في مشروع «${target?.name ?? 'المشروع'}»`);
  }

  const totalSourcesCount = tafsirSources.length + scienceSources.length;
  const toolsCount = status?.session?.tools?.length ?? 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F1E7] text-[#2B2017] transition-colors dark:bg-[#1F1E1C] dark:text-[#DDD6C9]">
      <TopBar
        activeTab={activeTab}
        onChangeTab={(tab) => handleNavigate(tab)}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {activeTab === 'home' && (
          <HomeView
            overview={quranOverview}
            sourcesCount={totalSourcesCount}
            tafsirCount={tafsirSources.length}
            scienceCount={scienceSources.length}
            savedQuotesCount={researchStore.totalQuotesCount}
            onNavigate={handleNavigate}
            onOpenAyahSample={handleJumpToAyah}
          />
        )}

        {activeTab === 'compare' && (
          <CompareWorkbenchView
            surahs={surahs}
            tafsirSources={tafsirSources}
            initialSelection={initialCompareSelection}
            onClearInitialSelection={() => setInitialCompareSelection(null)}
            onSaveQuote={(draft) => setPendingQuote(draft)}
            onAskAssistant={handleAskAssistant}
          />
        )}

        {activeTab === 'search' && (
          <ResearchSearchView
            surahs={surahs}
            tafsirSources={tafsirSources}
            onJumpToAyah={handleJumpToAyah}
            onSaveQuote={(draft) => setPendingQuote(draft)}
          />
        )}

        {activeTab === 'tools' && (
          <ScholarToolsView
            surahs={surahs}
            tafsirSources={tafsirSources}
            scienceSources={scienceSources}
            activeSubTab={scholarSubTab}
            onChangeSubTab={setScholarSubTab}
            onSaveQuote={(draft) => setPendingQuote(draft)}
          />
        )}

        {activeTab === 'researcher' && (
          <AiResearcherView
            messages={chatMessages}
            onMessagesChange={setChatMessages}
            pendingPrompt={pendingPrompt}
            onClearPendingPrompt={() => setPendingPrompt(null)}
            onSaveQuote={(draft) => setPendingQuote(draft)}
            sourcesCount={totalSourcesCount || 36}
            toolsCount={toolsCount || 17}
          />
        )}

        {activeTab === 'projects' && (
          <ProjectsWorkspaceView
            projects={researchStore.projects}
            activeProjectId={researchStore.activeProjectId}
            onSelectProject={researchStore.setActiveProjectId}
            onCreateProject={researchStore.addProject}
            onUpdateProjectMeta={researchStore.updateProjectMeta}
            onDeleteProject={researchStore.deleteProject}
            onUpdateQuoteNote={researchStore.updateQuoteNote}
            onDeleteQuote={researchStore.deleteQuote}
            onUpdateDraft={researchStore.updateDraft}
            onExportBackup={researchStore.exportBackupJson}
            onImportBackup={researchStore.importBackupJson}
            onJumpToAyah={handleJumpToAyah}
          />
        )}
      </main>

      <Footer
        onOpenMcpSettings={() => setIsMcpModalOpen(true)}
        serverVersion={status?.session?.serverInfo?.version ?? null}
        toolsCount={toolsCount || undefined}
      />

      <SaveToProjectModal
        pendingQuote={pendingQuote}
        projects={researchStore.projects}
        activeProjectId={researchStore.activeProjectId}
        onClose={() => setPendingQuote(null)}
        onCreateProject={(name) => researchStore.addProject(name)}
        onConfirmSave={handleConfirmSaveQuote}
      />

      <McpSettingsModal
        isOpen={isMcpModalOpen}
        onClose={() => setIsMcpModalOpen(false)}
        status={status}
        isReconnecting={isReconnecting}
        onReconnect={handleReconnect}
      />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-[#DFD5C3] bg-[#4A3525] px-5 py-2.5 text-xs font-medium text-[#FBF8F2] dark:border-[#3D3933] dark:bg-[#A88F68] dark:text-[#1F1E1C] print:hidden"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default App;
