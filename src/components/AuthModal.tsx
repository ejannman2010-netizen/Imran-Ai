import React, { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { registerEmail, signInEmail, signInWithGoogle, updateUserProfile } from '../lib/firebase';
import { calculateAge } from '../lib/uiParser';

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: (message?: string) => void;
}

export const AuthModal: React.FC<Props> = ({ open, onClose, onSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [consentInfo, setConsentInfo] = useState<{ mailtoUrl: string; code: string; notice: string } | null>(null);

  if (!open) return null;

  const age = birthDate ? calculateAge(birthDate) : null;
  const isMinor = age !== null && age < 18;

  const handleGoogle = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
      onSuccess('Berjaya log masuk dengan Google!');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Log masuk Google gagal.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInEmail(email.trim(), password);
        onSuccess('Selamat kembali ke IMRAN AI!');
        onClose();
      } else {
        if (!birthDate) {
          throw new Error('Sila masukkan tarikh lahir anda untuk perlindungan keselamatan umur.');
        }
        if (isMinor && (!parentEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail.trim()))) {
          throw new Error('Pengguna bawah 18 tahun perlu memasukkan e-mel ibu bapa atau penjaga yang sah.');
        }
        const cred = await registerEmail(email.trim(), password, displayName || 'Pengguna IMRAN AI');
        await updateUserProfile(cred.user.uid, {
          displayName: displayName.trim() || 'Pengguna IMRAN AI',
          birthDate,
          isMinor,
          parentalConsentStatus: isMinor ? 'pending' : 'not_required',
          parentEmail: isMinor ? parentEmail.trim() : '',
        }).catch(() => undefined);

        if (isMinor) {
          const res = await fetch('/api/parental-consent', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ parentEmail: parentEmail.trim(), childName: displayName.trim() || 'Pengguna' }),
          });
          const data = await res.json();
          if (res.ok) {
            setConsentInfo({ mailtoUrl: data.mailtoUrl, code: data.code, notice: data.notice });
            return;
          }
        }
        onSuccess('Akaun berjaya didaftarkan! Sila semak e-mel untuk pengesahan.');
        onClose();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Log masuk e-mel/kata laluan belum diaktifkan dalam konsol Firebase. Sila gunakan Log Masuk Google buat masa ini, atau aktifkan Email/Password di Firebase Console > Authentication > Sign-in method.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="imran-fade-up relative w-full max-w-md rounded-3xl border border-violet-500/25 bg-[#0f0c18] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
          aria-label="Tutup"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <BrandMark size={36} />
          <div>
            <h2 className="text-lg font-semibold text-white">Akaun IMRAN AI</h2>
            <p className="text-xs text-zinc-400">Simpan sembang, memori jangka panjang & Skills di awan</p>
          </div>
        </div>

        {consentInfo ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-violet-500/25 bg-violet-500/10 p-4 text-sm text-zinc-200">
              <div className="flex items-center gap-2 font-medium text-violet-200">
                <ShieldCheck className="h-4 w-4" />
                Perlindungan Bawah Umur Aktif
              </div>
              <p className="mt-2 text-xs leading-relaxed text-zinc-300">{consentInfo.notice}</p>
              <p className="mt-2 font-mono text-xs text-violet-200">Kod Pengesahan: {consentInfo.code}</p>
            </div>
            <div className="flex flex-col gap-2">
              <a
                href={consentInfo.mailtoUrl}
                className="flex min-h-[44px] items-center justify-center rounded-xl bg-violet-600 text-sm font-medium text-white hover:bg-violet-500"
              >
                Buka Draf E-mel Ibu Bapa
              </a>
              <button
                type="button"
                onClick={() => {
                  setConsentInfo(null);
                  onSuccess('Akaun dicipta dalam mod perlindungan bawah umur.');
                  onClose();
                }}
                className="min-h-[42px] rounded-xl border border-white/[0.1] text-sm text-zinc-200 hover:bg-white/[0.05]"
              >
                Teruskan ke IMRAN AI
              </button>
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogle}
              className="mt-5 flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-xl bg-white text-sm font-semibold text-zinc-900 transition hover:bg-zinc-100 disabled:opacity-60"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z" />
                <path fill="#FBBC05" d="M5.28 14.3A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.3V6.6H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.4l4-3.1z" />
                <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.6 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4 3.1C6.23 6.86 8.88 4.75 12 4.75z" />
              </svg>
              Teruskan dengan Google
            </button>

            <div className="my-4 flex items-center gap-3 text-xs text-zinc-500">
              <div className="h-px flex-1 bg-white/[0.08]" />
              <span>atau e-mel</span>
              <div className="h-px flex-1 bg-white/[0.08]" />
            </div>

            <div className="mb-4 grid grid-cols-2 rounded-xl bg-white/[0.04] p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`min-h-[36px] rounded-lg font-medium transition ${
                  mode === 'login' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Log Masuk
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`min-h-[36px] rounded-lg font-medium transition ${
                  mode === 'register' ? 'bg-violet-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Daftar Akaun
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'register' && (
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Nama penuh"
                  className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#09090b] px-3.5 text-sm text-white placeholder-zinc-500 focus:border-violet-400 focus:outline-none"
                />
              )}
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Alamat e-mel"
                className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#09090b] px-3.5 text-sm text-white placeholder-zinc-500 focus:border-violet-400 focus:outline-none"
              />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Kata laluan (min 6 aksara)"
                className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#09090b] px-3.5 text-sm text-white placeholder-zinc-500 focus:border-violet-400 focus:outline-none"
              />
              {mode === 'register' && (
                <>
                  <div>
                    <label className="mb-1 block text-xs text-zinc-400">Tarikh lahir (wajib untuk polisi keselamatan)</label>
                    <input
                      type="date"
                      required
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-white/[0.1] bg-[#09090b] px-3.5 text-sm text-white focus:border-violet-400 focus:outline-none"
                    />
                  </div>
                  {isMinor && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                      <p className="mb-2 text-xs text-amber-200">
                        Perlindungan bawah 18 tahun: Sila masukkan e-mel ibu bapa / penjaga untuk kebenaran.
                      </p>
                      <input
                        type="email"
                        required
                        value={parentEmail}
                        onChange={(e) => setParentEmail(e.target.value)}
                        placeholder="E-mel ibu bapa / penjaga"
                        className="min-h-[40px] w-full rounded-lg border border-amber-400/30 bg-[#09090b] px-3 text-sm text-white placeholder-zinc-500 focus:border-amber-300 focus:outline-none"
                      />
                    </div>
                  )}
                </>
              )}

              {error && (
                <p className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="min-h-[46px] w-full rounded-xl bg-violet-600 text-sm font-medium text-white transition hover:bg-violet-500 disabled:opacity-60"
              >
                {busy ? 'Memproses...' : mode === 'login' ? 'Log Masuk' : 'Cipta Akaun'}
              </button>
              <p className="pt-1 text-center text-[11px] text-zinc-500">
                Dengan meneruskan, anda bersetuju dengan{' '}
                <a
                  href="https://www.termsfeed.com/live/e96b3bbe-5d87-4ccd-a015-6434a90b1b4d"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-violet-300 underline underline-offset-2 hover:text-violet-200"
                >
                  Privacy Policy
                </a>{' '}
                IMRAN AI.
              </p>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
