import { GoogleGenAI, ThinkingLevel, Type, type Content, type FunctionDeclaration, type Schema } from '@google/genai';
import type { McpToolDefinition, TafsirMcpClient } from './mcpClient.ts';

export interface ToolTraceItem {
  id: string;
  name: string;
  args: Record<string, unknown>;
  durationMs: number;
  isError: boolean;
  preview: string;
  data: unknown;
}

export interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('مفتاح GEMINI_API_KEY غير مهيأ في البيئة.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function mapJsonType(rawType: unknown): Type {
  switch (rawType) {
    case 'string':
      return Type.STRING;
    case 'integer':
      return Type.INTEGER;
    case 'number':
      return Type.NUMBER;
    case 'boolean':
      return Type.BOOLEAN;
    case 'array':
      return Type.ARRAY;
    case 'object':
      return Type.OBJECT;
    default:
      return Type.STRING;
  }
}

function convertSchemaNode(node: Record<string, unknown>): Schema {
  if (Array.isArray(node.anyOf)) {
    const nonNull = node.anyOf.find(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === 'object' && (item as Record<string, unknown>).type !== 'null',
    );
    if (nonNull) {
      const converted = convertSchemaNode(nonNull);
      if (typeof node.description === 'string' && !converted.description) {
        converted.description = node.description;
      }
      return converted;
    }
  }

  const schemaType = mapJsonType(node.type);
  const out: Schema = { type: schemaType };

  if (typeof node.description === 'string' && node.description.trim()) {
    out.description = node.description.trim();
  }

  if (schemaType === Type.ARRAY) {
    const itemsObj =
      node.items && typeof node.items === 'object'
        ? (node.items as Record<string, unknown>)
        : { type: 'string' };
    out.items = convertSchemaNode(itemsObj);
  }

  if (schemaType === Type.OBJECT) {
    const rawProps = (node.properties ?? {}) as Record<string, Record<string, unknown>>;
    const props: Record<string, Schema> = {};
    for (const [key, value] of Object.entries(rawProps)) {
      if (value && typeof value === 'object') {
        props[key] = convertSchemaNode(value);
      }
    }
    if (Object.keys(props).length > 0) {
      out.properties = props;
    } else {
      // Gemini requires non-empty properties if Type.OBJECT is declared with properties
      out.properties = {
        _note: { type: Type.STRING, description: 'Optional unused parameter' },
      };
    }
    if (Array.isArray(node.required) && node.required.length > 0) {
      out.required = node.required.filter((r): r is string => typeof r === 'string');
    }
  }

  return out;
}

function buildFunctionDeclarations(tools: McpToolDefinition[]): FunctionDeclaration[] {
  return tools.map((tool) => {
    const input = (tool.inputSchema ?? {}) as Record<string, unknown>;
    const rawProps = (input.properties ?? {}) as Record<string, Record<string, unknown>>;
    const hasProps = Object.keys(rawProps).length > 0;

    const declaration: FunctionDeclaration = {
      name: tool.name,
      description: (tool.description ?? tool.name).slice(0, 900),
    };

    if (hasProps) {
      declaration.parameters = convertSchemaNode({
        type: 'object',
        properties: rawProps,
        required: input.required,
      });
    }

    return declaration;
  });
}

const SYSTEM_INSTRUCTION = `أنت باحث قرآني متخصص متصل مباشرة بخادم Tafsir MCP الرسمي التابع لمركز تفسير للدراسات القرآنية.

القواعد العلمية والمنهجية الصارمة:
1. لا تذكر أي آية قرآنية أو نص تفسيري أو سبب نزول أو إعراب من ذاكرتك أبداً؛ استدعِ دائماً أدوات Tafsir MCP المناسبة أولاً (مثل fetch_ayah، fetch_tafsir، search_quran_text، search_in_tafsir، analyze_word، find_root_occurrences، fetch_nuzool_reason، get_qeraat_variants، fetch_surah_info).
2. التزم بنقل نصوص الآيات والتفاسير كما وردت من الخادم حرفياً وبأمانة علمية، مع ذكر النسبة الكاملة للمصدر (attribution) ورقم السورة والآية.
3. إذا كانت الإجابة طويلة في نص التفسير وكان هناك تقسيم (part / total_parts / has_more)، يمكنك جلب الجزء المطلوب أو إخبار المستخدم بإمكانية عرض الأجزاء التالية دون اختصار مخل.
4. أجب بلغة عربية فصيحة واضحة ومنسّقة بشكل مريح للقراءة (أو بلغة المستخدم إن كتب بالإنجليزية).
5. إذا لم تعثر الأداة على نتيجة أو أخطأت، وضّح ذلك بصدق ولا تخترع أي معلومة.`;

