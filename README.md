# Maktab Al-Bahith — مكتب الباحث في التفسير

**A calm Arabic scholarly workbench for tafsir students and researchers to compare exegeses, explore linguistic roots, cite sources academically, and draft papers locally.**

منصة عربية هادئة لطلبة العلم والباحثين في التفسير، مرتبطة مباشرةً بالخادم الرسمي لمركز تفسير للدراسات القرآنية عبر بروتوكول **MCP**، وتجمع بين مقارنة التفاسير، والتحليل اللغوي والإعرابي، واستقراء الجذور، ومحرر مسودات الأبحاث وخطط الدروس مع التوثيق الأكاديمي التلقائي.

---

## Features · أبرز المزايا

- **Home & Tool Guide (الرئيسية ودليل الأدوات):** Clear Arabic overview explaining what each tool does and when a researcher needs it, with live Quran statistics.
- **Side-by-Side Comparison (المقارنة):**
  - Compare **1 to 4 tafsirs** side by side (or stacked) for any ayah across the 114 surahs.
  - Live source coverage detector showing which of the **36 sources** cover the selected ayah.
  - Click any word in the ayah for its **meaning, i‘rab, morphology (sarf), root, and frequency**.
  - Dedicated tabs for **full ayah i‘rab**, **asbab al-nuzool** (with verified quick samples when an ayah has none), and **qeraat variants**.
  - Automatic pagination for long tafsir entries.
- **Research & Root Search (الاستقراء):**
  - Fast full-text search across the Quran with highlighted snippets.
  - **Parallel multi-tafsir search** (1–3 Arabic tafsir sources simultaneously).
  - **Root statistics & surah distribution map** with bar counts and jump-to-ayah links.
- **Scholarly Tools (الأدوات):**
  - **Mushaf Page Fawaed (1–604):** Displays the exact **juz, surah name(s), and ayah range(s)** on every page (including multi-surah pages such as page 604).
  - **Surah Card:** Statistics, objectives (مقاصد السورة), introduction, and **collapsible virtues (فضائل السورة)** with a footnote visibility toggle for comfortable reading.
  - **Sources Library:** Searchable and filterable catalog of **28 tafsirs** and **8 Quranic sciences** with language and coverage metadata.
- **Source-Grounded AI Assistant (المساعد البحثي):**
  - Answers questions strictly by calling live Tafsir MCP tools and shows the exact **tool-call trace** for verification.
  - Automatic model fallback for higher reliability (`gemini-2.5-flash` → `gemini-3.1-flash-lite` → `gemini-4-hydrogen`).
  - Chat history is saved locally across page switches and reloads.
- **Projects & Rich Research Editor (المشاريع والمحرر):**
  - Local folders saved privately in your browser (`localStorage`) — **no login required**, with **JSON backup export/import**.
  - Full RTL rich-text editor: headings, font size selector (`١٢–٢٨`) with grow/shrink buttons, bold/italic/underline/highlight, Arabic-Indic numbered and bulleted lists, alignment, undo/redo, dividers, Quran verse blocks, quote blocks, ready templates (خطة درس، ورقة بحثية، تحرير مسألة), and focus mode.
  - One-click quote insertion with auto-generated **academic footnotes and bibliography**.
  - Direct **PDF download**, **standalone print-ready HTML export**, and **TXT export**.
- **Reading Comfort:** Dual theme — warm ivory parchment (light) and calm matte charcoal-umber (dark).
- **MCP Integration Modal:** Quiet footer link (**إعدادات ربط الخادم (MCP)**) with connection status, reconnect control, ready snippets for Claude Desktop / Claude Code / Cursor / cURL, and a direct 17-tool tester.

---

## How to Use · طريقة الاستخدام

1. **Explore & Compare:** Open **المقارنة**, pick a surah and ayah, choose up to 4 tafsirs, or click any word for morphological and grammatical analysis.
2. **Search & Trace Roots:** Use **الاستقراء** to search Quranic phrases, compare keyword occurrences across up to 3 tafsirs at once, or visualize a linguistic root across surahs.
3. **Save Cited Quotes:** On any ayah, tafsir, fawaed item, search result, or assistant answer, click **حفظ في مشروع** (Save to Project) or **نسخ بالحاشية** (Copy with Citation).
4. **Draft & Export:** Open **المشاريع**, switch to **محرر البحث وخطة الدرس**, start from a template or insert your saved quotes, then export as **PDF**, **صفحة طباعة (HTML)**, or **TXT**.
5. **Ask the Assistant:** Open **المساعد** to ask comparative or analytical questions backed by live server tool calls (requires `GEMINI_API_KEY`).

