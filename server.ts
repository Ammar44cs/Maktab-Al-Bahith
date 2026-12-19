import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { DEFAULT_MCP_ENDPOINT, mcpClient } from './server/mcpClient.ts';
import { runGeminiWithTafsirMcp, type ChatTurnInput } from './server/geminiTafsir.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // MCP status + metadata
  app.get('/api/mcp/status', async (_req, res) => {
    try {
      const [health, session] = await Promise.all([
        mcpClient.checkHealth().catch((err) => ({
          ok: false,
          latencyMs: 0,
          details: { error: err instanceof Error ? err.message : String(err) },
        })),
        mcpClient.ensureConnected(),
      ]);
      res.json({ ok: true, health, session });
    } catch (err) {
      res.status(502).json({
        ok: false,
        endpoint: mcpClient.getEndpoint(),
        error: err instanceof Error ? err.message : 'تعذر الاتصال بخادم Tafsir MCP',
      });
    }
  });

  // Connect or switch MCP endpoint URL
  app.post('/api/mcp/connect', async (req, res) => {
    try {
      const requestedEndpoint =
        typeof req.body?.endpoint === 'string' && req.body.endpoint.trim()
          ? req.body.endpoint.trim()
          : DEFAULT_MCP_ENDPOINT;
      mcpClient.setEndpoint(requestedEndpoint);
      const session = await mcpClient.ensureConnected(true);
      const health = await mcpClient.checkHealth().catch(() => ({
        ok: true,
        latencyMs: 0,
        details: { status: 'connected' },
      }));
      res.json({ ok: true, health, session });
    } catch (err) {
      res.status(400).json({
        ok: false,
        error: err instanceof Error ? err.message : 'فشل الاتصال بالخادم',
      });
    }
  });

  // Invoke any Tafsir MCP tool directly
  app.post('/api/mcp/tool', async (req, res) => {
    try {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const args =
        req.body?.args && typeof req.body.args === 'object' && !Array.isArray(req.body.args)
          ? (req.body.args as Record<string, unknown>)
          : {};

      if (!name) {
        res.status(400).json({ ok: false, error: 'اسم الأداة مطلوب' });
        return;
      }

      const startedAt = Date.now();
      const result = await mcpClient.callTool(name, args);
      res.json({
        ok: true,
        name,
        durationMs: Date.now() - startedAt,
        result,
      });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'فشل تنفيذ أداة MCP',
      });
    }
  });

  // Read any MCP resource (e.g. quran://surahs, quran://tafsirs)
  app.get('/api/mcp/resource', async (req, res) => {
    try {
      const uri = typeof req.query.uri === 'string' ? req.query.uri.trim() : '';
      if (!uri) {
        res.status(400).json({ ok: false, error: 'معرّف المورد (uri) مطلوب' });
        return;
      }
      const data = await mcpClient.readResource(uri);
      res.json({ ok: true, uri, data });
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'فشل قراءة المورد من خادم MCP',
      });
    }
  });

  // Exact Mushaf page -> surah(s) & ayah range metadata (cached in memory)
  const mushafPageCache = new Map<
    number,
    { page: number; juz: number | null; surahs: { surah_no: number; name: string; fromAyah: number; toAyah: number }[] }
  >();

  app.get('/api/mushaf/page/:page', async (req, res) => {
    const page = Number(req.params.page);
    if (!Number.isInteger(page) || page < 1 || page > 604) {
      res.status(400).json({ ok: false, error: 'رقم الصفحة يجب أن يكون بين 1 و604' });
      return;
    }
    const cached = mushafPageCache.get(page);
    if (cached) {
      res.json({ ok: true, ...cached });
      return;
    }
    try {
      const upstream = await fetch(`https://api.alquran.cloud/v1/page/${page}/quran-uthmani`);
      if (!upstream.ok) {
        throw new Error(`Upstream status ${upstream.status}`);
      }
      const payload = (await upstream.json()) as {
        data?: {
          ayahs?: {
            juz?: number;
            numberInSurah: number;
            surah: { number: number; name: string };
          }[];
        };
      };
      const ayahs = payload.data?.ayahs ?? [];
      const map = new Map<
        number,
        { surah_no: number; name: string; fromAyah: number; toAyah: number }
      >();
      let juz: number | null = null;
      for (const a of ayahs) {
        if (juz === null && typeof a.juz === 'number') juz = a.juz;
        const existing = map.get(a.surah.number);
        if (!existing) {
          map.set(a.surah.number, {
            surah_no: a.surah.number,
            name: a.surah.name.replace(/^سُورَةُ\s*/u, '').trim(),
            fromAyah: a.numberInSurah,
            toAyah: a.numberInSurah,
          });
        } else {
          existing.toAyah = a.numberInSurah;
        }
      }
      const result = { page, juz, surahs: Array.from(map.values()) };
      mushafPageCache.set(page, result);
      res.json({ ok: true, ...result });
    } catch {
      res.status(502).json({ ok: false, error: 'تعذر جلب أسماء سور الصفحة حالياً' });
    }
  });

  // Gemini + Tafsir MCP AI research endpoint
  app.post('/api/chat', async (req, res) => {
    try {
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const history = Array.isArray(req.body?.history) ? (req.body.history as ChatTurnInput[]) : [];
      if (!prompt) {
        res.status(400).json({ ok: false, error: 'يرجى كتابة سؤال أو استفسار قرآني' });
        return;
      }
      const output = await runGeminiWithTafsirMcp(mcpClient, prompt, history);
      res.json({ ok: true, ...output });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'حدث خطأ أثناء معالجة الاستعلام الذكي';
      const friendlyMsg =
        rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('"code":429')
          ? 'تم بلوغ الحد المؤقت للطلبات في المساعد البحثي. يرجى الانتظار دقيقة ثم إعادة المحاولة.'
          : rawMsg.includes('"code":503') || rawMsg.includes('UNAVAILABLE')
            ? 'نموذج Gemini يشهد ضغطاً مؤقتاً حالياً، يرجى المحاولة مرة أخرى بعد قليل.'
            : rawMsg;
      res.status(500).json({
        ok: false,
        error: friendlyMsg,
      });
    }
  });

  // Ensure any unmatched /api route returns JSON instead of falling through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'نقطة النهاية المطلوبة غير موجودة' });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Tafsir MCP server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
