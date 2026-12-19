import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Loader2, Play, RefreshCw, X } from 'lucide-react';
import { fetchJson } from '../lib/api';
import { copyTextSafely } from '../lib/citations';
import type { McpStatusResponse, McpToolDef } from '../types/tafsir';

interface McpSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  status: McpStatusResponse | null;
  isReconnecting: boolean;
  onReconnect: () => void;
}

const DEFAULT_SAMPLE_ARGS: Record<string, Record<string, unknown>> = {
  get_quran_overview: {},
  list_all_sources: {},
  list_tafsir_sources: {},
  list_science_sources: {},
  list_sources_for_ayah: { surah: 1, ayah: 1 },
  fetch_ayah: { surah: 1, ayah: 1, include: ['irab'] },
  fetch_tafsir: { surah: 103, ayah: 3, sources: ['saadi', 'moyassar'], max_chars: 1800 },
  fetch_surah_info: { surah: 1 },
  get_surah_statistics: { surah: 1 },
  get_page_fawaed: { page: 1 },
  fetch_nuzool_reason: { surah: 2, ayah: 144 },
  get_qeraat_variants: { surah: 1, ayah: 4 },
  analyze_word: { surah: 112, ayah: 2, word_no: 2 },
  get_root_stats: { root: 'رحم' },
  find_root_occurrences: { root: 'رحم', limit: 5 },
  search_quran_text: { query: 'الرحمن', limit: 5 },
  search_in_tafsir: { source: 'katheer', query: 'العدل', limit: 3 },
};