---

## Installation & Local Setup · التثبيت والتشغيل المحلي

### Requirements · المتطلبات
- **Node.js** `v18+` (recommended `v20+`)
- **npm** (included with Node.js)

### 1. Clone the repository · استنساخ المستودع
```bash
git clone https://github.com/YOUR_USERNAME/maktab-albahith.git
cd maktab-albahith
```

### 2. Install dependencies · تثبيت الحزم
```bash
npm install
```

### 3. Configure environment variables · إعداد متغيرات البيئة
Copy the example file to create your local `.env` file:

```bash
cp .env.example .env
```

Open `.env` and set your Gemini API key (see the next section for how to obtain it):

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY_HERE"
APP_URL="http://localhost:3000"
```

### 4. Run the development server · تشغيل التطبيق
```bash
npm run dev
```

Open your browser at:
```
http://localhost:3000
```

### Available Scripts · الأوامر المتاحة
| Command | Description |
| --- | --- |
| `npm run dev` | Starts the Express + Vite development server on port `3000` |
| `npm run build` | Builds the frontend bundle into `dist/` |
| `npm run start` | Runs the production server (`node server.ts`) |
| `npm run lint` | Runs TypeScript type-checking (`tsc --noEmit`) |

---

## How to Add Your AI API Key · إضافة مفتاح الذكاء الاصطناعي

> **Note:** All core features — tafsir comparison, search, root mapping, Mushaf page fawaed, surah cards, sources library, projects, rich editor, and PDF export — work **without any API key**. You only need `GEMINI_API_KEY` to enable the **AI Research Assistant (المساعد البحثي)**.

### Steps · الخطوات
1. Go to **[Google AI Studio](https://aistudio.google.com/apikey)** and sign in with your Google account.
2. Click **Create API key** and copy the generated key.
3. Open your local `.env` file in the project root and paste the key:
   ```env
   GEMINI_API_KEY="AIza..."
   ```
4. Save the file and restart the server (`npm run dev`).
5. **Security reminder:** Never commit your `.env` file or share your API key publicly on GitHub. Make sure `.env` stays listed in `.gitignore`.

The API key is used **strictly on the backend** (`/api/chat` in `server.ts` and `server/geminiTafsir.ts`) and is never exposed to the browser or requested in the UI.

---

## Tech Stack · التقنيات المستخدمة

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Typography:** Amiri (Quranic display), IBM Plex Sans Arabic (UI & reading), IBM Plex Mono (tabular numerals)
- **Backend:** Express + `tsx` serving API routes and the MCP proxy client
- **Exports:** `jspdf` & `html2canvas` (with RTL Arabic list normalization) + standalone printable HTML
- **AI Integration:** `@google/genai` with live MCP function calling
- **Data Sources:**
  - **Tafsir MCP Server** (`https://mcp.tafsir.net/mcp`) — official server by Tafsir Center for Quranic Studies (مركز تفسير للدراسات القرآنية)
  - **Al-Quran Cloud API** (`https://api.alquran.cloud/v1/page/{page}/quran-uthmani`) — cached server-side for exact Mushaf page surah names and ayah ranges

---

## Privacy & Local Storage · الخصوصية والحفظ المحلي

- All research projects, saved quotes, notes, draft papers, theme preference, and assistant chat history are stored locally in your browser's `localStorage`.
- Use the **تصدير نسخة احتياطية** (Export Backup) button inside **المشاريع** regularly to download a JSON backup of your research.

---

## Credits · الشكر والتقدير

Verified Quranic text, tafsirs, linguistic analysis, qeraat, asbab al-nuzool, and Quranic sciences data are provided via the official **Tafsir MCP** server maintained by **Tafsir Center for Quranic Studies (مركز تفسير للدراسات القرآنية)**.