const MODEL_FALLBACK_ORDER = ['gemini-2.5-flash', 'gemini-3.1-flash-lite', 'gemini-4-hydrogen'];

function buildThinkingConfig(model: string): { thinkingConfig?: { thinkingLevel: ThinkingLevel } } {
  if (model === 'gemini-4-hydrogen') {
    return { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } };
  }
  if (model === 'gemini-3.1-flash-lite') {
    return { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } };
  }
  return {};
}

async function generateWithTimeout<T>(promise: Promise<T>, timeoutMs = 15000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('MODEL_TIMEOUT')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function generateWithFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>,
  preferredModel = MODEL_FALLBACK_ORDER[0],
): Promise<{ response: Awaited<ReturnType<GoogleGenAI['models']['generateContent']>>; model: string }> {
  const modelsToTry = [
    preferredModel,
    ...MODEL_FALLBACK_ORDER.filter((m) => m !== preferredModel),
  ];

  let lastError: unknown;
  for (const model of modelsToTry) {
    try {
      const baseConfig = { ...(params.config ?? {}) };
      delete baseConfig.thinkingConfig;
      const config = { ...baseConfig, ...buildThinkingConfig(model) };
      const response = await generateWithTimeout(
        ai.models.generateContent({
          ...params,
          model,
          config,
        }),
        18000,
      );
      return { response, model };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const shouldFallback =
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('500') ||
        msg.includes('NOT_FOUND') ||
        msg.includes('overloaded') ||
        msg.includes('MODEL_TIMEOUT');
      if (!shouldFallback) {
        throw err;
      }
      // Continue immediately to the next healthy model
    }
  }
  throw lastError;
}

export async function runGeminiWithTafsirMcp(
  mcpClient: TafsirMcpClient,
  prompt: string,
  history: ChatTurnInput[] = [],
): Promise<{ answer: string; toolTrace: ToolTraceItem[]; model: string }> {
  const ai = getGeminiClient();

  const contents: Content[] = [];
  for (const turn of history.slice(-8)) {
    if (turn.text.trim()) {
      contents.push({
        role: turn.role,
        parts: [{ text: turn.text }],
      });
    }
  }
  contents.push({
    role: 'user',
    parts: [{ text: prompt }],
  });

  const session = await mcpClient.ensureConnected();
  const declarations = buildFunctionDeclarations(session.tools);

  const toolTrace: ToolTraceItem[] = [];
  const maxRounds = 6;
  let activeModel = MODEL_FALLBACK_ORDER[0];

  for (let round = 0; round < maxRounds; round += 1) {
    const { response, model } = await generateWithFallback(
      ai,
      {
        contents,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          tools: [{ functionDeclarations: declarations }],
        },
      },
      activeModel,
    );
    activeModel = model;

    const candidateContent = response.candidates?.[0]?.content;
    const functionCalls = response.functionCalls;

    if (!functionCalls || functionCalls.length === 0) {
      return {
        answer: response.text ?? 'لم يتم توليد استجابة نصية.',
        toolTrace,
        model: activeModel,
      };
    }

    if (candidateContent) {
      contents.push(candidateContent);
    }

    const responseParts = await Promise.all(
      functionCalls.map(async (call, idx) => {
        const startedAt = Date.now();
        const callName = call.name ?? 'unknown_tool';
        const callArgs = (call.args ?? {}) as Record<string, unknown>;
        try {
          const resultData = await mcpClient.callTool(callName, callArgs);
          const durationMs = Date.now() - startedAt;
          const serialized = JSON.stringify(resultData);
          toolTrace.push({
            id: call.id ?? `${round}-${idx}-${callName}`,
            name: callName,
            args: callArgs,
            durationMs,
            isError: false,
            preview: serialized.slice(0, 240),
            data: resultData,
          });
          return {
            functionResponse: {
              id: call.id,
              name: callName,
              response: { result: resultData },
            },
          };
        } catch (err) {
          const durationMs = Date.now() - startedAt;
          const message = err instanceof Error ? err.message : String(err);
          toolTrace.push({
            id: call.id ?? `${round}-${idx}-${callName}`,
            name: callName,
            args: callArgs,
            durationMs,
            isError: true,
            preview: message,
            data: { error: message },
          });
          return {
            functionResponse: {
              id: call.id,
              name: callName,
              response: { error: message },
            },
          };
        }
      }),
    );

    contents.push({
      role: 'user',
      parts: responseParts,
    });
  }

  const { response: finalResponse, model: finalModel } = await generateWithFallback(
    ai,
    {
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    },
    activeModel,
  );

  return {
    answer: finalResponse.text ?? 'تم تنفيذ استعلامات الخادم بنجاح.',
    toolTrace,
    model: finalModel,
  };
}
