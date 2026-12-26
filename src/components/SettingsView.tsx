import React, { useState } from 'react';
import {
  Check,
  Code2,
  Download,
  ExternalLink,
  FileText,
  Lock,
  LogOut,
  Mail,
  Play,
  Shield,
  Sliders,
  Trash2,
  User,
  Users,
  Volume2,
} from 'lucide-react';
import { VOICE_PERSONAS, type SettingsTab, type UserProfile } from '../shared/types';
import { hashPin } from '../lib/firebase';
import { generateAndDownloadFile } from '../lib/fileGenerator';

interface Props {
  isAuthenticated: boolean;
  emailVerified: boolean;
  profile: UserProfile;
  initialTab?: SettingsTab;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onSaveProfile: (updates: Partial<UserProfile>) => void;
  onClearLocalData: () => void;
  onDeleteAccount: () => Promise<{ deletedAuth: boolean; requiresRecentLogin: boolean }>;
  onOpenCustomize: () => void;
}

const SETTINGS_NAV: Array<{ id: SettingsTab; label: string; icon: React.ReactNode }> = [
  { id: 'account', label: 'Akaun', icon: <User className="h-4 w-4" /> },
  { id: 'switch_account', label: 'Tukar akaun', icon: <Users className="h-4 w-4" /> },
  { id: 'customize', label: 'Sesuaikan IMRAN AI', icon: <Sliders className="h-4 w-4" /> },
  { id: 'voice', label: 'Suara', icon: <Volume2 className="h-4 w-4" /> },
  { id: 'security', label: 'Keselamatan', icon: <Lock className="h-4 w-4" /> },
  { id: 'codex', label: 'Codex', icon: <Code2 className="h-4 w-4" /> },
  { id: 'privacy', label: 'Privasi', icon: <Shield className="h-4 w-4" /> },
  { id: 'privacy_policy', label: 'Privacy Policy', icon: <FileText className="h-4 w-4" /> },
  { id: 'terms', label: 'Terms of Service', icon: <FileText className="h-4 w-4" /> },
  { id: 'contact', label: 'Hubungi Kami', icon: <Mail className="h-4 w-4" /> },
  { id: 'delete_account', label: 'Padam Akaun', icon: <Trash2 className="h-4 w-4" /> },
];

