export type SidebarView =
  | 'chat'
  | 'history'
  | 'images'
  | 'library'
  | 'customize'
  | 'projects'
  | 'remote'
  | 'explore'
  | 'settings';

export type SettingsTab =
  | 'account'
  | 'switch_account'
  | 'customize'
  | 'voice'
  | 'security'
  | 'codex'
  | 'privacy'
  | 'privacy_policy'
  | 'terms'
  | 'contact'
  | 'delete_account';

export interface VoicePersona {
  id: string;
  label: string;
  subtitle: string;
  geminiVoice: string;
  lang: string;
  gender: 'male' | 'female';
  pitch: number;
  rate: number;
  sampleText: string;
}

export const VOICE_PERSONAS: VoicePersona[] = [
  {
    id: 'lelaki_berat',
    label: 'Lelaki berat dan garau',
    subtitle: 'Tegas, dalam, berwibawa',
    geminiVoice: 'Charon',
    lang: 'ms-MY',
    gender: 'male',
    pitch: 0.78,
    rate: 0.94,
    sampleText: 'Hai, saya IMRAN AI. Saya sedia membantu anda dengan tenang, jelas, dan mendalam hari ini.',
  },
  {
    id: 'lelaki_sederhana',
    label: 'Lelaki sederhana',
    subtitle: 'Seimbang, santai, semula jadi',
    geminiVoice: 'Puck',
    lang: 'ms-MY',
    gender: 'male',
    pitch: 0.96,
    rate: 1.0,
    sampleText: 'Assalamualaikum dan hai! Ada apa yang kita boleh bincang atau siapkan bersama hari ini?',
  },
  {
    id: 'lelaki_lembut',
    label: 'Lelaki lembut',
    subtitle: 'Tenang, mesra, menyenangkan',
    geminiVoice: 'Fenrir',
    lang: 'ms-MY',
    gender: 'male',
    pitch: 1.02,
    rate: 0.92,
    sampleText: 'Hai kawan, ambil masa anda. Saya di sini untuk terangkan langkah demi langkah dengan santai.',
  },
  {
    id: 'perempuan_matang',
    label: 'Perempuan matang',
    subtitle: 'Profesional, jelas, yakin',
    geminiVoice: 'Kore',
    lang: 'ms-MY',
    gender: 'female',
    pitch: 0.98,
    rate: 0.97,
    sampleText: 'Selamat datang ke IMRAN AI. Mari kita selesaikan tugasan dan penyelidikan anda dengan teratur.',
  },
  {
    id: 'perempuan_lembut',
    label: 'Perempuan lembut',
    subtitle: 'Halus, prihatin, menenangkan',
    geminiVoice: 'Zephyr',
    lang: 'ms-MY',
    gender: 'female',
    pitch: 1.12,
    rate: 0.93,
    sampleText: 'Hai! Ceritalah apa yang ada dalam fikiran anda. Saya sentiasa sudi mendengar dan membantu.',
  },
  {
    id: 'perempuan_ceria',
    label: 'Perempuan ceria',
    subtitle: 'Bertenaga, ramah, bersemangat',
    geminiVoice: 'Aoede',
    lang: 'ms-MY',
    gender: 'female',
    pitch: 1.22,
    rate: 1.06,
    sampleText: 'Hai! Wah, seronoknya dapat bersembang dengan anda hari ini! Jom kita cipta sesuatu yang hebat!',
  },
];

export interface WebSource {
  url: string;
  title?: string;
}

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'file' | 'camera';
  dataUrl?: string;
  textContent?: string;
}

