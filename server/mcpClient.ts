export interface McpToolDefinition {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  annotations?: Record<string, unknown>;
}

export interface McpResourceDefinition {
  uri: string;
  name?: string;
  description?: string;
  mimeType?: string;
}

export interface McpServerInfo {
  name: string;
  version: string;
}

export interface McpSessionState {
  endpoint: string;
  sessionId: string | null;
  protocolVersion: string;
  serverInfo: McpServerInfo | null;
  instructions: string | null;
  tools: McpToolDefinition[];
  resources: McpResourceDefinition[];
  connectedAt: string | null;
}

export const DEFAULT_MCP_ENDPOINT = 'https://mcp.tafsir.net/mcp';
export const DEFAULT_MCP_HEALTH_URL = 'https://mcp.tafsir.net/health';

export function validateExternalMcpUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('رابط خادم MCP غير صالح');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('يجب أن يبدأ رابط خادم MCP ببروتوكول https://');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '0.0.0.0' ||
    hostname === '::1' ||
    hostname.endsWith('.local') ||
    hostname.startsWith('10.') ||
    hostname.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(hostname) ||
    hostname.startsWith('169.254.')
  ) {
    throw new Error('غير مسموح بالاتصال بعناوين الشبكة المحلية الخاصة');
  }
  return parsed.toString();
}

function parseMcpResponseText(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('استجابة فارغة من خادم MCP');
  }
  if (trimmed.startsWith('<!') || trimmed.toLowerCase().startsWith('<html')) {
    throw new Error('الرابط أعاد صفحة HTML وليس خادم MCP بصيغة JSON-RPC (تأكد من استخدام رابط /mcp مثل https://mcp.tafsir.net/mcp)');
  }
  if (trimmed.startsWith('{')) {
    return JSON.parse(trimmed) as Record<string, unknown>;
  }
  const lines = trimmed.split(/\r?\n/);
  let lastDataPayload: string | null = null;
  for (const line of lines) {
    if (line.startsWith('data:')) {
      const dataPart = line.slice(5).trim();
      if (dataPart) {
        lastDataPayload = dataPart;
      }
    }
  }
  if (lastDataPayload) {
    return JSON.parse(lastDataPayload) as Record<string, unknown>;
  }
  throw new Error('تعذر تحليل استجابة خادم MCP');
}

export class TafsirMcpClient {
  private endpoint: string;
  private sessionId: string | null = null;
  private serverInfo: McpServerInfo | null = null;
  private instructions: string | null = null;
  private tools: McpToolDefinition[] = [];
  private resources: McpResourceDefinition[] = [];
  private connectedAt: string | null = null;
  private requestSeq = 1;
  private initPromise: Promise<McpSessionState> | null = null;

  constructor(endpoint: string = DEFAULT_MCP_ENDPOINT) {
    this.endpoint = endpoint;
  }

  getEndpoint(): string {
    return this.endpoint;
  }

  setEndpoint(nextEndpoint: string): void {
    const validated = validateExternalMcpUrl(nextEndpoint);
    if (validated !== this.endpoint) {
      this.endpoint = validated;
      this.resetSession();
    }
  }

  resetSession(): void {
    this.sessionId = null;
    this.serverInfo = null;
    this.instructions = null;
    this.tools = [];
    this.resources = [];
    this.connectedAt = null;
    this.initPromise = null;
  }

