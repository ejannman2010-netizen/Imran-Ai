import React, { useState } from 'react';
import {
  Archive,
  Brain,
  Check,
  CloudSun,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderPlus,
  Globe,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  Pin,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  BookOpen,
  Calculator,
  Clock,
  Coins,
  Cpu,
  Layers,
} from 'lucide-react';
import {
  DEFAULT_AI_PROVIDERS,
  FREE_CONNECTORS,
  type AIProviderId,
  type AIProviderInfo,
  type ChatThread,
  type GeneratedImage,
  type LibraryItem,
  type ProjectSpace,
  type SkillPackage,
  type UserMemory,
  type UserProfile,
} from '../shared/types';
import { formatBytes, formatRelativeTime } from '../lib/uiParser';
import { generateAndDownloadFile, type ExportFormat } from '../lib/fileGenerator';
import { downloadAndroidApkZip } from '../lib/apkBuilder';
import { ZipExtractorCard } from './ZipExtractorCard';
import { usePWAInstall } from '../hooks/usePWAInstall';

/* ---------------- 1. SEJARAH CHAT ---------------- */
export const HistoryView: React.FC<{
  chats: ChatThread[];
  onOpenChat: (chatId: string) => void;
  onDeleteChat: (chatId: string) => void;
  onNewChat: () => void;
}> = ({ chats, onOpenChat, onDeleteChat, onNewChat }) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'pinned' | 'locked' | 'archived'>('all');

  const filtered = chats.filter((c) => {
    if (filter === 'pinned' && !c.pinned) return false;
    if (filter === 'locked' && !c.locked) return false;
    if (filter === 'archived' && !c.archived) return false;
    if (filter === 'all' && c.archived) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return c.title.toLowerCase().includes(q) || (c.lastPreview || '').toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Sejarah chat</h1>
          <p className="mt-1 text-sm text-zinc-400">Semua perbualan anda tersusun kemas dan selamat.</p>
        </div>
        <button
          type="button"
          onClick={onNewChat}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white transition hover:bg-violet-500"
        >
          <Plus className="h-4 w-4" />
          Sembang Baharu
        </button>
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari tajuk atau ringkasan sembang..."
            className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#13111c] pl-10 pr-4 text-sm text-white placeholder-zinc-500 focus:border-violet-400 focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1 rounded-xl bg-[#13111c] p-1 text-xs">
          {(
            [
              ['all', 'Semua'],
              ['pinned', 'Dipin'],
              ['locked', 'Dikunci'],
              ['archived', 'Arkib'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`min-h-[36px] whitespace-nowrap rounded-lg px-3 font-medium transition ${
                filter === id ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed border-white/[0.1] p-10 text-center">
          <MessageSquare className="mx-auto h-7 w-7 text-zinc-500" />
          <p className="mt-3 text-sm text-zinc-300">Tiada perbualan dalam senarai ini lagi.</p>
          <button
            type="button"
            onClick={onNewChat}
            className="mt-4 rounded-xl bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-500"
          >
            Mulakan sembang pertama
          </button>
        </div>
      ) : (
        <div className="mt-6 divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-[#110f19]">
          {filtered.map((chat) => (
            <div key={chat.id} className="flex items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-white/[0.02]">
              <button type="button" onClick={() => onOpenChat(chat.id)} className="min-w-0 flex-1 text-left">
                <div className="flex items-center gap-2">
                  {chat.pinned && <Pin className="h-3.5 w-3.5 shrink-0 text-violet-400" />}
                  {chat.locked && <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
                  {chat.archived && <Archive className="h-3.5 w-3.5 shrink-0 text-zinc-500" />}
                  <span className="truncate text-sm font-medium text-white">{chat.title}</span>
                </div>
                <p className="mt-0.5 truncate text-xs text-zinc-500">
                  {chat.lastPreview || 'Perbualan baharu'} · {chat.messageCount} mesej · {formatRelativeTime(chat.updatedAtMs)}
                </p>
              </button>
              <button
                type="button"
                onClick={() => onDeleteChat(chat.id)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                title="Padam sembang"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ---------------- 2. IMEJ ---------------- */
export const ImagesView: React.FC<{
  images: GeneratedImage[];
  onImageGenerated: (prompt: string, imageUrl: string, aspectRatio: string) => void;
  onDeleteImage: (id: string) => void;
}> = ({ images, onImageGenerated, onDeleteImage }) => {
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/image/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim(), aspectRatio }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menjana gambar.');
      onImageGenerated(prompt.trim(), data.imageUrl, aspectRatio);
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjana gambar.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold text-white">Studio Imej</h1>
      <p className="mt-1 text-sm text-zinc-400">
        Jana gambar secara percuma melalui penyambung imej luaran tanpa perlu kunci API berbayar.
      </p>

      <form onSubmit={generate} className="mt-6 rounded-2xl border border-violet-500/20 bg-[#13111c] p-4 sm:p-5">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={2}
          placeholder="Contoh: Pemandangan futuristik Kuala Lumpur waktu senja dengan seni bina kaca ungu minimalis..."
          className="w-full resize-none rounded-xl border border-white/[0.08] bg-[#09090b] p-3.5 text-sm text-white placeholder-zinc-500 focus:border-violet-400 focus:outline-none"
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 rounded-xl bg-[#09090b] p-1 text-xs">
            {(['1:1', '4:3', '16:9', '9:16'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setAspectRatio(r)}
                className={`min-h-[34px] rounded-lg px-3 font-medium transition ${
                  aspectRatio === r ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <button
            type="submit"
            disabled={!prompt.trim() || loading}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
          >
            <ImageIcon className="h-4 w-4" />
            {loading ? 'Menjana...' : 'Jana Imej'}
          </button>
        </div>
        {error && <p className="mt-3 text-xs text-rose-400">{error}</p>}
      </form>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {images.map((img) => (
          <div key={img.id} className="group overflow-hidden rounded-2xl border border-white/[0.08] bg-[#13111c]">
            <img
              src={img.imageUrl}
              alt={img.prompt}
              referrerPolicy="no-referrer"
              className="aspect-[4/3] w-full object-cover"
            />
            <div className="p-3.5">
              <p className="line-clamp-2 text-xs text-zinc-300">{img.prompt}</p>
              <div className="mt-2.5 flex items-center justify-between text-xs text-zinc-500">
                <span>{img.aspectRatio || '1:1'}</span>
                <div className="flex items-center gap-3">
                  <a href={img.imageUrl} download={`imran_ai_${img.id}.jpg`} className="text-violet-300 hover:text-violet-200">
                    Muat turun
                  </a>
                  <button type="button" onClick={() => onDeleteImage(img.id)} className="text-zinc-500 hover:text-rose-300">
                    Padam
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}

        {/* Editorial gallery reference */}
        <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#13111c]">
          <img
            src="/src/assets/images/gallery_sample_kuala_lumpur_1798244755390.jpg"
            alt="Inspirasi senja Kuala Lumpur"
            referrerPolicy="no-referrer"
            className="aspect-[4/3] w-full object-cover"
          />
          <div className="p-3.5">
            <p className="text-xs text-zinc-300">Inspirasi editorial: Senja Kuala Lumpur dengan langit ungu lembut</p>
            <p className="mt-2 text-xs text-zinc-500">4:3 · Contoh galeri</p>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 3. PUSTAKA & PENGHASILAN FAIL ---------------- */
export const LibraryView: React.FC<{
  items: LibraryItem[];
  onSaveItem: (name: string, mimeType: string, size: number, kind: LibraryItem['kind'], preview: string) => void;
  onDeleteItem: (id: string) => void;
}> = ({ items, onSaveItem, onDeleteItem }) => {
  const [title, setTitle] = useState('Laporan IMRAN AI');
  const [format, setFormat] = useState<ExportFormat>('pdf');
  const [content, setContent] = useState('# Ringkasan Eksekutif\n\nIni adalah dokumen contoh yang dijana terus oleh IMRAN AI.');
  const [busy, setBusy] = useState(false);

  const createFile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const safeName = title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'dokumen_imran_ai';
      const meta = await generateAndDownloadFile({
        filename: safeName,
        format,
        title,
        content,
        files:
          format === 'zip'
            ? [
                { path: 'README.md', content: `# ${title}\n\n${content}` },
                { path: 'src/app.ts', content },
              ]
            : undefined,
      });
      const kind: LibraryItem['kind'] =
        format === 'xlsx' || format === 'csv'
          ? 'spreadsheet'
          : format === 'pptx'
            ? 'presentation'
            : format === 'code'
              ? 'code'
              : format === 'zip'
                ? 'archive'
                : 'document';
      onSaveItem(meta.filename, meta.mimeType, meta.size, kind, content.slice(0, 500));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold text-white">Pustaka & Penjana Fail</h1>
      <p className="mt-1 text-sm text-zinc-400">
        Cipta dan muat turun TXT, PDF, DOCX, XLSX, CSV, PPTX, Markdown, kod, atau pakej projek ZIP terus dari pelayar.
      </p>

      <form onSubmit={createFile} className="mt-6 rounded-2xl border border-violet-500/20 bg-[#13111c] p-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tajuk fail"
            className="min-h-[42px] rounded-xl border border-white/[0.08] bg-[#09090b] px-3.5 text-sm text-white focus:border-violet-400 focus:outline-none sm:col-span-2"
          />
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as ExportFormat)}
            className="min-h-[42px] rounded-xl border border-white/[0.08] bg-[#09090b] px-3 text-sm text-white focus:border-violet-400 focus:outline-none"
          >
            <option value="pdf">PDF (.pdf)</option>
            <option value="docx">Word (.docx)</option>
            <option value="xlsx">Excel (.xlsx)</option>
            <option value="csv">CSV (.csv)</option>
            <option value="pptx">PowerPoint (.pptx)</option>
            <option value="md">Markdown (.md)</option>
            <option value="txt">Teks (.txt)</option>
            <option value="code">Fail Kod (.ts)</option>
            <option value="zip">Projek ZIP (.zip)</option>
          </select>
        </div>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={5}
          placeholder="Tulis kandungan dokumen, jadual CSV, slaid (pisah dengan ---), atau kod..."
          className="mt-3 w-full rounded-xl border border-white/[0.08] bg-[#09090b] p-3.5 font-mono text-xs leading-relaxed text-zinc-200 focus:border-violet-400 focus:outline-none"
        />
        <div className="mt-3 flex justify-end">
          <button
            type="submit"
            disabled={busy || !content.trim()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {busy ? 'Menjana...' : `Cipta & Muat Turun ${format.toUpperCase()}`}
          </button>
        </div>
      </form>

      <h2 className="mt-8 text-base font-semibold text-white">Fail Tersimpan ({items.length})</h2>
      {items.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-dashed border-white/[0.08] p-8 text-center text-sm text-zinc-500">
          Fail yang anda cipta atau muat naik akan disenaraikan di sini.
        </div>
      ) : (
        <div className="mt-3 divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-[#110f19]">
          {items.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <FileText className="h-4 w-4 shrink-0 text-violet-400" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">{item.name}</p>
                  <p className="text-xs text-zinc-500 tabular-nums">
                    {item.kind} · {formatBytes(item.size)} · {formatRelativeTime(item.createdAtMs)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDeleteItem(item.id)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="mt-6">
        <ZipExtractorCard />
      </div>
    </div>
  );
};

/* ---------------- 4. SESUAIKAN (PERSONALIZATION + MEMORY + SKILLS) ---------------- */
export const CustomizeView: React.FC<{
  profile: UserProfile;
  memories: UserMemory[];
  skills: SkillPackage[];
  onSaveProfile: (updates: Partial<UserProfile>) => void;
  onAddMemory: (fact: string, category: UserMemory['category']) => void;
  onDeleteMemory: (id: string) => void;
  onUploadSkillZip: (name: string, description: string, file: File) => Promise<void>;
  onToggleSkill: (id: string, enabled: boolean) => void;
  onDeleteSkill: (id: string) => void;
}> = ({
  profile,
  memories,
  skills,
  onSaveProfile,
  onAddMemory,
  onDeleteMemory,
  onUploadSkillZip,
  onToggleSkill,
  onDeleteSkill,
}) => {
  const [tab, setTab] = useState<'style' | 'memory' | 'skills'>('style');
  const [nickname, setNickname] = useState(profile.nickname || '');
  const [customInstruction, setCustomInstruction] = useState(profile.customInstruction || '');
  const [savedNotice, setSavedNotice] = useState(false);

  const [newFact, setNewFact] = useState('');
  const [newCat, setNewCat] = useState<UserMemory['category']>('preference');

  const [skillName, setSkillName] = useState('');
  const [skillDesc, setSkillDesc] = useState('');
  const [skillFile, setSkillFile] = useState<File | null>(null);
  const [skillBusy, setSkillBusy] = useState(false);
  const [skillErr, setSkillErr] = useState<string | null>(null);

  const saveStyle = () => {
    onSaveProfile({ nickname, customInstruction });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleSkillSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillFile) {
      setSkillErr('Sila pilih fail ZIP Skill terlebih dahulu.');
      return;
    }
    setSkillBusy(true);
    setSkillErr(null);
    try {
      await onUploadSkillZip(skillName.trim(), skillDesc.trim(), skillFile);
      setSkillName('');
      setSkillDesc('');
      setSkillFile(null);
    } catch (err) {
      setSkillErr(err instanceof Error ? err.message : 'Gagal memuat naik Skill.');
    } finally {
      setSkillBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold text-white">Sesuaikan IMRAN AI</h1>
      <p className="mt-1 text-sm text-zinc-400">Urus gaya jawapan, memori jangka panjang peribadi, dan sistem Skills selamat.</p>

      <div className="mt-6 flex items-center gap-1 rounded-xl bg-[#13111c] p-1 text-xs sm:w-fit">
        <button
          type="button"
          onClick={() => setTab('style')}
          className={`min-h-[38px] rounded-lg px-4 font-medium transition ${
            tab === 'style' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Gaya & Arahan
        </button>
        <button
          type="button"
          onClick={() => setTab('memory')}
          className={`min-h-[38px] rounded-lg px-4 font-medium transition ${
            tab === 'memory' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Memori ({memories.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('skills')}
          className={`min-h-[38px] rounded-lg px-4 font-medium transition ${
            tab === 'skills' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Skills ({skills.length})
        </button>
      </div>

      {tab === 'style' && (
        <div className="mt-6 space-y-4 rounded-2xl border border-white/[0.08] bg-[#13111c] p-5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Nama panggilan anda</label>
            <input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Contoh: Imran, Bro, Akak..."
              className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#09090b] px-3.5 text-sm text-white focus:border-violet-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Arahan tambahan untuk AI</label>
            <textarea
              value={customInstruction}
              onChange={(e) => setCustomInstruction(e.target.value)}
              rows={4}
              placeholder="Contoh: Sentiasa beri contoh praktikal dalam konteks Malaysia dan jelaskan kod langkah demi langkah."
              className="w-full rounded-xl border border-white/[0.08] bg-[#09090b] p-3.5 text-sm text-white focus:border-violet-400 focus:outline-none"
            />
          </div>
          <p className="text-xs text-zinc-500">
            Nota sistem: Carian web automatik serta gaya perbualan mesra dengan emoji dan emosi semula jadi ditetapkan aktif oleh sistem IMRAN AI.
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={saveStyle}
              className="min-h-[42px] rounded-xl bg-violet-600 px-5 text-sm font-medium text-white hover:bg-violet-500"
            >
              Simpan Perubahan
            </button>
            {savedNotice && <span className="text-xs text-emerald-400">Tetapan disimpan!</span>}
          </div>
        </div>
      )}

      {tab === 'memory' && (
        <div className="mt-6 space-y-5">
          <div className="flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#13111c] p-4">
            <div className="flex items-center gap-3">
              <Brain className="h-5 w-5 text-violet-400" />
              <div>
                <p className="text-sm font-medium text-white">Memori Jangka Panjang Automatik</p>
                <p className="text-xs text-zinc-400">Ingat pilihan, projek, dan fakta penting secara terasing mengikut akaun anda.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSaveProfile({ memoryEnabled: !profile.memoryEnabled })}
              className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
                profile.memoryEnabled ? 'bg-violet-600 text-white' : 'bg-white/[0.08] text-zinc-400'
              }`}
            >
              {profile.memoryEnabled ? 'Aktif' : 'Dimatikan'}
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newFact.trim()) return;
              onAddMemory(newFact.trim(), newCat);
              setNewFact('');
            }}
            className="flex flex-col gap-2.5 sm:flex-row"
          >
            <input
              value={newFact}
              onChange={(e) => setNewFact(e.target.value)}
              placeholder="Tambah memori manual (cth: Saya sedang belajar React & Firebase)"
              className="min-h-[42px] flex-1 rounded-xl border border-white/[0.08] bg-[#13111c] px-3.5 text-sm text-white focus:border-violet-400 focus:outline-none"
            />
            <select
              value={newCat}
              onChange={(e) => setNewCat(e.target.value as UserMemory['category'])}
              className="min-h-[42px] rounded-xl border border-white/[0.08] bg-[#13111c] px-3 text-sm text-zinc-200 focus:border-violet-400 focus:outline-none"
            >
              <option value="profile">Profil</option>
              <option value="preference">Pilihan</option>
              <option value="project">Projek</option>
              <option value="goal">Matlamat</option>
              <option value="context">Konteks</option>
            </select>
            <button
              type="submit"
              className="min-h-[42px] rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500"
            >
              Tambah
            </button>
          </form>

          <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-[#110f19]">
            {memories.length === 0 ? (
              <p className="p-6 text-center text-sm text-zinc-500">Belum ada memori disimpan.</p>
            ) : (
              memories.map((m) => (
                <div key={m.id} className="flex items-start justify-between gap-3 px-4 py-3.5">
                  <div>
                    <p className="text-sm text-zinc-100">{m.fact}</p>
                    <p className="mt-0.5 text-xs text-zinc-500">
                      {m.category} · {formatRelativeTime(m.updatedAtMs)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteMemory(m.id)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'skills' && (
        <div className="mt-6 space-y-5">
          <form onSubmit={handleSkillSubmit} className="space-y-3 rounded-2xl border border-violet-500/20 bg-[#13111c] p-5">
            <h3 className="text-sm font-semibold text-white">Muat Naik Skill Baharu (.zip)</h3>
            <p className="text-xs text-zinc-400">
              Setiap fail ZIP diimbas secara automatik untuk menyekat fail boleh laku, traversal laluan, dan skrip berbahaya. Tiada kod asing dijalankan secara bebas.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                value={skillName}
                onChange={(e) => setSkillName(e.target.value)}
                required
                placeholder="Nama Skill (cth: Pakar Karangan BM)"
                className="min-h-[42px] rounded-xl border border-white/[0.08] bg-[#09090b] px-3.5 text-sm text-white focus:border-violet-400 focus:outline-none"
              />
              <input
                value={skillDesc}
                onChange={(e) => setSkillDesc(e.target.value)}
                required
                placeholder="Penerangan ringkas Skill"
                className="min-h-[42px] rounded-xl border border-white/[0.08] bg-[#09090b] px-3.5 text-sm text-white focus:border-violet-400 focus:outline-none"
              />
            </div>
            <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-violet-500/35 bg-[#09090b] px-4 text-xs text-violet-200 hover:bg-violet-500/[0.06]">
              <Upload className="h-4 w-4" />
              <span>{skillFile ? `${skillFile.name} (${formatBytes(skillFile.size)})` : 'Pilih fail .zip Skill (maks 10MB)'}</span>
              <input
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(e) => setSkillFile(e.target.files?.[0] || null)}
              />
            </label>
            {skillErr && <p className="text-xs text-rose-400">{skillErr}</p>}
            <button
              type="submit"
              disabled={skillBusy || !skillFile}
              className="min-h-[42px] rounded-xl bg-violet-600 px-5 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50"
            >
              {skillBusy ? 'Mengimbas & Memuat naik...' : 'Imbas & Simpan Skill'}
            </button>
          </form>

          <div className="space-y-3">
            {skills.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/[0.08] p-8 text-center text-sm text-zinc-500">
                Belum ada Skill dimuat naik.
              </div>
            ) : (
              skills.map((s) => (
                <div key={s.id} className="rounded-2xl border border-white/[0.08] bg-[#13111c] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        {s.scanStatus === 'safe' ? (
                          <ShieldCheck className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <ShieldAlert className={`h-4 w-4 ${s.scanStatus === 'blocked' ? 'text-rose-400' : 'text-amber-400'}`} />
                        )}
                        <h4 className="font-medium text-white">{s.name}</h4>
                      </div>
                      <p className="mt-1 text-xs text-zinc-400">{s.description}</p>
                      <p className="mt-1 text-xs text-zinc-500">
                        Status imbasan: {s.scanStatus === 'safe' ? 'Selamat' : s.scanStatus === 'warning' ? 'Amaran' : 'Disekat'} · {s.fileCount} fail
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {s.scanStatus !== 'blocked' && (
                        <button
                          type="button"
                          onClick={() => onToggleSkill(s.id, !s.enabled)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                            s.enabled ? 'bg-violet-600 text-white' : 'bg-white/[0.06] text-zinc-400'
                          }`}
                        >
                          {s.enabled ? 'Aktif' : 'Nyahaktif'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteSkill(s.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {s.scanWarnings.length > 0 && (
                    <ul className="mt-3 space-y-1 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-3 text-xs text-amber-200">
                      {s.scanWarnings.map((w, i) => (
                        <li key={i}>• {w}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------------- 5. PROJEK ---------------- */
export const ProjectsView: React.FC<{
  projects: ProjectSpace[];
  chats: ChatThread[];
  onCreateProject: (name: string, description: string, color: string) => void;
  onDeleteProject: (id: string) => void;
  onOpenChat: (chatId: string) => void;
}> = ({ projects, chats, onCreateProject, onDeleteProject, onOpenChat }) => {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [color, setColor] = useState('#8b5cf6');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreateProject(name.trim(), desc.trim(), color);
    setName('');
    setDesc('');
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold text-white">Projek</h1>
      <p className="mt-1 text-sm text-zinc-400">Kumpulkan perbualan dan fail mengikut projek khusus anda.</p>

      <form onSubmit={submit} className="mt-6 grid gap-3 rounded-2xl border border-white/[0.08] bg-[#13111c] p-4 sm:grid-cols-[1fr_1.4fr_auto]">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          placeholder="Nama projek baharu"
          className="min-h-[42px] rounded-xl border border-white/[0.08] bg-[#09090b] px-3.5 text-sm text-white focus:border-violet-400 focus:outline-none"
        />
        <input
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="Penerangan ringkas"
          className="min-h-[42px] rounded-xl border border-white/[0.08] bg-[#09090b] px-3.5 text-sm text-white focus:border-violet-400 focus:outline-none"
        />
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="h-10 w-10 cursor-pointer rounded-lg border border-white/[0.1] bg-transparent"
            title="Warna projek"
          />
          <button
            type="submit"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500"
          >
            <FolderPlus className="h-4 w-4" />
            Cipta
          </button>
        </div>
      </form>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {projects.map((p) => {
          const linked = chats.filter((c) => c.projectId === p.id);
          return (
            <div key={p.id} className="rounded-2xl border border-white/[0.08] bg-[#13111c] p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: p.color }} />
                  <h3 className="font-semibold text-white">{p.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteProject(p.id)}
                  className="text-zinc-500 hover:text-rose-300"
                  title="Padam projek"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1.5 text-xs text-zinc-400">{p.description || 'Tiada penerangan.'}</p>
              <p className="mt-3 text-xs text-zinc-500">{linked.length} sembang dipautkan</p>
              {linked.length > 0 && (
                <div className="mt-2 space-y-1">
                  {linked.slice(0, 4).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onOpenChat(c.id)}
                      className="block w-full truncate rounded-lg px-2 py-1 text-left text-xs text-violet-300 hover:bg-white/[0.04]"
                    >
                      {c.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ---------------- 6. JARAK JAUH (REMOTE / PWA / OVERLAY) ---------------- */
export const RemoteView: React.FC<{
  overlayEnabled: boolean;
  onToggleOverlay: () => void;
}> = ({ overlayEnabled, onToggleOverlay }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [copied, setCopied] = useState(false);
  const [apkUrl, setApkUrl] = useState(() => {
    if (
      typeof window !== 'undefined' &&
      !window.location.origin.includes('localhost') &&
      !window.location.origin.includes('ais-dev-') &&
      !window.location.origin.includes('ais-pre-')
    ) {
      return window.location.origin;
    }
    return 'https://imran-ai-technology.ai.studio';
  });
  const [apkBusy, setApkBusy] = useState(false);
  const [apkNotice, setApkNotice] = useState<string | null>(null);

  const copyAppUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownloadApkZip = async () => {
    setApkBusy(true);
    setApkNotice(null);
    try {
      const info = await downloadAndroidApkZip({ appUrl: apkUrl, appName: 'IMRAN AI' });
      setApkNotice(
        `Berjaya memuat turun ${info.filename} (${info.fileCount} fail, ${formatBytes(info.size)}). Ekstrak fail ZIP ini untuk membina & memuat turun app-debug.apk.`
      );
    } catch (err) {
      setApkNotice(err instanceof Error ? err.message : 'Gagal menjana fail ZIP APK.');
    } finally {
      setApkBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold text-white">Jarak jauh & Peranti Android</h1>
      <p className="mt-1 text-sm text-zinc-400">
        Pasang IMRAN AI pada Android sebagai PWA, muat turun pakej APK (.ZIP), ekstrak fail, dan aktifkan lingkaran terapung.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-violet-500/20 bg-[#13111c] p-5">
          <Smartphone className="h-5 w-5 text-violet-400" />
          <h3 className="mt-3 font-semibold text-white">Aplikasi PWA & Android</h3>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            {isInstalled
              ? 'IMRAN AI sudah dipasang sebagai aplikasi kendiri pada peranti ini.'
              : isIOS
                ? 'Pada iPhone/iPad: tekan ikon Kongsi (Share) di Safari, kemudian pilih "Add to Home Screen".'
                : 'Pasang terus ke skrin utama telefon Android atau desktop untuk akses pantas seperti aplikasi asli.'}
          </p>
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={install}
              className="mt-4 min-h-[42px] rounded-xl bg-violet-600 px-5 text-sm font-medium text-white hover:bg-violet-500"
            >
              Pasang IMRAN AI (PWA)
            </button>
          )}
        </div>

        <div className="rounded-2xl border border-violet-500/20 bg-[#13111c] p-5">
          <Layers className="h-5 w-5 text-violet-400" />
          <h3 className="mt-3 font-semibold text-white">IMRAN AI Assistant Overlay</h3>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            Lingkaran terapung beranimasi RGB yang boleh dialihkan di skrin bersama panel sembang pantas. Untuk tindanan penuh merentas semua aplikasi Android sistem, gunakan bungkusan Android WebView/Overlay rasmi.
          </p>
          <button
            type="button"
            onClick={onToggleOverlay}
            className={`mt-4 min-h-[42px] rounded-xl px-5 text-sm font-medium transition ${
              overlayEnabled
                ? 'bg-violet-600 text-white hover:bg-violet-500'
                : 'border border-white/[0.12] text-zinc-200 hover:bg-white/[0.05]'
            }`}
          >
            {overlayEnabled ? 'Overlay Aktif' : 'Aktifkan Overlay'}
          </button>
        </div>
      </div>

      {/* Download Android APK ZIP Kit */}
      <div className="mt-4 rounded-2xl border border-violet-500/30 bg-[#13111c] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-xl">
            <h3 className="flex items-center gap-2 font-semibold text-white">
              <Download className="h-4 w-4 text-violet-400" />
              Muat Turun Pakej Android APK (.ZIP)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Muat turun projek Android WebView lengkap dalam format <span className="font-mono text-zinc-300">IMRAN-AI-Android-APK.zip</span> lengkap dengan sokongan kamera, mikrofon Live Voice, ikon aplikasi, skrip percuma GitHub Actions (<span className="font-mono text-zinc-300">build-apk.yml</span>), dan panduan penuh Bahasa Melayu.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href="https://github.com/ejannman2010-netizen/Imran-Ai/releases/latest/download/IMRAN-AI.apk"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-medium text-white transition hover:bg-violet-500"
            >
              <Download className="h-4 w-4" />
              Muat Turun APK Terus
            </a>
            <button
              type="button"
              onClick={handleDownloadApkZip}
              disabled={apkBusy}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/[0.12] px-4 text-sm font-medium text-zinc-200 transition hover:bg-white/[0.06] disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {apkBusy ? 'Menjana ZIP...' : 'Projek APK (.ZIP)'}
            </button>
          </div>
        </div>

        <div className="mt-4">
          <label className="block text-[11px] font-medium text-zinc-400">
            URL Aplikasi IMRAN AI untuk dibungkus dalam APK
          </label>
          <input
            type="url"
            value={apkUrl}
            onChange={(e) => setApkUrl(e.target.value)}
            placeholder="https://imran-ai-technology.ai.studio"
            className="mt-1.5 min-h-[40px] w-full rounded-xl border border-white/[0.08] bg-[#09090b] px-3.5 font-mono text-xs text-zinc-200 focus:border-violet-400 focus:outline-none"
          />
        </div>

        {apkNotice && (
          <p className="mt-3 rounded-xl border border-violet-500/25 bg-violet-500/10 px-3.5 py-2.5 text-xs text-violet-200">
            {apkNotice}
          </p>
        )}

        <ol className="mt-4 space-y-1.5 text-xs text-zinc-400">
          <li>1. Tekan <span className="font-medium text-zinc-200">Muat Turun APK Terus</span> untuk memuat turun <span className="font-mono text-zinc-300">IMRAN-AI.apk</span> terus dari GitHub Releases tanpa perlu ekstrak ZIP.</li>
          <li>2. Atau tekan <span className="font-medium text-zinc-200">Projek APK (.ZIP)</span> jika mahu membina sendiri di GitHub Actions / Android Studio.</li>
          <li>3. Pasang <span className="font-mono text-zinc-300">IMRAN-AI.apk</span> pada telefon Android 9+ (benarkan pemasangan dari sumber pelayar jika diminta).</li>
        </ol>
      </div>

      {/* In-app ZIP / APK Extractor */}
      <div className="mt-4">
        <ZipExtractorCard />
      </div>

      <div className="mt-4 rounded-2xl border border-white/[0.08] bg-[#13111c] p-5">
        <h3 className="font-semibold text-white">Pautan Akses Merentas Peranti</h3>
        <p className="mt-1 text-xs text-zinc-400">Salin pautan ini untuk membuka ruang sembang IMRAN AI anda yang disegerakkan melalui Firebase pada peranti lain.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            readOnly
            value={typeof window !== 'undefined' ? window.location.origin : ''}
            className="min-h-[42px] flex-1 rounded-xl border border-white/[0.08] bg-[#09090b] px-3.5 font-mono text-xs text-zinc-300"
          />
          <button
            type="button"
            onClick={copyAppUrl}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-white/[0.08] px-4 text-xs font-medium text-white hover:bg-white/[0.14]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Disalin' : 'Salin Pautan'}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 7. TEROKA (FREE CONNECTORS + PROMPT STARTERS) ---------------- */
export const ExploreView: React.FC<{
  onStartPrompt: (prompt: string) => void;
  aiProviders?: AIProviderInfo[];
  selectedProvider?: AIProviderId;
  onSelectProvider?: (id: AIProviderId) => void;
}> = ({ onStartPrompt, aiProviders = DEFAULT_AI_PROVIDERS, selectedProvider = 'auto', onSelectProvider }) => {
  const [activeConnector, setActiveConnector] = useState('open_meteo');
  const [queryInput, setQueryInput] = useState('Kuala Lumpur');
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const iconFor = (id: string) => {
    switch (id) {
      case 'open_meteo': return <CloudSun className="h-4 w-4 text-violet-300" />;
      case 'wikipedia': return <Globe className="h-4 w-4 text-violet-300" />;
      case 'exchange_rate': return <Coins className="h-4 w-4 text-violet-300" />;
      case 'open_library': return <BookOpen className="h-4 w-4 text-violet-300" />;
      case 'world_time': return <Clock className="h-4 w-4 text-violet-300" />;
      default: return <Calculator className="h-4 w-4 text-violet-300" />;
    }
  };

  const runTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const params =
        activeConnector === 'open_meteo'
          ? { city: queryInput }
          : activeConnector === 'exchange_rate'
            ? { from: 'USD', to: 'MYR', amount: Number(queryInput) || 100 }
            : activeConnector === 'world_time'
              ? { timeZone: queryInput || 'Asia/Kuala_Lumpur' }
              : activeConnector === 'calculator'
                ? { expression: queryInput }
                : { query: queryInput };

      const res = await fetch('/api/connectors/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectorId: activeConnector, params }),
      });
      const data = await res.json();
      setResult(JSON.stringify(data, null, 2));
    } catch (err) {
      setResult(err instanceof Error ? err.message : 'Gagal menjalankan penyambung.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="relative overflow-hidden rounded-3xl border border-violet-500/20">
        <img
          src="/src/assets/images/explore_banner_dark_1798244753849.jpg"
          alt="Teroka penyambung percuma IMRAN AI"
          referrerPolicy="no-referrer"
          className="h-48 w-full object-cover sm:h-56"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090b] via-[#09090b]/55 to-transparent" />
        <div className="absolute bottom-5 left-5 right-5">
          <h1 className="text-2xl font-semibold text-white">Teroka Penyambung Percuma</h1>
          <p className="mt-1 text-sm text-zinc-300">
            Integrasi API terbuka percuma yang sedia digunakan terus di dalam sembang IMRAN AI.
          </p>
        </div>
      </div>

      <div className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <Cpu className="h-4 w-4 text-violet-300" />
              Penyambung AI Percuma
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Pilih enjin AI percuma seperti Cloudflare Workers AI, OpenRouter Free, Groq, Hugging Face, atau Gemini bawaan.
            </p>
          </div>
          <span className="text-[11px] text-zinc-400">
            Kunci API pilihan ditetapkan melalui Settings &gt; Secrets
          </span>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {aiProviders.map((p) => {
            const isSelected = selectedProvider === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectProvider?.(p.id)}
                className={`rounded-2xl border p-4 text-left transition ${
                  isSelected
                    ? 'border-violet-500/60 bg-violet-500/[0.1]'
                    : 'border-white/[0.08] bg-[#13111c] hover:border-violet-500/30'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">{p.name}</span>
                  <span
                    className={`text-[11px] font-medium ${
                      p.configured ? 'text-emerald-400' : 'text-zinc-500'
                    }`}
                  >
                    {isSelected ? 'Dipilih' : p.configured ? 'Aktif' : 'Perlu Secret'}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">{p.description}</p>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                  <span className="text-violet-300">{p.freeQuota}</span>
                  <span className="font-mono text-zinc-500">{p.modelLabel}</span>
                </div>
                {!p.configured && p.envHint.length > 0 && (
                  <p className="mt-2 border-t border-white/[0.06] pt-2 font-mono text-[10px] text-zinc-500">
                    Secret: {p.envHint.join(' + ')}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <h2 className="mt-8 text-base font-semibold text-white">Penyambung Data Terbuka Percuma</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FREE_CONNECTORS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setActiveConnector(c.id);
              setResult(null);
              setQueryInput(
                c.id === 'open_meteo' ? 'Kuala Lumpur'
                  : c.id === 'exchange_rate' ? '100'
                  : c.id === 'world_time' ? 'Asia/Kuala_Lumpur'
                  : c.id === 'calculator' ? '(250 * 1.06) + 45'
                  : c.id === 'wikipedia' ? 'Menara Berkembar Petronas'
                  : 'Artificial Intelligence'
              );
            }}
            className={`rounded-2xl border p-4 text-left transition ${
              activeConnector === c.id
                ? 'border-violet-500/50 bg-violet-500/[0.08]'
                : 'border-white/[0.08] bg-[#13111c] hover:border-violet-500/30'
            }`}
          >
            <div className="flex items-center gap-2">
              {iconFor(c.id)}
              <span className="text-sm font-semibold text-white">{c.name}</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{c.description}</p>
            <p className="mt-2 text-[11px] text-violet-300">{c.endpointLabel}</p>
          </button>
        ))}
      </div>

      <form onSubmit={runTest} className="mt-6 rounded-2xl border border-white/[0.08] bg-[#13111c] p-4 sm:p-5">
        <p className="text-xs font-medium text-zinc-300">
          Uji penyambung langsung: {FREE_CONNECTORS.find((x) => x.id === activeConnector)?.name}
        </p>
        <div className="mt-2.5 flex gap-2">
          <input
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            className="min-h-[42px] flex-1 rounded-xl border border-white/[0.08] bg-[#09090b] px-3.5 text-sm text-white focus:border-violet-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy}
            className="min-h-[42px] rounded-xl bg-violet-600 px-5 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50"
          >
            {busy ? 'Menjalankan...' : 'Uji API'}
          </button>
        </div>
        {result && (
          <pre className="mt-3 max-h-64 overflow-auto rounded-xl border border-white/[0.06] bg-[#09090b] p-3 font-mono text-xs text-violet-200">
            {result}
          </pre>
        )}
      </form>

      <h2 className="mt-8 text-base font-semibold text-white">Idea Sembang Pantas</h2>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {[
          'Buat kuiz 5 soalan sejarah Malaysia interaktif untuk saya!',
          'Semak cuaca Kuala Lumpur hari ini dan cadangkan aktiviti santai.',
          'Bina carta perbandingan pertumbuhan pengguna AI dari 2022 hingga 2026.',
          'Jana satu fail README.md dan struktur projek web React yang kemas dalam ZIP.',
        ].map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => onStartPrompt(prompt)}
            className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#13111c] px-4 py-3 text-left text-xs text-zinc-200 transition hover:border-violet-500/40 hover:text-white"
          >
            <span>{prompt}</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
          </button>
        ))}
      </div>
    </div>
  );
};