export type UIBlock =
  | {
      type: 'quiz' | 'mcq';
      title: string;
      questions: Array<{
        question: string;
        options: string[];
        correctIndex: number;
        explanation?: string;
      }>;
    }
  | {
      type: 'true_false';
      title: string;
      items: Array<{
        statement: string;
        answer: boolean;
        explanation?: string;
      }>;
    }
  | {
      type: 'open_question';
      title: string;
      prompt: string;
      placeholder?: string;
    }
  | {
      type: 'form';
      title: string;
      description?: string;
      submitLabel?: string;
      fields: Array<{
        name: string;
        label: string;
        inputType: 'text' | 'textarea' | 'email' | 'number' | 'select';
        placeholder?: string;
        options?: string[];
        required?: boolean;
      }>;
    }
  | {
      type: 'game';
      title: string;
      gameType: 'memory' | 'number_guess' | 'word_scramble' | 'tictactoe';
      words?: Array<{ word: string; hint: string }>;
    }
  | {
      type: 'chart';
      title: string;
      chartType: 'bar' | 'line' | 'area' | 'pie';
      xKey: string;
      yKey: string;
      data: Array<Record<string, string | number>>;
    }
  | {
      type: 'table';
      title: string;
      columns: string[];
      rows: Array<Array<string | number>>;
    }
  | {
      type: 'file_artifact';
      filename: string;
      format: 'txt' | 'pdf' | 'docx' | 'xlsx' | 'csv' | 'pptx' | 'md' | 'code' | 'zip';
      language?: string;
      title?: string;
      content: string;
      files?: Array<{ path: string; content: string }>;
    }
  | {
      type: 'image_prompt';
      prompt: string;
      caption?: string;
    };

export interface ChatMessage {
  id: string;
  chatId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  reaction?: 'none' | 'like' | 'dislike';
  thinkingSummary?: string;
  searchPerformed?: boolean;
  imageUrl?: string;
  sources?: WebSource[];
  uiBlocks?: UIBlock[];
  attachments?: AttachmentItem[];
  providerLabel?: string;
  createdAtMs: number;
}