export const SettingsView: React.FC<Props> = ({
  isAuthenticated,
  emailVerified,
  profile,
  initialTab = 'account',
  onOpenAuth,
  onSignOut,
  onSaveProfile,
  onClearLocalData,
  onDeleteAccount,
  onOpenCustomize,
}) => {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [playingVoice, setPlayingVoice] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinSaved, setPinSaved] = useState(false);

  // Account deletion state
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteStatus, setDeleteStatus] = useState<string | null>(null);

  // Codex quick project generator
  const [projectName, setProjectName] = useState('imran-starter-app');
  const [codexTemplate, setCodexTemplate] = useState<'react' | 'node' | 'python'>('react');
  const [codexBusy, setCodexBusy] = useState(false);

  const playVoiceSample = async (voiceId: string) => {
    const persona = VOICE_PERSONAS.find((v) => v.id === voiceId);
    if (!persona) return;
    setPlayingVoice(voiceId);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: persona.sampleText, voiceId }),
      });
      const data = await res.json();
      if (!data.fallback && data.audioBase64) {
        const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
        audio.onended = () => setPlayingVoice(null);
        audio.onerror = () => setPlayingVoice(null);
        await audio.play();
        return;
      }
      // Graceful browser speechSynthesis fallback
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(persona.sampleText);
        utter.lang = 'ms-MY';
        utter.pitch = persona.pitch;
        utter.rate = persona.rate;
        utter.onend = () => setPlayingVoice(null);
        utter.onerror = () => setPlayingVoice(null);
        window.speechSynthesis.speak(utter);
      } else {
        setPlayingVoice(null);
      }
    } catch {
      setPlayingVoice(null);
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.length < 4 || pinInput.length > 8) return;
    const digest = await hashPin(pinInput);
    onSaveProfile({ lockPinHash: digest });
    setPinInput('');
    setPinSaved(true);
    setTimeout(() => setPinSaved(false), 2500);
  };

  const downloadCodexProject = async () => {
    setCodexBusy(true);
    try {
      const cleanName = projectName.trim().replace(/[^a-zA-Z0-9_-]/g, '-') || 'imran-project';
      const files =
        codexTemplate === 'python'
          ? [
              { path: `${cleanName}/main.py`, content: 'print("Selamat datang ke projek Python IMRAN AI!")\n' },
              { path: `${cleanName}/requirements.txt`, content: '# Tambah pakej Python anda di sini\n' },
              { path: `${cleanName}/README.md`, content: `# ${cleanName}\n\nDijana oleh IMRAN AI Codex.\n` },
            ]
          : codexTemplate === 'node'
            ? [
                {
                  path: `${cleanName}/package.json`,
                  content: JSON.stringify({ name: cleanName, type: 'module', scripts: { start: 'node index.js' } }, null, 2),
                },
                { path: `${cleanName}/index.js`, content: 'console.log("Pelayan Node.js IMRAN AI sedia!");\n' },
                { path: `${cleanName}/README.md`, content: `# ${cleanName}\n\nDijana oleh IMRAN AI Codex.\n` },
              ]
            : [
                {
                  path: `${cleanName}/package.json`,
                  content: JSON.stringify({ name: cleanName, private: true, type: 'module', scripts: { dev: 'vite' } }, null, 2),
                },
                { path: `${cleanName}/index.html`, content: `<!doctype html><html lang="ms"><head><title>${cleanName}</title></head><body><div id="root"></div></body></html>` },
                { path: `${cleanName}/src/App.tsx`, content: 'export default function App() {\n  return <h1>Hai dari IMRAN AI Codex!</h1>;\n}\n' },
                { path: `${cleanName}/README.md`, content: `# ${cleanName}\n\nStruktur asas projek React + Vite dijana oleh IMRAN AI.\n` },
              ];

      await generateAndDownloadFile({
        filename: `${cleanName}.zip`,
        format: 'zip',
        title: cleanName,
        content: '',
        files,
      });
    } finally {
      setCodexBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold text-white">Tetapan</h1>
      <p className="mt-1 text-sm text-zinc-400">Urus akaun, pilihan suara, keselamatan, Codex, dan privasi IMRAN AI anda.</p>

      <div className="mt-6 grid gap-6 md:grid-cols-[220px_1fr]">
        <nav className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
          {SETTINGS_NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex min-h-[42px] shrink-0 items-center gap-2.5 rounded-xl px-3.5 text-sm font-medium transition ${
                tab === item.id
                  ? 'bg-violet-600/20 text-violet-200 border border-violet-500/30'
                  : 'border border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
              }`}
            >
              {item.icon}
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="rounded-2xl border border-white/[0.08] bg-[#13111c] p-5 sm:p-6">
          {(tab === 'account' || tab === 'switch_account') && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-white">
                {tab === 'switch_account' ? 'Tukar akaun' : 'Akaun'}
              </h2>
              {isAuthenticated ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-white/[0.07] bg-[#09090b] p-4">
                    <p className="font-medium text-white">{profile.displayName}</p>
                    <p className="text-xs text-zinc-400">{profile.email || 'Akaun Google'}</p>
                    <p className="mt-2 text-xs text-zinc-500">
                      Pengesahan e-mel: {emailVerified ? 'Disahkan' : 'Menunggu pengesahan'} · Status umur:{' '}
                      {profile.isMinor ? 'Bawah umur (Dilindungi)' : 'Dewasa'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="min-h-[42px] rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500"
                    >
                      Tukar Akaun Lain
                    </button>
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/[0.12] px-4 text-sm text-zinc-200 hover:bg-white/[0.05]"
                    >
                      <LogOut className="h-4 w-4" />
                      Log Keluar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm text-zinc-400">
                    Anda sedang menggunakan mod tetamu. Log masuk untuk menyegerakkan sejarah sembang, memori jangka panjang, projek, dan Skills melalui Firebase.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="min-h-[44px] rounded-xl bg-violet-600 px-5 text-sm font-medium text-white hover:bg-violet-500"
                  >
                    Log Masuk / Daftar Akaun
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'customize' && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-white">Sesuaikan IMRAN AI</h2>
              <p className="text-sm text-zinc-400">
                Ubah gaya komunikasi, urus memori jangka panjang, dan muat naik pakej Skills ZIP di ruang Penyesuaian.
              </p>
              <button
                type="button"
                onClick={onOpenCustomize}
                className="min-h-[42px] rounded-xl bg-violet-600 px-5 text-sm font-medium text-white hover:bg-violet-500"
              >
                Buka Ruang Sesuaikan
              </button>
            </div>
          )}

          {tab === 'voice' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-white">Pilihan Suara AI</h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Dengar sampel setiap suara terlebih dahulu sebelum memilih suara kegemaran anda untuk bacaan teks dan Live Voice.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {VOICE_PERSONAS.map((voice) => {
                  const selected = profile.selectedVoice === voice.id;
                  const playing = playingVoice === voice.id;
                  return (
                    <div
                      key={voice.id}
                      className={`rounded-2xl border p-4 transition ${
                        selected
                          ? 'border-violet-500/60 bg-violet-500/[0.08]'
                          : 'border-white/[0.08] bg-[#09090b]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-white">{voice.label}</p>
                          <p className="text-xs text-zinc-400">{voice.subtitle}</p>
                        </div>
                        {selected && <Check className="h-4 w-4 text-violet-300" />}
                      </div>
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => playVoiceSample(voice.id)}
                          disabled={playing}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 text-xs text-zinc-200 hover:bg-white/[0.06] disabled:opacity-60"
                        >
                          <Play className="h-3 w-3" />
                          {playing ? 'Dimainkan...' : 'Sampel'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onSaveProfile({ selectedVoice: voice.id })}
                          className={`min-h-[36px] rounded-lg px-3 text-xs font-medium ${
                            selected
                              ? 'bg-violet-600/30 text-violet-200'
                              : 'bg-violet-600 text-white hover:bg-violet-500'
                          }`}
                        >
                          {selected ? 'Dipilih' : 'Pilih Suara'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'security' && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-white">Keselamatan</h2>
              <p className="text-sm text-zinc-400">
                Tetapkan kod PIN untuk ciri Kunci Sembang. Kod PIN disimpan sebagai hash SHA-256 yang selamat.
              </p>
              <form onSubmit={handleSavePin} className="flex flex-wrap items-center gap-2.5">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  minLength={4}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="PIN 4–8 digit baharu"
                  className="min-h-[42px] w-48 rounded-xl border border-white/[0.1] bg-[#09090b] px-3.5 text-sm text-white tracking-widest focus:border-violet-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={pinInput.length < 4}
                  className="min-h-[42px] rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50"
                >
                  Simpan PIN
                </button>
                {pinSaved && <span className="text-xs text-emerald-400">PIN keselamatan dikemas kini!</span>}
              </form>
              <p className="text-xs text-zinc-500">
                Status kunci: {profile.lockPinHash ? 'PIN aktif' : 'Belum ditetapkan'} · Semua kunci API kekal di pelayan backend.
              </p>
            </div>
          )}

          {tab === 'codex' && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-white">Codex — Penjana Struktur Projek</h2>
              <p className="text-sm text-zinc-400">
                Jana dan muat turun struktur projek pembangunan lengkap dalam format fail ZIP untuk dibina terus di komputer anda.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="Nama folder projek"
                  className="min-h-[42px] rounded-xl border border-white/[0.1] bg-[#09090b] px-3.5 text-sm text-white focus:border-violet-400 focus:outline-none"
                />
                <select
                  value={codexTemplate}
                  onChange={(e) => setCodexTemplate(e.target.value as 'react' | 'node' | 'python')}
                  className="min-h-[42px] rounded-xl border border-white/[0.1] bg-[#09090b] px-3 text-sm text-white focus:border-violet-400 focus:outline-none"
                >
                  <option value="react">React + Vite (TypeScript)</option>
                  <option value="node">Node.js ESM Starter</option>
                  <option value="python">Python Starter</option>
                </select>
              </div>
              <button
                type="button"
                onClick={downloadCodexProject}
                disabled={codexBusy}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                {codexBusy ? 'Menjana ZIP...' : 'Muat Turun Projek ZIP'}
              </button>
            </div>
          )}

          {tab === 'privacy' && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-white">Privasi</h2>
              <p className="text-sm text-zinc-400">
                Setiap akaun diasingkan dengan ketat melalui Firebase Security Rules. Hanya anda yang boleh mengakses perbualan, memori, projek, dan fail anda.
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href="https://www.termsfeed.com/live/e96b3bbe-5d87-4ccd-a015-6434a90b1b4d"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-violet-500/35 bg-violet-500/10 px-4 text-sm font-medium text-violet-200 transition hover:bg-violet-500/20"
                >
                  <ExternalLink className="h-4 w-4" />
                  Buka Dasar Privasi Rasmi
                </a>
                <button
                  type="button"
                  onClick={onClearLocalData}
                  className="min-h-[42px] rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 text-sm font-medium text-rose-200 hover:bg-rose-500/20"
                >
                  Kosongkan Cache Tempatan Peranti Ini
                </button>
              </div>
            </div>
          )}

          {tab === 'privacy_policy' && (
            <div className="space-y-4 text-sm leading-relaxed text-zinc-300">
              <h2 className="text-lg font-semibold text-white">Privacy Policy — IMRAN AI Technologies</h2>
              <p>
                IMRAN AI mengutamakan privasi pengguna. Data profil, sejarah sembang, memori jangka panjang, projek, dan Skills disimpan secara terasing mengikut ID pengguna dalam pangkalan data awan yang dilindungi.
              </p>
              <p>
                Permintaan AI diproses melalui pelayan perantara selamat bagi memastikan tiada kunci API didedahkan kepada pelayar pengguna. Pengguna bawah 18 tahun dilindungi dengan keperluan kebenaran ibu bapa/penjaga.
              </p>
              <p>
                Anda boleh memadam memori, sejarah sembang, atau fail pustaka anda pada bila-bila masa melalui antara muka aplikasi.
              </p>
              <div className="rounded-2xl border border-violet-500/25 bg-[#09090b] p-4">
                <p className="text-xs font-medium text-zinc-400">Dokumen Dasar Privasi Rasmi</p>
                <a
                  href="https://www.termsfeed.com/live/e96b3bbe-5d87-4ccd-a015-6434a90b1b4d"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-2 break-all text-sm font-medium text-violet-300 underline decoration-violet-400/40 underline-offset-2 transition hover:text-violet-200"
                >
                  <span>https://www.termsfeed.com/live/e96b3bbe-5d87-4ccd-a015-6434a90b1b4d</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                </a>
                <div className="mt-3">
                  <a
                    href="https://www.termsfeed.com/live/e96b3bbe-5d87-4ccd-a015-6434a90b1b4d"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-medium text-white transition hover:bg-violet-500"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Baca Privacy Policy Penuh
                  </a>
                </div>
                <p className="mt-3 text-xs text-zinc-400">
                  Organisasi: <span className="font-medium text-zinc-200">IMRAN AI Technologies</span> · E-mel rasmi:{' '}
                  <a href="mailto:imranaitechnologies@gmail.com" className="text-violet-300 underline decoration-violet-400/40">
                    imranaitechnologies@gmail.com
                  </a>
                </p>
              </div>
            </div>
          )}

          {tab === 'terms' && (
            <div className="space-y-3 text-sm leading-relaxed text-zinc-300">
              <h2 className="text-lg font-semibold text-white">Terms of Service — IMRAN AI Technologies</h2>
              <p>
                Dengan menggunakan IMRAN AI, anda bersetuju untuk menggunakan pembantu AI ini secara bertanggungjawab, beretika, dan mematuhi undang-undang yang berkuat kuasa.
              </p>
              <p>
                Fail ZIP yang dimuat naik ke sistem Skills akan melalui imbasan keselamatan automatik dan tidak dibenarkan menjalankan kod boleh laku atau skrip berbahaya.
              </p>
              <p>
                Maklumat carian web semasa disediakan melalui penyambung pihak ketiga; sila sahkan fakta kritikal seperti kesihatan, kewangan, dan perundangan daripada sumber rasmi.
              </p>
              <p className="pt-2 text-xs text-zinc-400">
                Pertanyaan rasmi: <span className="font-medium text-violet-300">IMRAN AI Technologies</span> ·{' '}
                <a href="mailto:imranaitechnologies@gmail.com" className="text-violet-300 underline decoration-violet-400/40">
                  imranaitechnologies@gmail.com
                </a>
              </p>
            </div>
          )}

          {tab === 'contact' && (
            <div className="space-y-4 text-sm leading-relaxed text-zinc-300">
              <h2 className="text-lg font-semibold text-white">Hubungi Kami (Contact Us)</h2>
              <p>
                Ada soalan, maklum balas, laporan ralat, atau permintaan sokongan akaun untuk IMRAN AI? Hubungi pasukan rasmi kami terus melalui e-mel.
              </p>
              <div className="rounded-2xl border border-violet-500/25 bg-[#09090b] p-4 space-y-2">
                <p className="text-xs font-medium text-zinc-400">Organisasi</p>
                <p className="text-base font-semibold text-white">IMRAN AI Technologies</p>
                <p className="pt-2 text-xs font-medium text-zinc-400">E-mel Sokongan Rasmi</p>
                <a
                  href="mailto:imranaitechnologies@gmail.com?subject=Sokongan%20IMRAN%20AI"
                  className="inline-flex items-center gap-2 text-sm font-medium text-violet-300 underline decoration-violet-400/40 hover:text-violet-200"
                >
                  <Mail className="h-4 w-4" />
                  imranaitechnologies@gmail.com
                </a>
              </div>
              <a
                href="mailto:imranaitechnologies@gmail.com?subject=Sokongan%20IMRAN%20AI"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-medium text-white transition hover:bg-violet-500"
              >
                <Mail className="h-4 w-4" />
                Hantar E-mel Sekarang
              </a>
            </div>
          )}

          {tab === 'delete_account' && (
            <div className="space-y-4 text-sm leading-relaxed text-zinc-300">
              <h2 className="text-lg font-semibold text-rose-300">Padam Akaun & Data Pengguna</h2>
              <p>
                Tindakan ini akan memadam semua sejarah sembang, memori jangka panjang, projek, Skills, fail pustaka, dan profil anda daripada Firebase secara kekal.
              </p>
              {isAuthenticated ? (
                <div className="space-y-3 rounded-2xl border border-rose-500/30 bg-rose-500/[0.06] p-4">
                  <p className="text-xs text-rose-200">
                    Untuk mengesahkan pemadaman kekal bagi akaun <span className="font-semibold">{profile.email || profile.displayName}</span>, taip <span className="font-mono font-semibold">PADAM</span> di bawah.
                  </p>
                  <input
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="Taip PADAM"
                    className="min-h-[42px] w-full max-w-xs rounded-xl border border-rose-500/35 bg-[#09090b] px-3.5 text-sm text-white focus:border-rose-400 focus:outline-none"
                  />
                  <div>
                    <button
                      type="button"
                      disabled={deleteConfirmText.trim().toUpperCase() !== 'PADAM' || deleteBusy}
                      onClick={async () => {
                        setDeleteBusy(true);
                        setDeleteStatus(null);
                        try {
                          const res = await onDeleteAccount();
                          setDeleteConfirmText('');
                          if (res.deletedAuth) {
                            setDeleteStatus('Akaun dan semua data anda telah berjaya dipadam secara kekal.');
                          } else if (res.requiresRecentLogin) {
                            setDeleteStatus('Semua data Firestore telah dipadam. Sila log masuk semula sebentar untuk melengkapkan pemadaman akaun Firebase Auth.');
                          }
                        } catch (err) {
                          setDeleteStatus(err instanceof Error ? err.message : 'Gagal memadam akaun buat masa ini.');
                        } finally {
                          setDeleteBusy(false);
                        }
                      }}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-rose-600 px-5 text-sm font-medium text-white transition hover:bg-rose-500 disabled:opacity-45"
                    >
                      <Trash2 className="h-4 w-4" />
                      {deleteBusy ? 'Memadam Akaun...' : 'Padam Akaun Kekal'}
                    </button>
                  </div>
                  {deleteStatus && (
                    <p className="text-xs text-rose-100">{deleteStatus}</p>
                  )}
                </div>
              ) : (
                <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-[#09090b] p-4">
                  <p className="text-xs text-zinc-400">
                    Anda sedang berada dalam mod tetamu. Anda boleh mengosongkan cache tempatan di peranti ini atau menghubungi kami untuk permintaan pemadaman data akaun berdaftar.
                  </p>
                  <button
                    type="button"
                    onClick={onClearLocalData}
                    className="min-h-[40px] rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
                  >
                    Kosongkan Data Tempatan
                  </button>
                </div>
              )}
              <p className="text-xs text-zinc-500">
                Perlukan bantuan manual? E-mel <a href="mailto:imranaitechnologies@gmail.com?subject=Permintaan%20Padam%20Akaun%20IMRAN%20AI" className="text-violet-300 underline">imranaitechnologies@gmail.com</a>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
