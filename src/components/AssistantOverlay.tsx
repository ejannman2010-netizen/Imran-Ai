import React, { useRef, useState } from 'react';
import { Maximize2, Mic, Send, X } from 'lucide-react';
import { BrandMark } from './BrandMark';

interface MiniMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface Props {
  enabled: boolean;
  onSendMessage: (text: string) => Promise<string>;
  onOpenLiveVoice: () => void;
  onExpandFull: () => void;
}

export const AssistantOverlay: React.FC<Props> = ({
  enabled,
  onSendMessage,
  onOpenLiveVoice,
  onExpandFull,
}) => {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ x: 24, y: 88 });
  const [messages, setMessages] = useState<MiniMessage[]>([
    {
      role: 'assistant',
      content: 'Hai! Saya lingkaran pantas IMRAN AI. Tanya apa saja bila-bila masa ya!',
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  const draggingRef = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean } | null>(null);

  if (!enabled) return null;

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    draggingRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = draggingRef.current;
    if (!drag) return;
    const dx = drag.startX - e.clientX;
    const dy = drag.startY - e.clientY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) drag.moved = true;
    const nextX = Math.max(12, Math.min(window.innerWidth - 72, drag.origX + dx));
    const nextY = Math.max(12, Math.min(window.innerHeight - 72, drag.origY + dy));
    setPos({ x: nextX, y: nextY });
  };

  const onPointerUp = () => {
    const drag = draggingRef.current;
    draggingRef.current = null;
    if (drag && !drag.moved) {
      setOpen((prev) => !prev);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: text }]);
    setBusy(true);
    try {
      const reply = await onSendMessage(text);
      setMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'Maaf, sambungan terganggu buat sementara. Cuba sekali lagi ya.' },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {/* Floating Draggable RGB Orb */}
      <button
        type="button"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        style={{ right: `${pos.x}px`, bottom: `${pos.y}px` }}
        aria-label="Buka panel terapung IMRAN AI"
        title="IMRAN AI Assistant Overlay (Seret untuk alih)"
        className="fixed z-40 flex h-14 w-14 touch-none items-center justify-center rounded-full shadow-2xl shadow-violet-950/70 transition-transform active:scale-95"
      >
        <span className="imran-rgb-ring absolute inset-0 rounded-full p-[3px]">
          <span className="block h-full w-full rounded-full bg-[#09090b]" />
        </span>
        <span className="relative z-10 flex h-12 w-12 items-center justify-center rounded-full bg-[#0f0c18]">
          <BrandMark size={28} />
        </span>
      </button>

      {/* Compact Floating Assistant Panel */}
      {open && (
        <div
          style={{
            right: `${Math.min(pos.x, Math.max(12, window.innerWidth - 360))}px`,
            bottom: `${Math.min(pos.y + 68, Math.max(16, window.innerHeight - 440))}px`,
          }}
          className="imran-fade-up fixed z-40 flex h-[400px] w-[min(340px,calc(100vw-24px))] flex-col overflow-hidden rounded-3xl border border-violet-500/25 bg-[#0f0c18]/95 shadow-2xl backdrop-blur-xl"
        >
          <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
            <div className="flex items-center gap-2">
              <BrandMark size={22} />
              <span className="text-sm font-semibold text-white">IMRAN AI Pantas</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onExpandFull();
                }}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
                title="Buka skrin penuh"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
                title="Tutup panel"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  m.role === 'user'
                    ? 'ml-8 bg-violet-600/90 text-white'
                    : 'mr-6 border border-white/[0.06] bg-white/[0.03] text-zinc-200'
                }`}
              >
                {m.content}
              </div>
            ))}
            {busy && (
              <div className="mr-6 rounded-2xl border border-white/[0.06] bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-400">
                Sedang berfikir...
              </div>
            )}
          </div>

          <form onSubmit={submit} className="flex items-center gap-1.5 border-t border-white/[0.07] p-2.5">
            <button
              type="button"
              onClick={onOpenLiveVoice}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.05] text-zinc-300 transition hover:bg-violet-500/20 hover:text-violet-200"
              title="Live Voice"
            >
              <Mic className="h-4 w-4" />
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Tanya pantas..."
              className="h-9 flex-1 rounded-full border border-white/[0.08] bg-[#09090b] px-3.5 text-xs text-white placeholder-zinc-500 focus:border-violet-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || busy}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white transition hover:bg-violet-500 disabled:opacity-40"
              title="Hantar"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
