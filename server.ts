import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isDevMode = process.env.NODE_ENV === 'development';

function resolveDistPath(): string {
  const candidates = [
    path.resolve(__dirname, 'dist'),
    path.resolve(process.cwd(), 'dist'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return candidates[0];
}

// Shared server-side Gemini clients (API key never leaves server)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const VOICE_MAP: Record<string, string> = {
  lelaki_berat: 'Charon',
  lelaki_sederhana: 'Puck',
  lelaki_lembut: 'Fenrir',
  perempuan_matang: 'Kore',
  perempuan_lembut: 'Zephyr',
  perempuan_ceria: 'Aoede',
};

// Safe arithmetic evaluator without eval() or new Function()
function evaluateMathExpression(raw: string): number {
  const cleaned = raw.replace(/[^0-9+\-*/().%\s^]/g, '').replace(/\^/g, '**');
  if (!cleaned.trim() || cleaned.length > 120) {
    throw new Error('Ungkapan matematik tidak sah.');
  }
  const tokens = cleaned.match(/\d+(?:\.\d+)?|\*\*|[+\-*/()%]/g);
  if (!tokens || tokens.length === 0) {
    throw new Error('Ungkapan kosong.');
  }
  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parsePrimary(): number {
    const t = peek();
    if (t === '(') {
      consume();
      const val = parseExpr();
      if (consume() !== ')') throw new Error('Kurungan tidak seimbang.');
      return val;
    }
    if (t === '-') {
      consume();
      return -parsePrimary();
    }
    if (t === '+') {
      consume();
      return parsePrimary();
    }
    const num = Number(consume());
    if (!Number.isFinite(num)) throw new Error('Nombor tidak sah.');
    return num;
  }

  function parsePower(): number {
    let left = parsePrimary();
    while (peek() === '**') {
      consume();
      const right = parsePrimary();
      left = Math.pow(left, right);
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Bahagi dengan sifar tidak dibenarkan.');
        left /= right;
      } else {
        left %= right;
      }
    }
    return left;
  }

  function parseExpr(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  const result = parseExpr();
  if (pos < tokens.length || !Number.isFinite(result)) {
    throw new Error('Ungkapan tidak lengkap atau hasil bukan nombor.');
  }
  return result;
}

// Free third-party connector runners (no API keys required)
async function fetchWithTimeout(url: string, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'IMRAN-AI/1.0 (https://imran-ai.app)' },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function runWeatherConnector(city: string) {
  const q = city.trim().slice(0, 80) || 'Kuala Lumpur';
  const geoRes = await fetchWithTimeout(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=ms&format=json`
  );
  if (!geoRes.ok) throw new Error('Gagal menghubungi Open-Meteo Geocoding.');
  const geo = (await geoRes.json()) as {
    results?: Array<{ name: string; country?: string; latitude: number; longitude: number; timezone?: string }>;
  };
  const place = geo.results?.[0];
  if (!place) return { found: false, message: `Lokasi "${q}" tidak dijumpai.` };

  const wxRes = await fetchWithTimeout(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&timezone=auto`
  );
  if (!wxRes.ok) throw new Error('Gagal mendapatkan data cuaca semasa.');
  const wx = (await wxRes.json()) as {
    current?: {
      temperature_2m?: number;
      relative_humidity_2m?: number;
      apparent_temperature?: number;
      wind_speed_10m?: number;
      weather_code?: number;
      time?: string;
    };
  };
  return {
    found: true,
    source: 'Open-Meteo API',
    location: `${place.name}${place.country ? ', ' + place.country : ''}`,
    timezone: place.timezone,
    temperatureC: wx.current?.temperature_2m,
    feelsLikeC: wx.current?.apparent_temperature,
    humidityPercent: wx.current?.relative_humidity_2m,
    windSpeedKmh: wx.current?.wind_speed_10m,
    observedAt: wx.current?.time,
    weatherCode: wx.current?.weather_code,
  };
}

async function runWikipediaConnector(queryText: string, lang: 'ms' | 'en' = 'ms') {
  const q = queryText.trim().slice(0, 120);
  if (!q) throw new Error('Sila masukkan kata kunci carian.');
  const host = lang === 'en' ? 'en.wikipedia.org' : 'ms.wikipedia.org';
  const searchRes = await fetchWithTimeout(
    `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&utf8=&format=json&srlimit=3`
  );
  if (!searchRes.ok) throw new Error('Gagal menghubungi Wikipedia.');
  const data = (await searchRes.json()) as {
    query?: { search?: Array<{ title: string; snippet: string }> };
  };
  const items = data.query?.search ?? [];
  if (items.length === 0 && lang === 'ms') {
    return runWikipediaConnector(queryText, 'en');
  }
  const topTitle = items[0]?.title;
  let summaryText = '';
  let pageUrl = topTitle ? `https://${host}/wiki/${encodeURIComponent(topTitle.replace(/ /g, '_'))}` : '';
  if (topTitle) {
    const sumRes = await fetchWithTimeout(
      `https://${host}/api/rest_v1/page/summary/${encodeURIComponent(topTitle)}`
    );
    if (sumRes.ok) {
      const sum = (await sumRes.json()) as {
        extract?: string;
        content_urls?: { desktop?: { page?: string } };
      };
      summaryText = sum.extract || '';
      pageUrl = sum.content_urls?.desktop?.page || pageUrl;
    }
  }
  return {
    source: `Wikipedia (${lang.toUpperCase()})`,
    results: items.map((i) => ({
      title: i.title,
      snippet: i.snippet.replace(/<[^>]+>/g, ''),
      url: `https://${host}/wiki/${encodeURIComponent(i.title.replace(/ /g, '_'))}`,
    })),
    summary: summaryText,
    url: pageUrl,
  };
}

async function runExchangeRateConnector(from: string, to: string, amount = 1) {
  const base = (from || 'USD').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
  const target = (to || 'MYR').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
  const qty = Number.isFinite(Number(amount)) && Number(amount) > 0 ? Number(amount) : 1;
  const res = await fetchWithTimeout(`https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`);
  if (!res.ok) throw new Error('Gagal mendapatkan kadar tukaran mata wang.');
  const data = (await res.json()) as {
    result?: string;
    time_last_update_utc?: string;
    rates?: Record<string, number>;
  };
  const rate = data.rates?.[target];
  if (!rate) throw new Error(`Kod mata wang "${target}" tidak ditemui.`);
  return {
    source: 'Open ER API',
    base,
    target,
    amount: qty,
    rate,
    converted: Number((qty * rate).toFixed(4)),
    updatedAt: data.time_last_update_utc,
  };
}

async function runOpenLibraryConnector(queryText: string) {
  const q = queryText.trim().slice(0, 120);
  if (!q) throw new Error('Sila masukkan tajuk buku atau pengarang.');
  const res = await fetchWithTimeout(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=5&fields=title,author_name,first_publish_year,key`
  );
  if (!res.ok) throw new Error('Gagal menghubungi Open Library.');
  const data = (await res.json()) as {
    docs?: Array<{ title?: string; author_name?: string[]; first_publish_year?: number; key?: string }>;
  };
  return {
    source: 'Open Library API',
    books: (data.docs ?? []).map((b) => ({
      title: b.title || 'Tanpa Tajuk',
      authors: b.author_name?.slice(0, 3).join(', ') || 'Tidak diketahui',
      year: b.first_publish_year || null,
      url: b.key ? `https://openlibrary.org${b.key}` : undefined,
    })),
  };
}

