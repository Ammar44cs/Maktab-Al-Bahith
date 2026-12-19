import { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  Send,
  Terminal,
} from 'lucide-react';
import { fetchJson } from '../lib/api';
import {
  copyTextSafely,
  formatAcademicCitation,
  formatQuotedTextWithCitation,
} from '../lib/citations';
import { cleanScholarlyText } from '../lib/textFormat';
import type { ChatMessage, PendingQuoteDraft, ToolTraceItem } from '../types/tafsir';

interface AiResearcherViewProps {
  messages: ChatMessage[];
  onMessagesChange: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  pendingPrompt: string | null;
  onClearPendingPrompt: () => void;
  onSaveQuote: (draft: PendingQuoteDraft) => void;
  sourcesCount?: number;
  toolsCount?: number;
}

const STARTER_PROMPTS = [
  'اعرض لي مقارنة بين تفسير ابن كثير والسعدي لآية الكرسي (البقرة: 255) مع بيان أبرز الفوائد.',
  'ما سبب نزول قوله تعالى: قد نرى تقلب وجهك في السماء؟',
  'حلّل كلمة «الصمد» في سورة الإخلاص من حيث المعنى والإعراب والصرف والجذر.',
  'كم مرة ورد جذر (رحم) في القرآن الكريم؟ اذكر الإحصاءات وأبرز الشواهد.',
];

