import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Volume2 } from 'lucide-react';
import { VOICE_PERSONAS } from '../shared/types';
import { BrandMark } from './BrandMark';

interface Props {
  open: boolean;
  selectedVoice: string;
  onVoiceChange: (voiceId: string) => void;
  onClose: () => void;
}

function pcmFloat32ToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(new ArrayBuffer(int16.length * 4));
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

export const LiveVoiceModal: React.FC<Props> = ({
  open,
  selectedVoice,
  onVoiceChange,
  onClose,
}) => {
  const [status, setStatus] = useState<'connecting' | 'listening' | 'speaking' | 'error'>('connecting');
  const [muted, setMuted] = useState(false);
  const [userTranscript, setUserTranscript] = useState('');
  const [aiTranscript, setAiTranscript] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mutedRef = useRef(false);
  mutedRef.current = muted;

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);

  const cleanup = () => {
    try {
      activeSourcesRef.current.forEach((s) => {
        try {
          s.stop();
        } catch {
          // ignore
        }
      });
      activeSourcesRef.current = [];
      wsRef.current?.close();
      wsRef.current = null;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      inputCtxRef.current?.close().catch(() => undefined);
      outputCtxRef.current?.close().catch(() => undefined);
      inputCtxRef.current = null;
      outputCtxRef.current = null;
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!open) {
      cleanup();
      return;
    }

    let cancelled = false;
    setStatus('connecting');
    setErrorMsg(null);
    setUserTranscript('');
    setAiTranscript('');

    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
        const ws = new WebSocket(`${protocol}://${window.location.host}/live?voice=${encodeURIComponent(selectedVoice)}`);
        wsRef.current = ws;

        const inputCtx = new AudioContext({ sampleRate: 16000 });
        const outputCtx = new AudioContext({ sampleRate: 24000 });
        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;
        nextStartTimeRef.current = outputCtx.currentTime;

        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        source.connect(processor);
        processor.connect(inputCtx.destination);

        processor.onaudioprocess = (e) => {
          if (mutedRef.current || ws.readyState !== WebSocket.OPEN) return;
          const b64 = pcmFloat32ToBase64(e.inputBuffer.getChannelData(0));
          ws.send(JSON.stringify({ audio: b64 }));
        };

        ws.onmessage = (evt) => {
          const msg = JSON.parse(evt.data) as {
            ready?: boolean;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interrupted?: boolean;
            turnComplete?: boolean;
            error?: string;
          };

          if (msg.error) {
            setErrorMsg(msg.error);
            setStatus('error');
            return;
          }
          if (msg.ready) {
            setStatus('listening');
          }
          if (msg.inputTranscript) {
            setUserTranscript((prev) => (prev + ' ' + msg.inputTranscript).trim().slice(-400));
          }
          if (msg.outputTranscript) {
            setAiTranscript((prev) => (prev + msg.outputTranscript).slice(-600));
          }
          if (msg.interrupted) {
            activeSourcesRef.current.forEach((s) => {
              try {
                s.stop();
              } catch {
                // ignore
              }
            });
            activeSourcesRef.current = [];
            nextStartTimeRef.current = outputCtx.currentTime;
            setStatus('listening');
          }
          if (msg.audio) {
            setStatus('speaking');
            const floats = base64ToFloat32(msg.audio);
            const buffer = outputCtx.createBuffer(1, floats.length, 24000);
            buffer.copyToChannel(floats, 0);
            const node = outputCtx.createBufferSource();
            node.buffer = buffer;
            node.connect(outputCtx.destination);
            const startAt = Math.max(outputCtx.currentTime, nextStartTimeRef.current);
            node.start(startAt);
            nextStartTimeRef.current = startAt + buffer.duration;
            activeSourcesRef.current.push(node);
            node.onended = () => {
              activeSourcesRef.current = activeSourcesRef.current.filter((n) => n !== node);
              if (activeSourcesRef.current.length === 0) setStatus('listening');
            };
          }
          if (msg.turnComplete && activeSourcesRef.current.length === 0) {
            setStatus('listening');
          }
        };

        ws.onerror = () => {
          setErrorMsg('Sambungan Live Voice terputus. Sila cuba sebentar lagi.');
          setStatus('error');
        };

        ws.onclose = () => {
          if (!cancelled && status !== 'error') {
            setStatus('listening');
          }
        };
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? `Akses mikrofon diperlukan: ${err.message}`
            : 'Tidak dapat mengakses mikrofon peranti anda.'
        );
        setStatus('error');
      }
    };

    start();
    return () => {
      cancelled = true;
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, selectedVoice]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
      <div className="imran-fade-up w-full max-w-md rounded-3xl border border-violet-500/25 bg-[#0f0c18] p-6 text-center shadow-2xl">
        <div className="flex items-center justify-between text-xs text-zinc-400">
          <span>Live Voice · IMRAN AI</span>
          <select
            value={selectedVoice}
            onChange={(e) => onVoiceChange(e.target.value)}
            className="rounded-lg border border-white/[0.1] bg-[#171324] px-2.5 py-1 text-xs text-zinc-200 focus:border-violet-400 focus:outline-none"
          >
            {VOICE_PERSONAS.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </div>

        <div className="relative mx-auto my-8 flex h-32 w-32 items-center justify-center">
          <div
            className={`absolute inset-0 rounded-full p-[3px] ${
              status === 'speaking' || status === 'listening' ? 'imran-rgb-ring' : 'bg-violet-500/30'
            }`}
          >
            <div className="h-full w-full rounded-full bg-[#0f0c18]" />
          </div>
          <div className="relative z-10 flex flex-col items-center gap-2">
            <BrandMark size={46} />
            <div className="flex h-4 items-center gap-1">
              {[0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  className={`h-full w-1 rounded-full bg-violet-400 ${
                    status === 'speaking' || (status === 'listening' && !muted)
                      ? 'imran-voice-bar'
                      : 'opacity-25'
                  }`}
                  style={{ animationDelay: `${i * 120}ms` }}
                />
              ))}
            </div>
          </div>
        </div>

        <p className="text-sm font-medium text-white">
          {status === 'connecting' && 'Menyambung suara langsung...'}
          {status === 'listening' && (muted ? 'Mikrofon disenyapkan' : 'Mendengar secara berterusan...')}
          {status === 'speaking' && 'IMRAN AI sedang bercakap — anda boleh mencelah bila-bila masa'}
          {status === 'error' && 'Sambungan terganggu'}
        </p>

        {errorMsg ? (
          <p className="mt-3 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </p>
        ) : (
          <div className="mt-4 space-y-2 text-left">
            {userTranscript && (
              <div className="rounded-xl bg-white/[0.04] px-3 py-2 text-xs text-zinc-300">
                <span className="text-zinc-500">Anda: </span>
                {userTranscript}
              </div>
            )}
            {aiTranscript && (
              <div className="rounded-xl border border-violet-500/15 bg-violet-500/[0.08] px-3 py-2 text-xs text-violet-100">
                <span className="text-violet-300">IMRAN AI: </span>
                {aiTranscript}
              </div>
            )}
          </div>
        )}

        <div className="mt-6 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className={`flex h-12 w-12 items-center justify-center rounded-full border transition ${
              muted
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                : 'border-white/[0.12] bg-white/[0.05] text-zinc-100 hover:bg-white/[0.1]'
            }`}
            title={muted ? 'Nyahsenyap mikrofon' : 'Senyapkan mikrofon'}
          >
            {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={() => {
              cleanup();
              onClose();
            }}
            className="flex h-12 items-center gap-2 rounded-full bg-rose-600 px-6 text-sm font-medium text-white transition hover:bg-rose-500"
          >
            <PhoneOff className="h-4 w-4" />
            Tamat Sesi
          </button>
          <div
            className="flex h-12 w-12 items-center justify-center rounded-full border border-white/[0.08] text-zinc-400"
            title="Audio 24kHz aktif"
          >
            <Volume2 className="h-5 w-5" />
          </div>
        </div>
      </div>
    </div>
  );
};