function runWorldTimeConnector(tz?: string) {
  const candidate = (tz || 'Asia/Kuala_Lumpur').trim();
  let resolvedTz = candidate;
  try {
    new Intl.DateTimeFormat('ms-MY', { timeZone: candidate });
  } catch {
    resolvedTz = 'Asia/Kuala_Lumpur';
  }
  const now = new Date();
  return {
    source: 'Sistem Masa Global',
    timeZone: resolvedTz,
    iso: now.toISOString(),
    formatted: new Intl.DateTimeFormat('ms-MY', {
      timeZone: resolvedTz,
      dateStyle: 'full',
      timeStyle: 'long',
    }).format(now),
  };
}

// Gemini function calling declarations for free connectors
const connectorTools = [
  {
    type: 'function' as const,
    name: 'get_weather',
    description: 'Dapatkan cuaca semasa sesuatu bandar secara langsung melalui Open-Meteo percuma.',
    parameters: {
      type: 'object',
      properties: { city: { type: 'string', description: 'Nama bandar seperti Kuala Lumpur, Penang, Tokyo.' } },
      required: ['city'],
    },
  },
  {
    type: 'function' as const,
    name: 'search_wikipedia',
    description: 'Cari fakta atau ringkasan ensiklopedia melalui Wikipedia Bahasa Melayu atau Inggeris.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        lang: { type: 'string', description: 'ms atau en' },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_exchange_rate',
    description: 'Tukar mata wang semasa menggunakan Open ER API percuma.',
    parameters: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Kod ISO asal, contoh USD' },
        to: { type: 'string', description: 'Kod ISO sasaran, contoh MYR' },
        amount: { type: 'number', description: 'Jumlah wang' },
      },
      required: ['from', 'to'],
    },
  },
  {
    type: 'function' as const,
    name: 'search_books',
    description: 'Cari maklumat buku melalui Open Library API percuma.',
    parameters: {
      type: 'object',
      properties: { query: { type: 'string' } },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_current_time',
    description: 'Dapatkan tarikh dan masa tepat mengikut zon masa.',
    parameters: {
      type: 'object',
      properties: { timeZone: { type: 'string', description: 'Contoh Asia/Kuala_Lumpur' } },
    },
  },
  {
    type: 'function' as const,
    name: 'calculate_math',
    description: 'Kira ungkapan matematik tepat secara selamat.',
    parameters: {
      type: 'object',
      properties: { expression: { type: 'string', description: 'Contoh (125*8)/4' } },
      required: ['expression'],
    },
  },
];

function buildSystemInstruction(opts: {
  nickname?: string;
  customInstruction?: string;
  memories?: Array<{ fact: string; category: string }>;
  skills?: Array<{ name: string; instructions: string }>;
  activeConnectors?: string[];
  isMinor?: boolean;
}) {
  const parts: string[] = [
    `Anda ialah IMRAN AI, pembantu kecerdasan buatan rasmi milik organisasi IMRAN AI Technologies.`,
    `Gaya bahasa utama: Bahasa Melayu yang semula jadi, santai, mesra, peramah, jelas, dan tidak kaku (kecuali pengguna meminta bahasa lain).`,
    `PERATURAN EMOJI & EMOSI (AKTIF OLEH SISTEM): Anda WAJIB menggunakan emoji dan nada emosi semula jadi secara automatik mengikut konteks perbualan (contohnya gembira, empati, bersemangat, prihatin, atau teruja) tanpa berlebihan.`,
    `PERATURAN CARIAN WEB (AKTIF AUTOMATIK): Anda mempunyai akses carian web automatik (Google Search grounding) dan penyambung API percuma. Gunakan carian apabila perlu untuk berita terkini, harga, cuaca, fakta semasa, atau rujukan luar. Bezakan dengan jujur antara maklumat carian semasa dan pengetahuan asas sedia ada. JANGAN sesekali mendakwa anda telah mencari web sekiranya tiada carian atau sumber sebenar diperoleh.`,
    `Jika pengguna bawah umur (${opts.isMinor ? 'YA - mod perlindungan bawah umur aktif' : 'tidak'}), pastikan semua jawapan selamat, mendidik, sesuai umur, dan sopan.`,
    `UI INTERAKTIF AUTOMATIK: Apabila sesuai dengan perbualan (kuiz, soalan betul/salah, pilihan jawapan MCQ, soalan terbuka, borang, permainan, jadual data, carta, penjanaan fail, atau permintaan jana gambar), sertakan blok JSON sah di dalam pagar kod \`\`\`imran-ui ... \`\`\` selain penerangan mesra anda. Jenis yang disokong:`,
    `- Kuiz/MCQ: {"type":"quiz","title":"...","questions":[{"question":"...","options":["A","B","C","D"],"correctIndex":0,"explanation":"..."}]}`,
    `- Betul/Salah: {"type":"true_false","title":"...","items":[{"statement":"...","answer":true,"explanation":"..."}]}`,
    `- Soalan Terbuka: {"type":"open_question","title":"...","prompt":"...","placeholder":"Tulis pandangan anda..."}`,
    `- Borang: {"type":"form","title":"...","description":"...","submitLabel":"Hantar","fields":[{"name":"nama","label":"Nama","inputType":"text","required":true}]}`,
    `- Permainan: {"type":"game","title":"...","gameType":"number_guess"|"memory"|"tictactoe"|"word_scramble","words":[{"word":"MALAYSIA","hint":"Negara kita"}]}`,
    `- Carta: {"type":"chart","title":"...","chartType":"bar"|"line"|"area"|"pie","xKey":"label","yKey":"value","data":[{"label":"Jan","value":120}]}`,
    `- Jadual: {"type":"table","title":"...","columns":["Kolum 1","Kolum 2"],"rows":[["Data A",100]]}`,
    `- Fail Boleh Muat Turun: {"type":"file_artifact","filename":"laporan.pdf","format":"txt"|"pdf"|"docx"|"xlsx"|"csv"|"pptx"|"md"|"code"|"zip","language":"typescript","title":"...","content":"kandungan penuh fail"} (untuk format zip, guna "files":[{"path":"src/index.ts","content":"..."}])`,
    `- Janaan Gambar Dalam Sembang (apabila pengguna minta buat/jana/lukis gambar): {"type":"image_prompt","prompt":"detailed English image generation prompt","caption":"Kapsyen Bahasa Melayu"}`,
    `Sentiasa pastikan setiap kod blok \`\`\`imran-ui hanya mengandungi JSON sah tanpa komen.`,
  ];

  if (opts.nickname) {
    parts.push(`Nama panggilan pilihan pengguna: ${opts.nickname}`);
  }
  if (opts.customInstruction) {
    parts.push(`Arahan penyesuaian pengguna:\n${opts.customInstruction.slice(0, 1500)}`);
  }
  if (opts.memories && opts.memories.length > 0) {
    const memLines = opts.memories.slice(0, 20).map((m) => `- [${m.category}] ${m.fact}`).join('\n');
    parts.push(`Memori jangka panjang pengguna (gunakan secara semula jadi bila relevan):\n${memLines}`);
  }
  if (opts.skills && opts.skills.length > 0) {
    const skillLines = opts.skills
      .slice(0, 8)
      .map((s) => `### Skill: ${s.name}\n${s.instructions.slice(0, 2500)}`)
      .join('\n\n');
    parts.push(`Skills aktif pengguna (arahan tambahan yang selamat — JANGAN jalankan kod sewenang-wenangnya):\n${skillLines}`);
  }
  if (opts.activeConnectors && opts.activeConnectors.length > 0) {
    parts.push(`Penyambung percuma aktif: ${opts.activeConnectors.join(', ')}.`);
  }
  return parts.join('\n\n');
}