export interface ChatThread {
  id: string;
  userId: string;
  title: string;
  pinned: boolean;
  locked: boolean;
  archived: boolean;
  projectId?: string;
  lastPreview?: string;
  messageCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserMemory {
  id: string;
  userId: string;
  fact: string;
  category: 'profile' | 'preference' | 'project' | 'context' | 'goal';
  sourceChatId?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ProjectSpace {
  id: string;
  userId: string;
  name: string;
  description: string;
  color: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SkillPackage {
  id: string;
  userId: string;
  name: string;
  description: string;
  instructions: string;
  enabled: boolean;
  fileCount: number;
  scanStatus: 'safe' | 'warning' | 'blocked';
  scanWarnings: string[];
  fileNames: string[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface LibraryItem {
  id: string;
  userId: string;
  name: string;
  mimeType: string;
  size: number;
  kind: 'document' | 'code' | 'spreadsheet' | 'presentation' | 'archive' | 'upload';
  storageUrl?: string;
  contentPreview?: string;
  chatId?: string;
  projectId?: string;
  createdAtMs: number;
}

export interface GeneratedImage {
  id: string;
  userId: string;
  prompt: string;
  imageUrl: string;
  aspectRatio?: string;
  chatId?: string;
  createdAtMs: number;
}

export interface UserProfile {
  userId: string;
  displayName: string;
  email?: string;
  photoURL?: string;
  birthDate?: string;
  isMinor: boolean;
  parentalConsentStatus: 'not_required' | 'pending' | 'approved';
  parentEmail?: string;
  selectedVoice: string;
  customInstruction?: string;
  nickname?: string;
  memoryEnabled: boolean;
  overlayEnabled: boolean;
  lockPinHash?: string;
}

export interface FreeConnector {
  id: 'open_meteo' | 'wikipedia' | 'exchange_rate' | 'open_library' | 'world_time' | 'calculator';
  name: string;
  category: string;
  description: string;
  endpointLabel: string;
  enabledByDefault: boolean;
}

export const FREE_CONNECTORS: FreeConnector[] = [
  {
    id: 'open_meteo',
    name: 'Cuaca Semasa',
    category: 'Data Langsung',
    description: 'Semak suhu, kelembapan, dan ramalan cuaca global secara percuma melalui Open-Meteo.',
    endpointLabel: 'Open-Meteo API',
    enabledByDefault: true,
  },
  {
    id: 'wikipedia',
    name: 'Wikipedia MS/EN',
    category: 'Rujukan Ilmu',
    description: 'Carian ringkasan artikel ensiklopedia rasmi dalam Bahasa Melayu dan Inggeris.',
    endpointLabel: 'Wikipedia REST API',
    enabledByDefault: true,
  },
  {
    id: 'exchange_rate',
    name: 'Kadar Mata Wang',
    category: 'Kewangan',
    description: 'Tukar mata wang semasa seperti MYR, USD, SGD, EUR, GBP dan JPY.',
    endpointLabel: 'Open ER API',
    enabledByDefault: true,
  },
  {
    id: 'open_library',
    name: 'Carian Buku',
    category: 'Pendidikan',
    description: 'Cari tajuk buku, pengarang, dan tahun terbitan melalui Open Library.',
    endpointLabel: 'Open Library API',
    enabledByDefault: true,
  },
  {
    id: 'world_time',
    name: 'Waktu Dunia',
    category: 'Utiliti',
    description: 'Dapatkan tarikh dan masa tepat mengikut zon masa antarabangsa.',
    endpointLabel: 'Sistem Masa Global',
    enabledByDefault: true,
  },
  {
    id: 'calculator',
    name: 'Kalkulator Selamat',
    category: 'Utiliti',
    description: 'Kira ungkapan matematik kompleks dengan pantas dan tepat.',
    endpointLabel: 'Enjin Aritmetik Tempatan',
    enabledByDefault: true,
  },
];

export type AIProviderId =
  | 'auto'
  | 'gemini_free'
  | 'cloudflare'
  | 'openrouter'
  | 'groq'
  | 'huggingface'
  | 'pollinations';

export interface AIProviderInfo {
  id: AIProviderId;
  name: string;
  shortLabel: string;
  modelLabel: string;
  freeQuota: string;
  description: string;
  configured: boolean;
  envHint: string[];
  supportsSearch: boolean;
}

export const DEFAULT_AI_PROVIDERS: AIProviderInfo[] = [
  {
    id: 'auto',
    name: 'Auto Percuma (Pantas)',
    shortLabel: 'Auto',
    modelLabel: 'Pilih enjin terpantas tersedia',
    freeQuota: 'Sentiasa Percuma',
    description: 'Memilih penyambung AI percuma terpantas yang aktif secara automatik dengan sandaran pantas.',
    configured: true,
    envHint: [],
    supportsSearch: true,
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare Workers AI',
    shortLabel: 'Cloudflare',
    modelLabel: 'Llama 3.3 70B FP8 Fast',
    freeQuota: '10,000 Neurons/hari percuma',
    description: 'Inferens global di rangkaian edge Cloudflare dengan kependaman rendah tanpa kad kredit.',
    configured: false,
    envHint: ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN'],
    supportsSearch: false,
  },
  {
    id: 'openrouter',
    name: 'OpenRouter Free',
    shortLabel: 'OpenRouter',
    modelLabel: 'openrouter/free (Auto)',
    freeQuota: '20 req/min percuma',
    description: 'Penghala automatik kepada model percuma terkini seperti Gemma, Nemotron & GLM.',
    configured: false,
    envHint: ['OPENROUTER_API_KEY'],
    supportsSearch: false,
  },
  {
    id: 'groq',
    name: 'Groq Free LPU',
    shortLabel: 'Groq',
    modelLabel: 'GPT-OSS 20B / 120B',
    freeQuota: 'Tier percuma pantas',
    description: 'Pemprosesan LPU ultra pantas untuk jawapan bawah 1 saat.',
    configured: false,
    envHint: ['GROQ_API_KEY'],
    supportsSearch: false,
  },
  {
    id: 'huggingface',
    name: 'Hugging Face Router',
    shortLabel: 'Hugging Face',
    modelLabel: 'Llama 3.3 70B Instruct',
    freeQuota: 'Tier percuma komuniti',
    description: 'Pelayan inferens model sumber terbuka rasmi melalui Hugging Face Router.',
    configured: false,
    envHint: ['HF_TOKEN'],
    supportsSearch: false,
  },
  {
    id: 'pollinations',
    name: 'Pollinations AI',
    shortLabel: 'Pollinations',
    modelLabel: 'openai (gen.pollinations.ai)',
    freeQuota: 'Tier teks percuma',
    description: 'Penyambung API teks serasi OpenAI daripada Pollinations.ai.',
    configured: false,
    envHint: ['POLLINATIONS_API_KEY'],
    supportsSearch: false,
  },
  {
    id: 'gemini_free',
    name: 'Gemini Helium (Bawaan)',
    shortLabel: 'Gemini',
    modelLabel: 'gemini-helium + Search',
    freeQuota: 'Sedia aktif sekarang',
    description: 'Enjin bawaan IMRAN AI dengan carian web Google Search automatik dan sokongan gambar/PDF.',
    configured: true,
    envHint: ['GEMINI_API_KEY'],
    supportsSearch: true,
  },
];