  private async postJsonRpc(
    method: string,
    params?: Record<string, unknown>,
    isNotification = false,
  ): Promise<{ json: Record<string, unknown> | null; sessionId: string | null; status: number }> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    };
    if (this.sessionId) {
      headers['mcp-session-id'] = this.sessionId;
    }

    const body = isNotification
      ? { jsonrpc: '2.0', method }
      : { jsonrpc: '2.0', id: this.requestSeq++, method, params: params ?? {} };

    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25000),
    });

    const returnedSid = response.headers.get('mcp-session-id');

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(`HTTP ${response.status} من خادم MCP: ${errBody.slice(0, 220)}`);
    }

    if (isNotification) {
      return { json: null, sessionId: returnedSid, status: response.status };
    }

    const rawText = await response.text();
    const json = parseMcpResponseText(rawText);
    if (json.error) {
      const errObj = json.error as { message?: string; code?: number };
      throw new Error(`خطأ MCP (${errObj.code ?? 'unknown'}): ${errObj.message ?? 'فشل الطلب'}`);
    }
    return { json, sessionId: returnedSid, status: response.status };
  }

  async ensureConnected(forceRefresh = false): Promise<McpSessionState> {
    if (!forceRefresh && this.connectedAt && this.tools.length > 0) {
      return this.getState();
    }
    if (!forceRefresh && this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = (async () => {
      try {
        this.sessionId = null;
        const initRes = await this.postJsonRpc('initialize', {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: {
            name: 'tafsir-mcp-workspace',
            version: '1.0.0',
          },
        });

        this.sessionId = initRes.sessionId;
        const initResult = (initRes.json?.result ?? {}) as {
          serverInfo?: McpServerInfo;
          instructions?: string;
        };
        this.serverInfo = initResult.serverInfo ?? null;
        this.instructions = initResult.instructions ?? null;

        await this.postJsonRpc('notifications/initialized', undefined, true).catch(() => undefined);

        const [toolsRes, resourcesRes] = await Promise.all([
          this.postJsonRpc('tools/list', {}),
          this.postJsonRpc('resources/list', {}).catch(() => ({ json: null, sessionId: null, status: 200 })),
        ]);

        const toolsResult = (toolsRes.json?.result ?? {}) as { tools?: McpToolDefinition[] };
        const resourcesResult = (resourcesRes.json?.result ?? {}) as {
          resources?: McpResourceDefinition[];
        };

        this.tools = toolsResult.tools ?? [];
        this.resources = resourcesResult.resources ?? [];
        this.connectedAt = new Date().toISOString();

        return this.getState();
      } finally {
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  getState(): McpSessionState {
    return {
      endpoint: this.endpoint,
      sessionId: this.sessionId,
      protocolVersion: '2025-03-26',
      serverInfo: this.serverInfo,
      instructions: this.instructions,
      tools: this.tools,
      resources: this.resources,
      connectedAt: this.connectedAt,
    };
  }

  async callTool(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    await this.ensureConnected();

    try {
      const res = await this.postJsonRpc('tools/call', { name, arguments: args });
      return this.unwrapToolResult(res.json?.result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('404') || msg.toLowerCase().includes('session')) {
        await this.ensureConnected(true);
        const retryRes = await this.postJsonRpc('tools/call', { name, arguments: args });
        return this.unwrapToolResult(retryRes.json?.result);
      }
      throw err;
    }
  }

  async readResource(uri: string): Promise<unknown> {
    await this.ensureConnected();

    try {
      const res = await this.postJsonRpc('resources/read', { uri });
      return this.unwrapResourceResult(res.json?.result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('404') || msg.toLowerCase().includes('session')) {
        await this.ensureConnected(true);
        const retryRes = await this.postJsonRpc('resources/read', { uri });
        return this.unwrapResourceResult(retryRes.json?.result);
      }
      throw err;
    }
  }

  async checkHealth(): Promise<{ ok: boolean; latencyMs: number; details: unknown }> {
    const start = Date.now();
    const healthUrl =
      this.endpoint === DEFAULT_MCP_ENDPOINT
        ? DEFAULT_MCP_HEALTH_URL
        : new URL('/health', this.endpoint).toString();

    const response = await fetch(healthUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(10000),
    });
    const latencyMs = Date.now() - start;
    if (!response.ok) {
      return { ok: false, latencyMs, details: { status: response.status } };
    }
    const details = await response.json().catch(() => ({ status: 'ok' }));
    return { ok: true, latencyMs, details };
  }

  private unwrapToolResult(result: unknown): unknown {
    const typed = result as {
      content?: Array<{ type?: string; text?: string }>;
      structuredContent?: unknown;
      isError?: boolean;
    } | null;

    if (!typed) return null;

    if (typed.structuredContent !== undefined) {
      if (typed.isError) {
        throw new Error(JSON.stringify(typed.structuredContent));
      }
      return typed.structuredContent;
    }

    const textItem = typed.content?.find((c) => c.type === 'text' && typeof c.text === 'string');
    if (textItem?.text) {
      const raw = textItem.text.trim();
      if (typed.isError) {
        throw new Error(raw);
      }
      try {
        return JSON.parse(raw);
      } catch {
        return { text: raw };
      }
    }

    return result;
  }

  private unwrapResourceResult(result: unknown): unknown {
    const typed = result as {
      contents?: Array<{ uri?: string; mimeType?: string; text?: string }>;
    } | null;
    const first = typed?.contents?.[0];
    if (!first?.text) return result;
    try {
      return JSON.parse(first.text);
    } catch {
      return { text: first.text, mimeType: first.mimeType, uri: first.uri };
    }
  }
}

export const mcpClient = new TafsirMcpClient();