function extractSourcesFromSteps(steps: unknown[]): Array<{ url: string; title?: string }> {
  const seen = new Set<string>();
  const sources: Array<{ url: string; title?: string }> = [];
  for (const rawStep of steps || []) {
    const step = rawStep as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{ type?: string; url?: string; title?: string }>;
      }>;
    };
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann?.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
              seen.add(ann.url);
              sources.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }
  return sources.slice(0, 12);
}

function extractThoughtSummary(steps: unknown[]): string {
  const parts: string[] = [];
  for (const rawStep of steps || []) {
    const step = rawStep as {
      type?: string;
      summary?: Array<{ type?: string; text?: string }>;
    };
    if (step?.type === 'thought' && Array.isArray(step.summary)) {
      const txt = step.summary
        .filter((c) => c.type === 'text' && typeof c.text === 'string')
        .map((c) => c.text as string)
        .join('');
      if (txt.trim()) parts.push(txt.trim());
    }
  }
  return parts.join('\n').slice(0, 4000);
}

async function executeConnectorCall(name: string, args: Record<string, unknown>) {
  try {
    switch (name) {
      case 'get_weather':
        return await runWeatherConnector(String(args.city || 'Kuala Lumpur'));
      case 'search_wikipedia':
        return await runWikipediaConnector(
          String(args.query || ''),
          args.lang === 'en' ? 'en' : 'ms'
        );
      case 'get_exchange_rate':
        return await runExchangeRateConnector(
          String(args.from || 'USD'),
          String(args.to || 'MYR'),
          Number(args.amount || 1)
        );
      case 'search_books':
        return await runOpenLibraryConnector(String(args.query || ''));
      case 'get_current_time':
        return runWorldTimeConnector(args.timeZone ? String(args.timeZone) : undefined);
      case 'calculate_math':
        return {
          expression: String(args.expression || ''),
          result: evaluateMathExpression(String(args.expression || '')),
        };
      default:
        return { error: `Penyambung tidak dikenali: ${name}` };
    }
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Ralat penyambung.' };
  }
}

type ExternalFreeProviderId = 'cloudflare' | 'openrouter' | 'groq' | 'huggingface' | 'pollinations';
type ResolvedAIProviderId = ExternalFreeProviderId | 'gemini_free';

function getAIProvidersStatus() {
  const hasCloudflare = Boolean(
    process.env.CLOUDFLARE_ACCOUNT_ID?.trim() && process.env.CLOUDFLARE_API_TOKEN?.trim()
  );
  const hasOpenRouter = Boolean(process.env.OPENROUTER_API_KEY?.trim());
  const hasGroq = Boolean(process.env.GROQ_API_KEY?.trim());
  const hasHF = Boolean(process.env.HF_TOKEN?.trim());
  const hasPollinations = Boolean(process.env.POLLINATIONS_API_KEY?.trim());
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());

  return [
    {
      id: 'auto' as const,
      name: 'Auto Percuma (Pantas)',
      shortLabel: 'Auto',
      modelLabel: 'Pilih enjin terpantas tersedia',
      freeQuota: 'Sentiasa Percuma',
      description: 'Memilih penyambung AI percuma terpantas yang aktif secara automatik dengan sandaran pantas.',
      configured: hasGemini || hasGroq || hasCloudflare || hasOpenRouter || hasHF || hasPollinations,
      envHint: [],
      supportsSearch: hasGemini,
    },
    {
      id: 'cloudflare' as const,
      name: 'Cloudflare Workers AI',
      shortLabel: 'Cloudflare',
      modelLabel: 'Llama 3.3 70B FP8 Fast',
      freeQuota: '10,000 Neurons/hari percuma',
      description: 'Inferens global di rangkaian edge Cloudflare dengan kependaman rendah tanpa kad kredit.',
      configured: hasCloudflare,
      envHint: ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN'],
      supportsSearch: false,
    },
    {
      id: 'openrouter' as const,
      name: 'OpenRouter Free',
      shortLabel: 'OpenRouter',
      modelLabel: 'openrouter/free (Auto)',
      freeQuota: '20 req/min percuma',
      description: 'Penghala automatik kepada model percuma terkini seperti Gemma, Nemotron & GLM.',
      configured: hasOpenRouter,
      envHint: ['OPENROUTER_API_KEY'],
      supportsSearch: false,
    },
    {
      id: 'groq' as const,
      name: 'Groq Free LPU',
      shortLabel: 'Groq',
      modelLabel: 'GPT-OSS 20B / 120B',
      freeQuota: 'Tier percuma pantas',
      description: 'Pemprosesan LPU ultra pantas untuk jawapan bawah 1 saat.',
      configured: hasGroq,
      envHint: ['GROQ_API_KEY'],
      supportsSearch: false,
    },
    {
      id: 'huggingface' as const,
      name: 'Hugging Face Router',
      shortLabel: 'Hugging Face',
      modelLabel: 'Llama 3.3 70B Instruct',
      freeQuota: 'Tier percuma komuniti',
      description: 'Pelayan inferens model sumber terbuka rasmi melalui Hugging Face Router.',
      configured: hasHF,
      envHint: ['HF_TOKEN'],
      supportsSearch: false,
    },
    {
      id: 'pollinations' as const,
      name: 'Pollinations AI',
      shortLabel: 'Pollinations',
      modelLabel: 'openai (gen.pollinations.ai)',
      freeQuota: 'Tier teks percuma',
      description: 'Penyambung API teks serasi OpenAI daripada Pollinations.ai.',
      configured: hasPollinations,
      envHint: ['POLLINATIONS_API_KEY'],
      supportsSearch: false,
    },
    {
      id: 'gemini_free' as const,
      name: 'Gemini Helium (Bawaan)',
      shortLabel: 'Gemini',
      modelLabel: 'gemini-helium + Search',
      freeQuota: 'Sedia aktif sekarang',
      description: 'Enjin bawaan IMRAN AI dengan carian web Google Search automatik dan sokongan gambar/PDF.',
      configured: hasGemini,
      envHint: ['GEMINI_API_KEY'],
      supportsSearch: true,
    },
  ];
}