export function AiResearcherView({
  messages,
  onMessagesChange,
  pendingPrompt,
  onClearPendingPrompt,
  onSaveQuote,
  sourcesCount = 36,
  toolsCount = 17,
}: AiResearcherViewProps) {
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedTraces, setExpandedTraces] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (pendingPrompt) {
      setInput(pendingPrompt);
      onClearPendingPrompt();
    }
  }, [pendingPrompt, onClearPendingPrompt]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  async function submitPrompt(textToSend: string) {
    const trimmed = textToSend.trim();
    if (!trimmed || isSending) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAt: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
    };

    const nextHistory = messages.map((m) => ({ role: m.role, text: m.text }));
    onMessagesChange((prev) => [...prev, userMsg]);
    setInput('');
    setErrorMsg(null);
    setIsSending(true);

    try {
      const data = await fetchJson<{
        ok: boolean;
        answer: string;
        toolTrace?: ToolTraceItem[];
        model?: string;
      }>('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: trimmed,
          history: nextHistory,
        }),
      });

      const modelMsg: ChatMessage = {
        id: `model-${Date.now()}`,
        role: 'model',
        text: data.answer,
        toolTrace: data.toolTrace ?? [],
        model: data.model,
        createdAt: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
      };
      onMessagesChange((prev) => [...prev, modelMsg]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'حدث خطأ غير متوقع');
    } finally {
      setIsSending(false);
    }
  }

  function toggleTrace(msgId: string) {
    setExpandedTraces((prev) => ({ ...prev, [msgId]: !prev[msgId] }));
  }

  async function handleCopyAnswer(msg: ChatMessage) {
    const citation = formatAcademicCitation({
      sourceName: 'المساعد البحثي · مركز تفسير للدراسات القرآنية',
    });
    const ok = await copyTextSafely(
      formatQuotedTextWithCitation(cleanScholarlyText(msg.text), citation),
    );
    if (ok) {
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1800);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Main Chat Column */}
      <section className="flex min-h-[620px] flex-col rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] lg:col-span-8 dark:border-[#3D3933] dark:bg-[#272522]">
        <div className="flex items-center justify-between gap-3 border-b border-[#DFD5C3] px-5 py-4 dark:border-[#3D3933]">
          <div>
            <h1 className="font-quran text-2xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
              المساعد البحثي المقيّد بالمصادر
            </h1>
            <p className="mt-0.5 text-xs text-[#6F5D4C] dark:text-[#9F978A]">
              يستدعي أدوات خادم التفسير تلقائياً ويوثّق كل إجابة بمصدرها دون اختلاق نصوص
            </p>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => onMessagesChange([])}
              className="rounded-lg border border-[#DFD5C3] px-3 py-1.5 text-xs font-medium text-[#4A3525] hover:bg-[#EFE7D8] whitespace-nowrap shrink-0 cursor-pointer dark:border-[#3D3933] dark:text-[#C5AE8A] dark:hover:bg-[#3A3630]"
            >
              محادثة جديدة
            </button>
          )}
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {messages.length === 0 && (
            <div className="space-y-6 py-10 text-center">
              <div className="mx-auto max-w-lg space-y-2">
                <h2 className="font-quran text-2xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
                  اسأل في علوم القرآن والتفسير
                </h2>
                <p className="text-sm leading-[1.85] text-[#6F5D4C] dark:text-[#9F978A]">
                  يعتمد المساعد على نصوص القرآن المحققة و{sourcesCount} مصدراً في التفسير وعلوم
                  القرآن، ويعرض لك أسماء الأدوات التي استدعاها للتحقق من كل معلومة.
                </p>
              </div>
              <div className="mx-auto grid max-w-2xl gap-2.5 text-right sm:grid-cols-2">
                {STARTER_PROMPTS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => submitPrompt(sample)}
                    className="rounded-xl border border-[#DFD5C3] bg-[#F6F1E7] p-3.5 text-xs leading-[1.8] text-[#2B2017] transition-colors hover:border-[#9A7638] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9] dark:hover:border-[#A88F68]"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-start' : 'items-stretch'}`}
            >
              <div
                className={`rounded-xl px-4 py-3.5 ${
                  msg.role === 'user'
                    ? 'max-w-2xl bg-[#4A3525] text-[#FBF8F2] dark:bg-[#A88F68] dark:text-[#1F1E1C]'
                    : 'border border-[#DFD5C3] bg-[#F6F1E7] text-[#2B2017] dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]'
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-4 text-[11px] opacity-75">
                  <span>{msg.role === 'user' ? 'أنت' : 'المساعد البحثي · موثّق من الخادم'}</span>
                  <span className="tabular-nums">{msg.createdAt}</span>
                </div>
                <div dir="auto" className="whitespace-pre-line text-sm leading-[1.95]">
                  {msg.role === 'model' ? cleanScholarlyText(msg.text) : msg.text}
                </div>

                {msg.role === 'model' && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#DFD5C3] pt-3 dark:border-[#3D3933]">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyAnswer(msg)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] bg-[#FBF8F2] px-2.5 py-1 text-[11px] font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:bg-[#272522] dark:text-[#C5AE8A]"
                      >
                        {copiedId === msg.id ? (
                          <Check className="h-3 w-3 text-[#9A7638]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedId === msg.id ? 'تم النسخ' : 'نسخ بالحاشية'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSaveQuote({
                            kind: 'ai',
                            title: 'استدلال من المساعد البحثي',
                            text: cleanScholarlyText(msg.text),
                            citation: formatAcademicCitation({
                              sourceName: 'المساعد البحثي · مركز تفسير للدراسات القرآنية',
                            }),
                            sourceName: 'المساعد البحثي المقيّد بالمصادر',
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[#DFD5C3] bg-[#FBF8F2] px-2.5 py-1 text-[11px] font-medium text-[#4A3525] hover:bg-[#EFE7D8] cursor-pointer dark:border-[#3D3933] dark:bg-[#272522] dark:text-[#C5AE8A]"
                      >
                        <BookmarkPlus className="h-3 w-3" />
                        <span>حفظ في مشروع</span>
                      </button>
                    </div>

                    {msg.toolTrace && msg.toolTrace.length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleTrace(msg.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9A7638] hover:underline cursor-pointer dark:text-[#C5AE8A]"
                      >
                        <Terminal className="h-3.5 w-3.5" />
                        <span className="tabular-nums">
                          مصادر الاستدعاء ({msg.toolTrace.length})
                        </span>
                        {expandedTraces[msg.id] ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                )}

                {/* Transparent tool trace */}
                {msg.toolTrace && expandedTraces[msg.id] && (
                  <div className="mt-3 space-y-2">
                    {msg.toolTrace.map((trace) => (
                      <div
                        key={trace.id}
                        dir="ltr"
                        className="rounded-lg border border-[#DFD5C3] bg-[#FBF8F2] p-3 text-left text-xs dark:border-[#3D3933] dark:bg-[#272522]"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono-code">
                          <span className="font-semibold text-[#4A3525] dark:text-[#C5AE8A]">
                            {trace.name}
                          </span>
                          <span className="text-[#6F5D4C] tabular-nums dark:text-[#9F978A]">
                            {trace.durationMs} ms {trace.isError ? '· خطأ' : '· نجح'}
                          </span>
                        </div>
                        <pre className="mt-1.5 overflow-x-auto font-mono-code text-[11px] text-[#6F5D4C] dark:text-[#9F978A]">
                          {JSON.stringify(trace.args)}
                        </pre>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {isSending && (
            <div className="flex items-center gap-2.5 rounded-xl border border-[#DFD5C3] bg-[#F6F1E7] px-4 py-3.5 text-sm text-[#4A3525] dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#C5AE8A]">
              <Loader2 className="h-4 w-4 animate-spin text-[#9A7638] dark:text-[#C5AE8A]" />
              <span>جارٍ استرجاع النصوص من الخادم وصياغة الإجابة الموثّقة...</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
              {errorMsg}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitPrompt(input);
          }}
          className="border-t border-[#DFD5C3] p-4 dark:border-[#3D3933]"
        >
          <div className="flex items-end gap-3">
            <textarea
              rows={2}
              dir="auto"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  submitPrompt(input);
                }
              }}
              placeholder="اكتب سؤالك في آية أو مقارنة تفسيرية أو جذر لغوي أو سبب نزول..."
              className="flex-1 resize-none rounded-lg border border-[#DFD5C3] bg-[#F6F1E7] px-3.5 py-2.5 text-sm text-[#2B2017] placeholder:text-[#6F5D4C]/60 focus:border-[#9A7638] focus:outline-none dark:border-[#3D3933] dark:bg-[#1F1E1C] dark:text-[#DDD6C9]"
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#4A3525] px-5 text-sm font-medium text-[#FBF8F2] transition-opacity hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer dark:bg-[#A88F68] dark:text-[#1F1E1C]"
            >
              <span>إرسال</span>
              <Send className="h-4 w-4 rotate-180" />
            </button>
          </div>
        </form>
      </section>

      {/* Side Reference Card */}
      <aside className="space-y-4 lg:col-span-4">
        <div className="space-y-4 rounded-xl border border-[#DFD5C3] bg-[#FBF8F2] p-5 dark:border-[#3D3933] dark:bg-[#272522]">
          <h2 className="font-quran text-xl font-bold text-[#2B2017] dark:text-[#DDD6C9]">
            منهجية التوثيق والتحقق
          </h2>
          <p className="text-xs leading-[1.9] text-[#6F5D4C] dark:text-[#9F978A]">
            يعمل المساعد كأداة مساندة مقيّدة ببيانات خادم مركز تفسير للدراسات القرآنية. عند كل
            سؤال، يستدعي الأدوات المناسبة أولاً ثم يعرض لك النتيجة مع سجل الاستدعاءات ليكون بوسعك
            التحقق من كل نقل بنفسك.
          </p>
          <div className="space-y-2.5 border-t border-[#DFD5C3] pt-3.5 text-xs text-[#2B2017] dark:border-[#3D3933] dark:text-[#DDD6C9]">
            <div className="flex items-center justify-between">
              <span className="text-[#6F5D4C] dark:text-[#9F978A]">نصوص القرآن الكريم</span>
              <span className="font-mono-code tabular-nums">6,236 آية</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#6F5D4C] dark:text-[#9F978A]">المصادر المعتمدة</span>
              <span className="font-mono-code tabular-nums">{sourcesCount} مصدراً</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#6F5D4C] dark:text-[#9F978A]">أدوات الخادم المربوطة</span>
              <span className="font-mono-code tabular-nums">{toolsCount} أداة</span>
            </div>
          </div>
          <p className="border-t border-[#DFD5C3] pt-3 text-[11px] leading-[1.8] text-[#6F5D4C] dark:border-[#3D3933] dark:text-[#9F978A]">
            تذكير منهجي: راجع دائماً النص الأصلي في «المقارنة» قبل اعتماده في بحث أكاديمي أو
            نشر علمي.
          </p>
        </div>
      </aside>
    </div>
  );
}