export function McpSettingsModal({
  isOpen,
  onClose,
  status,
  isReconnecting,
  onReconnect,
}: McpSettingsModalProps) {
  const [selectedClient, setSelectedClient] = useState<'claude_desktop' | 'claude_code' | 'cursor' | 'http'>(
    'claude_desktop',
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedTool, setSelectedTool] = useState<string>('get_quran_overview');
  const [argsText, setArgsText] = useState<string>('{}');
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const tools: McpToolDef[] = status?.session?.tools ?? [];
  const endpoint = status?.session?.endpoint ?? 'https://mcp.tafsir.net/mcp';

  const configSnippets = useMemo(
    () => ({
      claude_desktop: JSON.stringify(
        {
          mcpServers: {
            tafsir: {
              command: 'npx',
              args: ['-y', 'mcp-remote', endpoint],
            },
          },
        },
        null,
        2,
      ),
      claude_code: `claude mcp add --transport http tafsir ${endpoint}`,
      cursor: JSON.stringify(
        {
          mcpServers: {
            tafsir: {
              url: endpoint,
            },
          },
        },
        null,
        2,
      ),
      http: `curl -X POST ${endpoint} \\\n  -H "Content-Type: application/json" \\\n  -H "Accept: application/json, text/event-stream" \\\n  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`,
    }),
    [endpoint],
  );

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  async function handleCopy(id: string, text: string) {
    const ok = await copyTextSafely(text);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    }
  }

  function handleSelectTool(name: string) {
    setSelectedTool(name);
    setArgsText(JSON.stringify(DEFAULT_SAMPLE_ARGS[name] ?? {}, null, 2));
    setRunResult(null);
    setRunError(null);
  }

  async function handleRunTool() {
    setRunning(true);
    setRunError(null);
    setRunResult(null);
    try {
      const parsedArgs = JSON.parse(argsText || '{}') as Record<string, unknown>;
      const res = await fetchJson<{ ok: boolean; durationMs: number; result: unknown }>(
        '/api/mcp/tool',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: selectedTool, args: parsedArgs }),
        },
      );
      setRunResult(JSON.stringify(res.result, null, 2));
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'تعذر تنفيذ الأداة');
    } finally {
      setRunning(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mcp-settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] dark:border-[#3D3933] dark:bg-[#272522]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#DFD5C3] px-6 py-4 dark:border-[#3D3933]">
          <div>
            <h2
              id="mcp-settings-title"
              className="font-quran text-xl font-bold text-[#2B2017] dark:text-[#DDD6C9]"
            >
              إعدادات ربط الخادم (MCP)
            </h2>
            <p className="mt-0.5 text-xs text-[#6F5D4C] dark:text-[#9F978A]">
              اتصال مباشر بخادم مركز تفسير · لربط برامج مثل Claude أو Cursor أو فحص الأدوات الخام
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-lg p-1.5 text-[#6F5D4C] hover:bg-[#EFE7D8] dark:text-[#9F978A] dark:hover:bg-[#3A3630] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {/* Status summary */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] p-4 dark:border-[#3D3933] dark:bg-[#1F1E1C]">
            <div className="space-y-1 text-xs">
              <div className="font-medium text-[#2B2017] dark:text-[#DDD6C9]">
                {status?.ok ? 'متصل بنجاح بالخادم' : 'تعذر الاتصال بالخادم'}
                {status?.session?.serverInfo?.version ? ` · الإصدار ${status.session.serverInfo.version}` : ''}
                {tools.length > 0 ? ` · ${tools.length} أداة متاحة` : ''}
                {status?.health?.latencyMs !== undefined ? ` · ${status.health.latencyMs}ms` : ''}
              </div>
              <div dir="ltr" className="font-mono-code text-[11px] text-[#6F5D4C] dark:text-[#9F978A]">
                {endpoint}
              </div>
            </div>
            <button
              type="button"
              onClick={onReconnect}
              disabled={isReconnecting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFD5C3] bg-[#FBF8F2] px-3.5 py-2 text-xs font-medium text-[#4A3525] hover:bg-[#EFE7D8] disabled:opacity-50 cursor-pointer dark:border-[#3D3933] dark:bg-[#2F2C28] dark:text-[#DDD6C9]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isReconnecting ? 'animate-spin' : ''}`} />
              <span>إعادة الاتصال</span>
            </button>
          </div>

          {/* Client configuration snippets */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#2B2017] dark:text-[#DDD6C9]">
                إعدادات الربط لبرامج المحادثة والمحررين
              </h3>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['claude_desktop', 'Claude Desktop'],
                    ['claude_code', 'Claude Code'],
                    ['cursor', 'Cursor'],
                    ['http', 'cURL'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSelectedClient(id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                      selectedClient === id
                        ? 'bg-[#4A3525] text-[#FBF8F2] dark:bg-[#A88F68] dark:text-[#1F1E1C]'
                        : 'text-[#6F5D4C] hover:bg-[#EFE7D8] dark:text-[#9F978A] dark:hover:bg-[#3A3630]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] p-4 dark:border-[#3D3933] dark:bg-[#1F1E1C]">
              <button
                type="button"
                onClick={() => handleCopy(selectedClient, configSnippets[selectedClient])}
                className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] bg-[#FBF8F2] px-2.5 py-1 text-[11px] font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:bg-[#2F2C28] dark:text-[#DDD6C9]"
              >
                {copiedId === selectedClient ? (
                  <>
                    <Check className="h-3 w-3 text-[#9A7638]" />
                    <span>تم النسخ</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>نسخ</span>
                  </>
                )}
              </button>
              <pre
                dir="ltr"
                className="overflow-x-auto pt-6 text-left font-mono-code text-xs leading-relaxed text-[#2B2017] dark:text-[#DDD6C9]"
              >
                {configSnippets[selectedClient]}
              </pre>
            </div>
          </div>

          {/* Direct tool runner */}
          <div className="space-y-3 border-t border-[#DFD5C3] pt-5 dark:border-[#3D3933]">
            <h3 className="text-sm font-semibold text-[#2B2017] dark:text-[#DDD6C9]">
              مختبر استدعاء الأدوات المباشر ({tools.length})
            </h3>
            <div className="grid gap-4 md:grid-cols-12">
              <div className="md:col-span-5 space-y-1.5 max-h-60 overflow-y-auto pl-1">
                {tools.map((tool) => (
                  <button
                    key={tool.name}
                    type="button"
                    onClick={() => handleSelectTool(tool.name)}
                    dir="ltr"
                    className={`w-full rounded-lg border px-3 py-2 text-left font-mono-code text-xs transition-colors cursor-pointer ${
                      selectedTool === tool.name
                        ? 'border-[#9A7638] bg-[#EFE7D8] text-[#2B2017] dark:border-[#A88F68] dark:bg-[#2F2C28] dark:text-[#DDD6C9]'
                        : 'border-[#DFD5C3] text-[#6F5D4C] hover:bg-[#F6F1E7] dark:border-[#3D3933] dark:text-[#9F978A] dark:hover:bg-[#1F1E1C]'
                    }`}
                  >
                    {tool.name}
                  </button>
                ))}
              </div>
              <div className="md:col-span-7 space-y-3">
                <textarea
                  dir="ltr"
                  rows={4}
                  value={argsText}
                  onChange={(e) => setArgsText(e.target.value)}
                  className="w-full rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] p-3 text-left font-mono-code text-xs text-[#2B2017] focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleRunTool}
                    disabled={running}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#4A3525] px-4 py-2 text-xs font-medium text-[#FBF8F2] hover:opacity-90 disabled:opacity-50 cursor-pointer dark:bg-[#A88F68] dark:text-[#1F1E1C]"
                  >
                    {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                    <span>تنفيذ الأداة</span>
                  </button>
                </div>
                {runError && (
                  <p className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
                    {runError}
                  </p>
                )}
                {runResult && (
                  <pre
                    dir="ltr"
                    className="max-h-56 overflow-auto rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] p-3 text-left font-mono-code text-[11px] leading-relaxed text-[#2B2017] dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
                  >
                    {runResult}
                  </pre>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