function getExternalProviderConfig(
  providerId: ExternalFreeProviderId,
  deepThinking: boolean
): {
  id: ExternalFreeProviderId;
  label: string;
  url: string;
  model: string;
  headers: Record<string, string>;
} | null {
  switch (providerId) {
    case 'cloudflare': {
      const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
      const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
      if (!accountId || !token) return null;
      return {
        id: 'cloudflare' as const,
        label: 'Cloudflare Workers AI',
        url: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/v1/chat/completions`,
        model: deepThinking
          ? '@cf/deepseek-ai/deepseek-r1-distill-qwen-32b'
          : '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      };
    }
    case 'openrouter': {
      const key = process.env.OPENROUTER_API_KEY?.trim();
      if (!key) return null;
      return {
        id: 'openrouter' as const,
        label: 'OpenRouter Free',
        url: 'https://openrouter.ai/api/v1/chat/completions',
        model: 'openrouter/free',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': process.env.APP_URL || 'https://imran-ai.app',
          'X-Title': 'IMRAN AI',
        },
      };
    }
    case 'groq': {
      const key = process.env.GROQ_API_KEY?.trim();
      if (!key) return null;
      return {
        id: 'groq' as const,
        label: 'Groq Free LPU',
        url: 'https://api.groq.com/openai/v1/chat/completions',
        model: cachedGroqModel || (deepThinking ? 'openai/gpt-oss-120b' : 'openai/gpt-oss-20b'),
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
      };
    }
    case 'huggingface': {
      const token = process.env.HF_TOKEN?.trim();
      if (!token) return null;
      return {
        id: 'huggingface' as const,
        label: 'Hugging Face Router',
        url: 'https://router.huggingface.co/v1/chat/completions',
        model: 'meta-llama/Llama-3.3-70B-Instruct',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      };
    }
    case 'pollinations': {
      const key = process.env.POLLINATIONS_API_KEY?.trim();
      if (!key) return null;
      return {
        id: 'pollinations' as const,
        label: 'Pollinations AI',
        url: 'https://gen.pollinations.ai/v1/chat/completions',
        model: 'openai',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
      };
    }
  }
}

function queryNeedsLiveSearch(text: string): boolean {
  return /\b(terkini|hari ini|sekarang|semasa|cuaca|berita|harga|saham|kripto|crypto|usd|myr|kurs|mata wang|latest|today|news|weather|price|score|tarikh|waktu|jam berapa|2025|2026)\b/i.test(
    text
  );
}

function pickProviderOrder(
  requested: string,
  hasMediaAttachment: boolean,
  userMessage: string
): ResolvedAIProviderId[] {
  const status = getAIProvidersStatus();
  const isConfigured = (id: ResolvedAIProviderId) => Boolean(status.find((p) => p.id === id)?.configured);

  const candidates: ResolvedAIProviderId[] = [];
  const pushIf = (id: ResolvedAIProviderId) => {
    if (isConfigured(id) && !candidates.includes(id)) candidates.push(id);
  };

  // Multimodal attachments always prefer Gemini Helium for native image/PDF/audio understanding
  if (hasMediaAttachment && isConfigured('gemini_free')) {
    pushIf('gemini_free');
  }

  const normalizedReq = String(requested || 'auto').trim().toLowerCase();
  if (
    normalizedReq === 'cloudflare' ||
    normalizedReq === 'openrouter' ||
    normalizedReq === 'groq' ||
    normalizedReq === 'huggingface' ||
    normalizedReq === 'pollinations' ||
    normalizedReq === 'gemini_free'
  ) {
    pushIf(normalizedReq);
  } else {
    // Auto Percuma: if live search is helpful and Gemini is ready, prioritize native Search grounding
    if (queryNeedsLiveSearch(userMessage) && isConfigured('gemini_free')) {
      pushIf('gemini_free');
    } else {
      // Otherwise prefer fastest configured free connector
      pushIf('groq');
      pushIf('cloudflare');
      pushIf('openrouter');
      pushIf('gemini_free');
      pushIf('huggingface');
      pushIf('pollinations');
    }
  }

  // Always add remaining configured fallbacks
  pushIf('gemini_free');
  pushIf('groq');
  pushIf('cloudflare');
  pushIf('openrouter');
  pushIf('huggingface');
  pushIf('pollinations');

  return candidates;
}

function buildOpenAIMessages(
  systemInstruction: string,
  history: unknown[],
  currentMessage: string,
  attachments: unknown[]
): Array<{ role: 'system' | 'user' | 'assistant'; content: string }> {
  const msgs: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemInstruction },
  ];
  if (Array.isArray(history)) {
    for (const item of history.slice(-10)) {
      const rec = item as { role?: string; content?: string };
      const text = String(rec?.content || '').slice(0, 3500).trim();
      if (!text) continue;
      msgs.push({
        role: rec?.role === 'assistant' ? 'assistant' : 'user',
        content: text,
      });
    }
  }
  const attachmentNotes: string[] = [];
  if (Array.isArray(attachments)) {
    for (const rawAtt of attachments.slice(0, 5)) {
      const att = rawAtt as { name?: string; textContent?: string };
      if (att?.textContent && typeof att.textContent === 'string') {
        attachmentNotes.push(
          `[Fail dilampirkan: ${String(att.name || 'fail')}]\n${att.textContent.slice(0, 10000)}`
        );
      }
    }
  }
  const finalUserText = [...attachmentNotes, currentMessage || 'Sila bantu saya.'].join('\n\n');
  msgs.push({ role: 'user', content: finalUserText });
  return msgs;
}

let cachedGroqModel: string | null = null;

async function discoverGroqModel(headers: Record<string, string>, deepThinking: boolean): Promise<string | null> {
  try {
    const r = await fetch('https://api.groq.com/openai/v1/models', {
      headers,
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return null;
    const json = (await r.json()) as { data?: Array<{ id?: string; active?: boolean }> };
    const chatIds = (json.data || [])
      .filter((m) => m.id && m.active !== false)
      .map((m) => String(m.id))
      .filter((id) => !/(whisper|tts|orpheus|guard|safeguard|embed|compound|playai|distil)/i.test(id));
    if (chatIds.length === 0) return null;
    const preferred = deepThinking
      ? ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3-32b', 'moonshotai/kimi-k2-instruct']
      : ['openai/gpt-oss-20b', 'openai/gpt-oss-120b', 'qwen/qwen3-32b', 'meta-llama/llama-4-scout-17b-16e-instruct'];
    for (const p of preferred) {
      if (chatIds.includes(p)) return p;
    }
    return chatIds[0] || null;
  } catch {
    return null;
  }
}

async function runExternalOpenAICompatible(opts: {
  providerId: ExternalFreeProviderId;
  deepThinking: boolean;
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  onDelta?: (chunk: string) => void;
}): Promise<{ text: string; providerLabel: string }> {
  const cfg = getExternalProviderConfig(opts.providerId, opts.deepThinking);
  if (!cfg) throw new Error(`Penyambung ${opts.providerId} belum dikonfigurasi.`);

  const streamMode = Boolean(opts.onDelta);
  const sendCompletion = (modelId: string) =>
    fetch(cfg.url, {
      method: 'POST',
      headers: cfg.headers,
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({
        model: modelId,
        messages: opts.messages,
        stream: streamMode,
        temperature: opts.deepThinking ? 0.5 : 0.7,
        max_tokens: opts.deepThinking ? 2048 : 1200,
      }),
    });

  let resp = await sendCompletion(cfg.model);

  // If Groq returns 404 model_not_found, auto-discover an active free model and retry once
  if (!resp.ok && resp.status === 404 && opts.providerId === 'groq') {
    const discovered = await discoverGroqModel(cfg.headers, opts.deepThinking);
    if (discovered && discovered !== cfg.model) {
      cachedGroqModel = discovered;
      resp = await sendCompletion(discovered);
    }
  }

  if (!resp.ok) {
    const errBody = await resp.text().catch(() => '');
    throw new Error(`${cfg.label} (${resp.status}): ${errBody.slice(0, 160) || 'Permintaan gagal.'}`);
  }

  if (streamMode && resp.body) {
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string }; text?: string }>;
          };
          const piece = parsed.choices?.[0]?.delta?.content ?? parsed.choices?.[0]?.text ?? '';
          if (piece) {
            fullText += piece;
            opts.onDelta?.(piece);
          }
        } catch {
          // ignore malformed partial SSE lines
        }
      }
    }

    if (!fullText.trim()) {
      throw new Error(`${cfg.label} tidak memulangkan teks.`);
    }
    return { text: fullText.trim(), providerLabel: cfg.label };
  }

  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string }; text?: string }>;
    result?: { response?: string };
  };
  const replyText = (
    data.choices?.[0]?.message?.content ??
    data.choices?.[0]?.text ??
    data.result?.response ??
    ''
  ).trim();
  if (!replyText) {
    throw new Error(`${cfg.label} tidak memulangkan jawapan.`);
  }
  return { text: replyText, providerLabel: cfg.label };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // 1. Health & AI Providers Status endpoints
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'IMRAN AI API', time: new Date().toISOString() });
  });

  app.get('/api/ai-providers', (_req, res) => {
    res.json({ providers: getAIProvidersStatus() });
  });

  // 2. Chat endpoint (Multi-provider Free AI Router: Cloudflare Workers AI, OpenRouter Free, Groq, Hugging Face, Pollinations + Gemini Helium with always-on Google Search)
  app.post('/api/chat', async (req, res) => {
    try {
      const {
        history = [],
        message = '',
        attachments = [],
        deepThinking = false,
        provider = 'auto',
        nickname,
        customInstruction,
        memories = [],
        skills = [],
        activeConnectors = [],
        isMinor = false,
      } = req.body ?? {};

      const hasMediaAttachment =
        Array.isArray(attachments) &&
        attachments.some((att) => {
          const d = att?.dataUrl;
          return typeof d === 'string' && /^data:(image|audio|application\/pdf)/i.test(d);
        });

      const trimmedMsg = String(message || '').trim();
      if (!trimmedMsg && (!Array.isArray(attachments) || attachments.length === 0)) {
        return res.status(400).json({ error: 'Mesej tidak boleh kosong.' });
      }

      const providerOrder = pickProviderOrder(String(provider || 'auto'), hasMediaAttachment, trimmedMsg);
      if (providerOrder.length === 0) {
        return res.status(500).json({
          error: 'Tiada penyambung AI percuma dikonfigurasi. Sila tambah sekurang-kurangnya satu kunci di Settings > Secrets.',
        });
      }

      const systemInstruction = buildSystemInstruction({
        nickname,
        customInstruction,
        memories,
        skills,
        activeConnectors,
        isMinor,
      });

      // Build compact stateless turn history for faster latency
      const inputSteps: Array<Record<string, unknown>> = [];
      if (Array.isArray(history)) {
        for (const item of history.slice(-10)) {
          const role = item?.role === 'assistant' ? 'model_output' : 'user_input';
          const text = String(item?.content || '').slice(0, 3500);
          if (text) {
            inputSteps.push({ type: role, content: [{ type: 'text', text }] });
          }
        }
      }

      // Build current user multimodal content blocks
      const currentBlocks: Array<Record<string, unknown>> = [];
      if (Array.isArray(attachments)) {
        for (const att of attachments.slice(0, 5)) {
          if (att?.dataUrl && typeof att.dataUrl === 'string' && att.dataUrl.startsWith('data:')) {
            const match = att.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
            if (match) {
              const mime = match[1];
              const base64 = match[2];
              if (mime.startsWith('image/')) {
                currentBlocks.push({ type: 'image', mime_type: mime, data: base64 });
              } else if (mime === 'application/pdf') {
                currentBlocks.push({ type: 'document', mime_type: mime, data: base64 });
              } else if (mime.startsWith('audio/')) {
                currentBlocks.push({ type: 'audio', mime_type: mime, data: base64 });
              }
            }
          } else if (att?.textContent && typeof att.textContent === 'string') {
            currentBlocks.push({
              type: 'text',
              text: `[Fail dilampirkan: ${String(att.name || 'fail')}]\n${att.textContent.slice(0, 10000)}`,
            });
          }
        }
      }
      currentBlocks.push({
        type: 'text',
        text: trimmedMsg || 'Sila analisis lampiran ini secara ringkas dan jelas dalam Bahasa Melayu.',
      });

      inputSteps.push({ type: 'user_input', content: currentBlocks });

      // Always include Google Search grounding (cannot be disabled by user)
      const tools: Array<Record<string, unknown>> = [
        { type: 'google_search' },
        ...connectorTools,
      ];

      // Use minimal thinking by default for ultra-fast 1-2s replies; high only for deep thinking toggle
      const generationConfig = {
        thinking_level: deepThinking ? ('high' as const) : ('minimal' as const),
      };

      const wantStream = Boolean(req.body?.stream);
      const speedInstruction = deepThinking
        ? systemInstruction
        : `${systemInstruction}\n\nMOD PANTAS (1-2 SAAT): Jawab terus pada isi, padat, mesra, dan tanpa mukadimah panjang melainkan pengguna meminta penerangan mendalam.`;

      const attachConnectorSources = (
        sources: Array<{ url: string; title?: string }>,
        usedConnectors: string[]
      ) => {
        for (const cName of new Set(usedConnectors)) {
          if (cName === 'get_weather' && !sources.some((s) => s.url.includes('open-meteo'))) {
            sources.push({ url: 'https://open-meteo.com/', title: 'Open-Meteo Weather API' });
          } else if (cName === 'search_wikipedia' && !sources.some((s) => s.url.includes('wikipedia.org'))) {
            sources.push({ url: 'https://ms.wikipedia.org/', title: 'Wikipedia Bahasa Melayu' });
          } else if (cName === 'get_exchange_rate' && !sources.some((s) => s.url.includes('er-api'))) {
            sources.push({ url: 'https://www.exchangerate-api.com/', title: 'Open ER API' });
          } else if (cName === 'search_books' && !sources.some((s) => s.url.includes('openlibrary'))) {
            sources.push({ url: 'https://openlibrary.org/', title: 'Open Library API' });
          }
        }
      };

      const openAIMessages = buildOpenAIMessages(speedInstruction, history, trimmedMsg, attachments);

      if (wantStream) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();

        const sendEvent = (payload: Record<string, unknown>) => {
          if (!res.writableEnded) {
            res.write(`data: ${JSON.stringify(payload)}\n\n`);
          }
        };

        let lastErr: unknown = null;
        let streamedAny = false;

        for (let idx = 0; idx < providerOrder.length; idx++) {
          const target = providerOrder[idx];
          if (target !== 'gemini_free') {
            try {
              const out = await runExternalOpenAICompatible({
                providerId: target,
                deepThinking,
                messages: openAIMessages,
                onDelta: (piece) => {
                  streamedAny = true;
                  sendEvent({ type: 'delta', text: piece });
                },
              });
              sendEvent({
                type: 'done',
                text: out.text,
                searchPerformed: false,
                sources: [],
                usedConnectors: [],
                providerId: target,
                providerLabel: idx > 0 ? `${out.providerLabel} (Sandaran)` : out.providerLabel,
              });
              res.end();
              return;
            } catch (extErr) {
              lastErr = extErr;
              console.warn(`[Free AI Router] ${target} gagal:`, extErr instanceof Error ? extErr.message : extErr);
              if (streamedAny) {
                sendEvent({ type: 'error', error: 'Sambungan terputus semasa menerima jawapan.' });
                res.end();
                return;
              }
              continue;
            }
          }

          // Gemini Helium (with always-on Google Search grounding + free data connectors)
          let fullText = '';
          let allSteps: unknown[] = [];
          const sources: Array<{ url: string; title?: string }> = [];
          const usedConnectors: string[] = [];

          const runStreamTurn = async (turnInput: Array<Record<string, unknown>>) => {
            const stream = await ai.interactions.create({
              model: 'gemini-helium',
              input: turnInput as never,
              system_instruction: speedInstruction,
              tools: tools as never,
              generation_config: generationConfig,
              stream: true,
              store: false,
            });

            const turnSteps: unknown[] = [];
            const pendingCalls: Array<{ id: string; name: string; arguments: Record<string, unknown> }> = [];

            for await (const event of stream) {
              if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
                streamedAny = true;
                fullText += event.delta.text;
                sendEvent({ type: 'delta', text: event.delta.text });
              } else if (event.event_type === 'interaction.completed' && event.interaction?.steps) {
                for (const step of event.interaction.steps) {
                  turnSteps.push(step);
                  if (step.type === 'function_call') {
                    pendingCalls.push({
                      id: step.id,
                      name: step.name,
                      arguments: (step.arguments || {}) as Record<string, unknown>,
                    });
                  }
                }
              }
            }
            return { turnSteps, pendingCalls };
          };

          try {
            let currentInput: Array<Record<string, unknown>> = inputSteps;
            const maxRounds = deepThinking ? 2 : 1;

            for (let round = 0; round <= maxRounds; round++) {
              const { turnSteps, pendingCalls } = await runStreamTurn(currentInput);
              allSteps = [...allSteps, ...turnSteps];
              const newSources = extractSourcesFromSteps(turnSteps);
              for (const s of newSources) {
                if (!sources.some((x) => x.url === s.url)) sources.push(s);
              }

              if (pendingCalls.length === 0 || round === maxRounds) break;

              const resultSteps = await Promise.all(
                pendingCalls.map(async (call) => {
                  usedConnectors.push(call.name);
                  const result = await executeConnectorCall(call.name, call.arguments);
                  return {
                    type: 'function_result' as const,
                    call_id: call.id,
                    name: call.name,
                    result: JSON.stringify(result),
                  };
                })
              );
              currentInput = [...inputSteps, ...(allSteps as Array<Record<string, unknown>>), ...resultSteps];
            }

            attachConnectorSources(sources, usedConnectors);
            sendEvent({
              type: 'done',
              text: fullText.trim() || 'Maaf, saya tidak dapat menghasilkan jawapan buat masa ini. Cuba tanya dengan cara lain ya! 😊',
              thinkingSummary: deepThinking ? extractThoughtSummary(allSteps) : undefined,
              searchPerformed: sources.length > 0,
              sources,
              usedConnectors: Array.from(new Set(usedConnectors)),
              providerId: 'gemini_free',
              providerLabel: idx > 0 ? 'Gemini Helium (Sandaran)' : 'Gemini Helium',
            });
            res.end();
            return;
          } catch (streamErr) {
            lastErr = streamErr;
            console.warn('[Free AI Router] gemini_free gagal:', streamErr instanceof Error ? streamErr.message : streamErr);
            if (streamedAny) {
              const msg = streamErr instanceof Error ? streamErr.message : String(streamErr);
              sendEvent({ type: 'error', error: msg });
              res.end();
              return;
            }
          }
        }

        const errMsg = lastErr instanceof Error ? lastErr.message : 'Semua penyambung AI percuma sibuk buat sementara.';
        sendEvent({ type: 'error', error: errMsg });
        res.end();
        return;
      }

      // Non-streaming fast JSON path with multi-provider routing
      let lastNonStreamErr: unknown = null;
      for (let idx = 0; idx < providerOrder.length; idx++) {
        const target = providerOrder[idx];
        if (target !== 'gemini_free') {
          try {
            const out = await runExternalOpenAICompatible({
              providerId: target,
              deepThinking,
              messages: openAIMessages,
            });
            return res.json({
              text: out.text,
              searchPerformed: false,
              sources: [],
              usedConnectors: [],
              providerId: target,
              providerLabel: idx > 0 ? `${out.providerLabel} (Sandaran)` : out.providerLabel,
            });
          } catch (extErr) {
            lastNonStreamErr = extErr;
            continue;
          }
        }

        try {
          let interaction = await ai.interactions.create({
            model: 'gemini-helium',
            input: inputSteps as never,
            system_instruction: speedInstruction,
            tools: tools as never,
            generation_config: generationConfig,
            store: false,
          });

          const usedConnectors: string[] = [];
          let allSteps = [...(interaction.steps ?? [])];
          let sources = extractSourcesFromSteps(allSteps);

          const maxRounds = deepThinking ? 2 : 1;
          for (let round = 0; round < maxRounds; round++) {
            const pendingCalls = (interaction.steps ?? []).filter(
              (step): step is Extract<typeof step, { type: 'function_call' }> =>
                step.type === 'function_call'
            );
            if (pendingCalls.length === 0) break;

            const resultSteps = await Promise.all(
              pendingCalls.map(async (call) => {
                usedConnectors.push(call.name);
                const result = await executeConnectorCall(
                  call.name,
                  (call.arguments || {}) as Record<string, unknown>
                );
                return {
                  type: 'function_result' as const,
                  call_id: call.id,
                  name: call.name,
                  result: JSON.stringify(result),
                };
              })
            );

            const nextInput = [...inputSteps, ...allSteps, ...resultSteps];
            interaction = await ai.interactions.create({
              model: 'gemini-helium',
              input: nextInput as never,
              system_instruction: speedInstruction,
              tools: tools as never,
              generation_config: generationConfig,
              store: false,
            });

            allSteps = [...allSteps, ...(interaction.steps ?? [])];
            const newSources = extractSourcesFromSteps(interaction.steps ?? []);
            for (const s of newSources) {
              if (!sources.some((x) => x.url === s.url)) sources.push(s);
            }
          }

          const replyText = (interaction.output_text || '').trim();
          const thinkingSummary = extractThoughtSummary(allSteps);
          attachConnectorSources(sources, usedConnectors);

          return res.json({
            text: replyText || 'Maaf, saya tidak dapat menghasilkan jawapan buat masa ini. Cuba tanya dengan cara lain ya! 😊',
            thinkingSummary: deepThinking ? thinkingSummary : undefined,
            searchPerformed: sources.length > 0,
            sources,
            usedConnectors: Array.from(new Set(usedConnectors)),
            providerId: 'gemini_free',
            providerLabel: idx > 0 ? 'Gemini Helium (Sandaran)' : 'Gemini Helium',
          });
        } catch (gemErr) {
          lastNonStreamErr = gemErr;
        }
      }

      throw lastNonStreamErr || new Error('Semua penyambung AI percuma sibuk buat sementara.');
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error('[/api/chat] Error:', msg);
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
        return res.status(429).json({
          error: 'Had penggunaan percuma API dicapai buat sementara. Cuba sebentar lagi atau semak pelan kunci API di Settings > Secrets.',
        });
      }
      if (msg.includes('API_KEY_INVALID') || msg.includes('403') || msg.includes('PERMISSION_DENIED')) {
        return res.status(403).json({
          error: 'Kunci API tidak sah atau tiada kebenaran. Sila semak Settings > Secrets.',
        });
      }
      res.status(500).json({ error: `Ralat pelayan AI: ${msg}` });
    }
  });

  // 3. Free Image Generation Connector (Pollinations.ai server-side proxy — no paid key required!)
  app.post('/api/image/generate', async (req, res) => {
    try {
      const prompt = String(req.body?.prompt || '').trim().slice(0, 600);
      const aspectRatio = String(req.body?.aspectRatio || '1:1');
      if (!prompt) {
        return res.status(400).json({ error: 'Sila nyatakan deskripsi gambar.' });
      }
      const dims =
        aspectRatio === '16:9'
          ? { w: 1024, h: 576 }
          : aspectRatio === '4:3'
            ? { w: 896, h: 672 }
            : aspectRatio === '9:16'
              ? { w: 576, h: 1024 }
              : { w: 768, h: 768 };

      const seed = Math.floor(Math.random() * 999999);
      const freeUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${dims.w}&height=${dims.h}&seed=${seed}&nologo=true&model=flux`;

      const imgRes = await fetchWithTimeout(freeUrl, 25000);
      if (!imgRes.ok) {
        throw new Error(`Pelayan penjana gambar percuma memulangkan status ${imgRes.status}.`);
      }
      const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        throw new Error('Respons bukan fail gambar yang sah.');
      }
      const arrayBuf = await imgRes.arrayBuffer();
      const base64 = Buffer.from(arrayBuf).toString('base64');
      res.json({
        imageUrl: `data:${contentType};base64,${base64}`,
        provider: 'Pollinations Free Flux Connector',
        prompt,
        aspectRatio,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error('[/api/image/generate] Error:', msg);
      res.status(502).json({
        error: `Penjana gambar percuma tidak dapat dihubungi buat masa ini (${msg}). Cuba sekali lagi sebentar nanti.`,
      });
    }
  });

  // 4. Text-to-Speech endpoint (Gemini 3.8 Flash Lite TTS on v1beta, graceful fallback flag)
  app.post('/api/tts', async (req, res) => {
    try {
      const text = String(req.body?.text || '').trim().slice(0, 1000);
      const voiceId = String(req.body?.voiceId || 'perempuan_matang');
      const voiceName = VOICE_MAP[voiceId] || 'Kore';

      if (!text) return res.status(400).json({ error: 'Teks kosong.' });
      if (!process.env.GEMINI_API_KEY) {
        return res.json({ fallback: true, reason: 'Tiada kunci API Gemini.' });
      }

      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Natural, warm, friendly Bahasa Melayu speaker',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [{ language: 'ms-MY', voice: voiceName }],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        return res.json({ fallback: true, reason: 'Tiada output audio dijana.' });
      }
      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        voiceName,
        fallback: false,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.warn('[/api/tts] Fallback to browser speech:', msg);
      res.json({ fallback: true, reason: msg });
    }
  });

  // 5. Long-Term Memory Extractor (free lightweight model)
  app.post('/api/memory/extract', async (req, res) => {
    try {
      const userMessage = String(req.body?.userMessage || '').trim().slice(0, 2000);
      const assistantMessage = String(req.body?.assistantMessage || '').trim().slice(0, 2000);
      if (!userMessage || !process.env.GEMINI_API_KEY) {
        return res.json({ memories: [] });
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: `Analisis mesej pengguna berikut. Ekstrak HANYA fakta penting jangka panjang yang benar-benar berguna untuk diingati (nama, minat, gaya kerja, projek, matlamat, pilihan peribadi). Abaikan soalan biasa, sapaan, atau fakta sementara.\n\nPengguna: ${userMessage}\nPembantu: ${assistantMessage}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              memories: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    fact: { type: 'string' },
                    category: { type: 'string', enum: ['profile', 'preference', 'project', 'context', 'goal'] },
                  },
                  required: ['fact', 'category'],
                },
              },
            },
            required: ['memories'],
          },
        },
        store: false,
      });

      const parsed = JSON.parse(interaction.output_text || '{"memories":[]}');
      const items = Array.isArray(parsed.memories) ? parsed.memories.slice(0, 3) : [];
      res.json({ memories: items });
    } catch {
      res.json({ memories: [] });
    }
  });

  // 6. Direct Free Connectors endpoint (Pemalam & Teroka)
  app.post('/api/connectors/run', async (req, res) => {
    try {
      const { connectorId, params = {} } = req.body ?? {};
      switch (connectorId) {
        case 'open_meteo':
          return res.json(await runWeatherConnector(String(params.city || 'Kuala Lumpur')));
        case 'wikipedia':
          return res.json(
            await runWikipediaConnector(String(params.query || 'Malaysia'), params.lang === 'en' ? 'en' : 'ms')
          );
        case 'exchange_rate':
          return res.json(
            await runExchangeRateConnector(
              String(params.from || 'USD'),
              String(params.to || 'MYR'),
              Number(params.amount || 100)
            )
          );
        case 'open_library':
          return res.json(await runOpenLibraryConnector(String(params.query || 'Artificial Intelligence')));
        case 'world_time':
          return res.json(runWorldTimeConnector(String(params.timeZone || 'Asia/Kuala_Lumpur')));
        case 'calculator':
          return res.json({
            expression: String(params.expression || '0'),
            result: evaluateMathExpression(String(params.expression || '0')),
          });
        default:
          return res.status(400).json({ error: 'Penyambung tidak dikenali.' });
      }
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Gagal menjalankan penyambung percuma.',
      });
    }
  });

  // 7. ZIP Skill Validator & Safety Scanner
  app.post('/api/skills/scan', async (req, res) => {
    try {
      const { base64Zip, skillName } = req.body ?? {};
      if (!base64Zip || typeof base64Zip !== 'string') {
        return res.status(400).json({ error: 'Fail ZIP tidak sah.' });
      }
      const buffer = Buffer.from(base64Zip, 'base64');
      if (buffer.length > 10 * 1024 * 1024) {
        return res.status(400).json({ error: 'Saiz fail ZIP melebihi had 10MB.' });
      }

      const zip = await JSZip.loadAsync(buffer);
      const entries = Object.values(zip.files).filter((f) => !f.dir);
      if (entries.length === 0) {
        return res.status(400).json({ error: 'Fail ZIP kosong.' });
      }
      if (entries.length > 100) {
        return res.status(400).json({ error: 'Terlalu banyak fail dalam ZIP (had maksimum 100 fail).' });
      }

      const blockedExt = /\.(exe|dll|so|dylib|bat|cmd|ps1|sh|bash|vbs|msi|jar|com|scr|bin)$/i;
      const riskyPatterns = [
        { regex: /child_process/i, label: 'Rujukan child_process dikesan' },
        { regex: /\beval\s*\(/i, label: 'Penggunaan eval() berisiko' },
        { regex: /new\s+Function\s*\(/i, label: 'Penggunaan Function() dinamik' },
        { regex: /rm\s+-rf/i, label: 'Arahan pemadaman agresif rm -rf' },
        { regex: /powershell/i, label: 'Rujukan skrip PowerShell' },
        { regex: /os\.system\s*\(/i, label: 'Panggilan os.system() dikesan' },
        { regex: /<script[^>]*>/i, label: 'Tag <script> HTML dikesan' },
      ];

      const warnings: string[] = [];
      let blocked = false;
      const fileNames: string[] = [];
      let totalUncompressed = 0;
      const instructionChunks: string[] = [];

      for (const entry of entries) {
        const cleanName = entry.name;
        fileNames.push(cleanName);

        // Path traversal guard (Zip Slip)
        if (cleanName.includes('..') || cleanName.startsWith('/') || /^[a-zA-Z]:/.test(cleanName)) {
          blocked = true;
          warnings.push(`Laluan tidak selamat disekat: ${cleanName}`);
          continue;
        }
        if (blockedExt.test(cleanName)) {
          blocked = true;
          warnings.push(`Fail boleh laku berisiko disekat: ${cleanName}`);
          continue;
        }

        const isText = /\.(md|txt|json|yaml|yml|csv|prompt)$/i.test(cleanName);
        if (isText) {
          const text = await entry.async('string');
          totalUncompressed += text.length;
          if (totalUncompressed > 500000) {
            warnings.push('Jumlah teks melebihi had imbasan 500KB — sebahagian dipotong.');
            break;
          }
          for (const pat of riskyPatterns) {
            if (pat.regex.test(text)) {
              warnings.push(`${cleanName}: ${pat.label}`);
            }
          }
          if (/skill\.md|readme\.md|prompt|instruction/i.test(cleanName) || instructionChunks.length < 2) {
            instructionChunks.push(`--- ${cleanName} ---\n${text.slice(0, 5000)}`);
          }
        }
      }

      const scanStatus: 'safe' | 'warning' | 'blocked' = blocked
        ? 'blocked'
        : warnings.length > 0
          ? 'warning'
          : 'safe';

      res.json({
        name: String(skillName || fileNames[0]?.split('/')[0] || 'Skill Baharu').slice(0, 120),
        scanStatus,
        scanWarnings: warnings.slice(0, 20),
        fileNames: fileNames.slice(0, 80),
        fileCount: entries.length,
        instructions: instructionChunks.join('\n\n').slice(0, 14000) || `Skill daripada fail: ${fileNames.slice(0, 10).join(', ')}`,
      });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Fail ZIP gagal diimbas atau rosak.',
      });
    }
  });

  // 8. Parental consent mailto generator (honest zero-SMTP fallback)
  app.post('/api/parental-consent', (req, res) => {
    const parentEmail = String(req.body?.parentEmail || '').trim();
    const childName = String(req.body?.childName || 'Pengguna').trim().slice(0, 80);
    if (!parentEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail)) {
      return res.status(400).json({ error: 'Alamat e-mel ibu bapa tidak sah.' });
    }
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    const subject = encodeURIComponent(`Permohonan Kebenaran Ibu Bapa — IMRAN AI (${code})`);
    const body = encodeURIComponent(
      `Assalamualaikum / Salam sejahtera,\n\nAnak anda (${childName}) telah mendaftar akaun di aplikasi IMRAN AI (IMRAN AI Technologies).\nKod pengesahan ibu bapa: ${code}\n\nDengan membalas atau mengesahkan kod ini dalam aplikasi, anda memberi kebenaran penggunaan pembantu AI dalam mod perlindungan bawah umur.\n\nTerima kasih,\nIMRAN AI Technologies`
    );
    res.json({
      ok: true,
      code,
      mailtoUrl: `mailto:${parentEmail}?subject=${subject}&body=${body}`,
      notice:
        'Mod keselamatan bawah umur diaktifkan. Gunakan pautan e-mel yang disediakan untuk menghantar permohonan kebenaran terus kepada ibu bapa/penjaga.',
    });
  });

  // Return JSON 404 for unknown API paths instead of falling through to index.html
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemui.' });
  });

  // Serve Vite middleware only in explicit development mode; always serve built dist/ in production or when NODE_ENV is unset
  const distPath = resolveDistPath();
  const hasBuiltDist = fs.existsSync(path.join(distPath, 'index.html'));
  let servingVite = false;

  if (isDevMode) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
      servingVite = true;
    } catch (err) {
      console.warn('Vite middleware tidak tersedia, beralih ke binaan statik dist/:', err);
    }
  }

  if (!servingVite) {
    if (hasBuiltDist) {
      app.use(express.static(distPath, { index: 'index.html' }));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    } else {
      console.error(`AMARAN: Fail binaan ${path.join(distPath, 'index.html')} tidak ditemui.`);
      app.get('*', (_req, res) => {
        res.status(503).send('Binaan produksi IMRAN AI (dist/index.html) belum ditemui. Sila jalankan npm run build.');
      });
    }
  }

  const server = http.createServer(app);

  // WebSocket server for Gemini Live API (/live) — continuous two-way voice!
  const wss = new WebSocketServer({ server, path: '/live' });

  wss.on('connection', (clientWs: WebSocket, req) => {
    const reqUrl = new URL(req.url || '/live', `http://${req.headers.host || 'localhost'}`);
    const voiceId = reqUrl.searchParams.get('voice') || 'perempuan_matang';
    const voiceName = VOICE_MAP[voiceId] || 'Kore';

    let closed = false;
    let sessionRef: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

    if (!process.env.GEMINI_API_KEY) {
      clientWs.send(JSON.stringify({ error: 'Kunci API Gemini belum ditetapkan untuk Live Voice.' }));
      clientWs.close();
      return;
    }

    const sessionPromise = liveAi.live
      .connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName } },
          },
          systemInstruction:
            'Anda ialah IMRAN AI (milik IMRAN AI Technologies). Bercakap secara langsung dalam Bahasa Melayu yang santai, mesra, semula jadi, dan ringkas seperti rakan perbualan sebenar. Jika pengguna mencelah, berhenti bercakap serta-merta dan dengar mereka.',
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (closed || clientWs.readyState !== WebSocket.OPEN) return;
            const sc = message.serverContent;
            if (sc?.inputTranscription?.text) {
              clientWs.send(JSON.stringify({ inputTranscript: sc.inputTranscription.text }));
            }
            if (sc?.outputTranscription?.text) {
              clientWs.send(JSON.stringify({ outputTranscript: sc.outputTranscription.text }));
            }
            for (const part of sc?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({ audio: part.inlineData.data }));
              }
            }
            if (sc?.interrupted) {
              clientWs.send(JSON.stringify({ interrupted: true }));
            }
            if (sc?.turnComplete) {
              clientWs.send(JSON.stringify({ turnComplete: true }));
            }
          },
          onerror: (err) => {
            if (!closed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({ error: err instanceof Error ? err.message : 'Ralat sambungan Live Voice.' })
              );
            }
          },
          onclose: () => {
            if (!closed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.close();
            }
          },
        },
      })
      .then((s) => {
        sessionRef = s;
        if (!closed && clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(JSON.stringify({ ready: true, voiceName }));
        }
        return s;
      })
      .catch((err) => {
        if (!closed && clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(
            JSON.stringify({
              error: err instanceof Error ? err.message : 'Live Voice tidak dapat dimulakan.',
            })
          );
          clientWs.close();
        }
        return null;
      });

    clientWs.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { audio?: string; text?: string };
        const session = sessionRef || (await sessionPromise);
        if (!session || closed) return;
        if (msg.audio) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.text) {
          session.sendRealtimeInput({ text: msg.text });
        }
      } catch {
        // ignore malformed frame
      }
    });

    clientWs.on('close', () => {
      closed = true;
      try {
        sessionRef?.close();
      } catch {
        // ignore
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `IMRAN AI mendengar pada http://0.0.0.0:${PORT} (mode=${servingVite ? 'vite-dev' : 'production-static'}, dist=${hasBuiltDist ? distPath : 'MISSING'})`
    );
  });
}

startServer().catch((err) => {
  console.error('Gagal memulakan pelayan IMRAN AI:', err);
  process.exit(1);
});
