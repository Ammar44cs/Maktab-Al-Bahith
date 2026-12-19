export async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const rawText = await res.text();
  const trimmed = rawText.trim();

  if (!trimmed) {
    throw new Error(`استجابة فارغة من الخادم (${res.status})`);
  }

  if (trimmed.startsWith('<!') || trimmed.toLowerCase().startsWith('<html')) {
    throw new Error(
      'استقبل المتصفح صفحة HTML بدلاً من استجابة JSON من الخادم الخلفي. تأكد من تشغيل الخادم عبر server.ts أو أعد تحميل الصفحة.',
    );
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    throw new Error(`تعذر قراءة استجابة الخادم بصيغة JSON (${res.status}).`);
  }

  if (!res.ok || parsed.ok === false) {
    const errMsg =
      typeof parsed.error === 'string' && parsed.error
        ? parsed.error
        : `فشل الطلب برمز حالة ${res.status}`;
    throw new Error(errMsg);
  }

  return parsed as T;
}
