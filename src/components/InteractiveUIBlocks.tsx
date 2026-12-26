import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  CheckCircle2,
  XCircle,
  Download,
  Image as ImageIcon,
  RotateCcw,
  Send,
  FileCode2,
  FileText,
  Gamepad2,
} from 'lucide-react';
import type { UIBlock } from '../shared/types';
import { generateAndDownloadFile } from '../lib/fileGenerator';

const CHART_COLORS = ['#8b5cf6', '#a78bfa', '#6366f1', '#ec4899', '#38bdf8', '#10b981'];

interface Props {
  blocks: UIBlock[];
  onQuickReply: (text: string) => void;
  onImageGenerated?: (prompt: string, imageUrl: string, aspectRatio: string) => void;
  onFileSaved?: (filename: string, mimeType: string, size: number, preview: string) => void;
}

export const InteractiveUIBlocks: React.FC<Props> = ({
  blocks,
  onQuickReply,
  onImageGenerated,
  onFileSaved,
}) => {
  return (
    <div className="mt-3 space-y-3">
      {blocks.map((block, index) => {
        switch (block.type) {
          case 'quiz':
          case 'mcq':
            return <QuizCard key={index} block={block} />;
          case 'true_false':
            return <TrueFalseCard key={index} block={block} />;
          case 'open_question':
            return <OpenQuestionCard key={index} block={block} onSubmit={onQuickReply} />;
          case 'form':
            return <DynamicFormCard key={index} block={block} onSubmit={onQuickReply} />;
          case 'game':
            return <MiniGameCard key={index} block={block} />;
          case 'chart':
            return <ChartCard key={index} block={block} />;
          case 'table':
            return <TableCard key={index} block={block} />;
          case 'file_artifact':
            return <FileArtifactCard key={index} block={block} onSaved={onFileSaved} />;
          case 'image_prompt':
            return (
              <InlineImageGenCard
                key={index}
                prompt={block.prompt}
                caption={block.caption}
                onImageGenerated={onImageGenerated}
              />
            );
          default:
            return null;
        }
      })}
    </div>
  );
};

const QuizCard: React.FC<{ block: Extract<UIBlock, { type: 'quiz' | 'mcq' }> }> = ({ block }) => {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const score = block.questions.reduce(
    (acc, q, idx) => (answers[idx] === q.correctIndex ? acc + 1 : acc),
    0
  );
  const answeredAll = Object.keys(answers).length === block.questions.length;

  return (
    <div className="rounded-2xl border border-violet-500/20 bg-[#13111c] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h4 className="font-semibold text-white">{block.title}</h4>
        <span className="text-xs text-violet-300 tabular-nums">
          {Object.keys(answers).length}/{block.questions.length} dijawab
          {answeredAll ? ` · Skor ${score}/${block.questions.length}` : ''}
        </span>
      </div>
      <div className="mt-4 space-y-5">
        {block.questions.map((q, qIdx) => {
          const picked = answers[qIdx];
          return (
            <div key={qIdx} className="space-y-2">
              <p className="text-sm font-medium text-zinc-100">
                {qIdx + 1}. {q.question}
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {q.options.map((opt, optIdx) => {
                  const isSelected = picked === optIdx;
                  const isCorrect = optIdx === q.correctIndex;
                  let style = 'border-white/[0.08] bg-white/[0.02] text-zinc-300 hover:border-violet-400/40 hover:bg-violet-500/[0.08]';
                  if (picked !== undefined) {
                    if (isCorrect) style = 'border-emerald-500/50 bg-emerald-500/15 text-emerald-100';
                    else if (isSelected) style = 'border-rose-500/50 bg-rose-500/15 text-rose-100';
                    else style = 'border-white/[0.05] bg-white/[0.01] text-zinc-500';
                  }
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      disabled={picked !== undefined}
                      onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                      className={`min-h-[42px] rounded-xl border px-3.5 py-2 text-left text-sm transition ${style}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {picked !== undefined && q.explanation && (
                <p className="text-xs text-zinc-400">
                  {picked === q.correctIndex ? 'Betul! ' : 'Kurang tepat. '}
                  {q.explanation}
                </p>
              )}
            </div>
          );
        })}
      </div>
      {answeredAll && (
        <button
          type="button"
          onClick={() => setAnswers({})}
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.06]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Cuba Semula
        </button>
      )}
    </div>
  );
};

const TrueFalseCard: React.FC<{ block: Extract<UIBlock, { type: 'true_false' }> }> = ({ block }) => {
  const [answers, setAnswers] = useState<Record<number, boolean>>({});
  return (
    <div className="rounded-2xl border border-violet-500/20 bg-[#13111c] p-4 sm:p-5">
      <h4 className="font-semibold text-white">{block.title}</h4>
      <div className="mt-3 divide-y divide-white/[0.06]">
        {block.items.map((item, idx) => {
          const picked = answers[idx];
          const isCorrect = picked === item.answer;
          return (
            <div key={idx} className="py-3 first:pt-1 last:pb-1">
              <p className="text-sm text-zinc-200">{item.statement}</p>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  disabled={picked !== undefined}
                  onClick={() => setAnswers((p) => ({ ...p, [idx]: true }))}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3.5 text-xs font-medium transition ${
                    picked === true
                      ? item.answer
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                        : 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                      : 'border-white/[0.08] bg-white/[0.02] text-zinc-300 hover:bg-white/[0.06]'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Betul
                </button>
                <button
                  type="button"
                  disabled={picked !== undefined}
                  onClick={() => setAnswers((p) => ({ ...p, [idx]: false }))}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3.5 text-xs font-medium transition ${
                    picked === false
                      ? !item.answer
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                        : 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                      : 'border-white/[0.08] bg-white/[0.02] text-zinc-300 hover:bg-white/[0.06]'
                  }`}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Salah
                </button>
              </div>
              {picked !== undefined && (
                <p className={`mt-2 text-xs ${isCorrect ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {isCorrect ? 'Tepat sekali! ' : `Jawapan sebenar: ${item.answer ? 'Betul' : 'Salah'}. `}
                  {item.explanation || ''}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const OpenQuestionCard: React.FC<{
  block: Extract<UIBlock, { type: 'open_question' }>;
  onSubmit: (text: string) => void;
}> = ({ block, onSubmit }) => {
  const [value, setValue] = useState('');
  const [sent, setSent] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    onSubmit(`Jawapan saya untuk "${block.title}":\n${value.trim()}`);
    setSent(true);
  };

  return (
    <form onSubmit={submit} className="rounded-2xl border border-violet-500/20 bg-[#13111c] p-4 sm:p-5">
      <h4 className="font-semibold text-white">{block.title}</h4>
      <p className="mt-1 text-sm text-zinc-300">{block.prompt}</p>
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={block.placeholder || 'Tulis fikiran atau jawapan terbuka anda di sini...'}
        rows={3}
        disabled={sent}
        className="mt-3 w-full rounded-xl border border-white/[0.1] bg-[#0c0a12] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-violet-400 focus:outline-none disabled:opacity-60"
      />
      <div className="mt-3 flex items-center justify-between">
        <span className="text-xs text-zinc-500">Soalan terbuka — tiada jawapan betul atau salah</span>
        <button
          type="submit"
          disabled={sent || !value.trim()}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-violet-600 px-4 text-xs font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          {sent ? 'Dihantar' : 'Hantar'}
        </button>
      </div>
    </form>
  );
};

const DynamicFormCard: React.FC<{
  block: Extract<UIBlock, { type: 'form' }>;
  onSubmit: (text: string) => void;
}> = ({ block, onSubmit }) => {
  const [values, setValues] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const summary = block.fields
      .map((f) => `- ${f.label}: ${values[f.name] || '(kosong)'}`)
      .join('\n');
    onSubmit(`Maklumat borang "${block.title}":\n${summary}`);
    setSent(true);
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-violet-500/20 bg-[#13111c] p-4 sm:p-5">
      <h4 className="font-semibold text-white">{block.title}</h4>
      {block.description && <p className="mt-1 text-xs text-zinc-400">{block.description}</p>}
      <div className="mt-4 space-y-3">
        {block.fields.map((f) => (
          <div key={f.name}>
            <label className="mb-1 block text-xs font-medium text-zinc-300">{f.label}</label>
            {f.inputType === 'textarea' ? (
              <textarea
                required={f.required}
                disabled={sent}
                placeholder={f.placeholder}
                rows={2}
                value={values[f.name] || ''}
                onChange={(e) => setValues((p) => ({ ...p, [f.name]: e.target.value }))}
                className="w-full rounded-xl border border-white/[0.1] bg-[#0c0a12] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-violet-400 focus:outline-none"
              />
            ) : f.inputType === 'select' ? (
              <select
                required={f.required}
                disabled={sent}
                value={values[f.name] || ''}
                onChange={(e) => setValues((p) => ({ ...p, [f.name]: e.target.value }))}
                className="w-full rounded-xl border border-white/[0.1] bg-[#0c0a12] px-3 py-2 text-sm text-zinc-100 focus:border-violet-400 focus:outline-none"
              >
                <option value="">Pilih...</option>
                {(f.options || []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={f.inputType}
                required={f.required}
                disabled={sent}
                placeholder={f.placeholder}
                value={values[f.name] || ''}
                onChange={(e) => setValues((p) => ({ ...p, [f.name]: e.target.value }))}
                className="w-full rounded-xl border border-white/[0.1] bg-[#0c0a12] px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-violet-400 focus:outline-none"
              />
            )}
          </div>
        ))}
      </div>
      <button
        type="submit"
        disabled={sent}
        className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-violet-600 px-5 text-sm font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
      >
        <Send className="h-3.5 w-3.5" />
        {sent ? 'Borang Dihantar' : block.submitLabel || 'Hantar'}
      </button>
    </form>
  );
};

const MiniGameCard: React.FC<{ block: Extract<UIBlock, { type: 'game' }> }> = ({ block }) => {
  const [target, setTarget] = useState(() => Math.floor(Math.random() * 100) + 1);
  const [guess, setGuess] = useState('');
  const [feedback, setFeedback] = useState('Teka nombor antara 1 hingga 100!');
  const [tries, setTries] = useState(0);

  // Tic Tac Toe state
  const [board, setBoard] = useState<(string | null)[]>(Array(9).fill(null));
  const checkWinner = (b: (string | null)[]) => {
    const lines = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8],
      [0, 3, 6], [1, 4, 7], [2, 5, 8],
      [0, 4, 8], [2, 4, 6],
    ];
    for (const [a, c, d] of lines) {
      if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
    }
    return null;
  };
  const winner = checkWinner(board);

  // Word scramble state
  const words = block.words?.length
    ? block.words
    : [
        { word: 'MALAYSIA', hint: 'Negara tercinta kita' },
        { word: 'TEKNOLOGI', hint: 'Bidang inovasi moden' },
        { word: 'KOMPUTER', hint: 'Alat pemprosesan data' },
      ];
  const [wordIdx, setWordIdx] = useState(0);
  const [wordInput, setWordInput] = useState('');
  const [wordMsg, setWordMsg] = useState('');
  const currentWord = words[wordIdx % words.length];
  const scrambled = currentWord.word
    .split('')
    .sort((a, b) => ((a.charCodeAt(0) * 7 + wordIdx) % 13) - ((b.charCodeAt(0) * 7 + wordIdx) % 13))
    .join('');

  return (
    <div className="rounded-2xl border border-violet-500/20 bg-[#13111c] p-4 sm:p-5">
      <div className="flex items-center gap-2 text-white">
        <Gamepad2 className="h-4 w-4 text-violet-400" />
        <h4 className="font-semibold">{block.title}</h4>
      </div>

      {block.gameType === 'tictactoe' ? (
        <div className="mt-4">
          <div className="grid w-48 grid-cols-3 gap-2">
            {board.map((cell, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  if (cell || winner) return;
                  const next = [...board];
                  next[idx] = 'X';
                  if (!checkWinner(next)) {
                    const empty = next.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
                    if (empty.length > 0) {
                      next[empty[Math.floor(Math.random() * empty.length)]] = 'O';
                    }
                  }
                  setBoard(next);
                }}
                className="flex h-14 w-14 items-center justify-center rounded-xl border border-white/[0.1] bg-[#0c0a12] font-mono text-lg font-semibold text-violet-200 transition hover:border-violet-400/50"
              >
                {cell}
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-3 text-xs text-zinc-400">
            <span>
              {winner
                ? winner === 'X'
                  ? 'Tahniah, anda menang!'
                  : 'IMRAN AI menang kali ini!'
                : board.every(Boolean)
                  ? 'Seri!'
                  : 'Giliran anda (X)'}
            </span>
            <button
              type="button"
              onClick={() => setBoard(Array(9).fill(null))}
              className="text-violet-300 hover:underline"
            >
              Main semula
            </button>
          </div>
        </div>
      ) : block.gameType === 'word_scramble' ? (
        <div className="mt-3 space-y-3">
          <p className="font-mono text-lg tracking-widest text-violet-200">{scrambled}</p>
          <p className="text-xs text-zinc-400">Pembayang: {currentWord.hint}</p>
          <div className="flex gap-2">
            <input
              value={wordInput}
              onChange={(e) => setWordInput(e.target.value.toUpperCase())}
              placeholder="Taip perkataan sebenar"
              className="flex-1 rounded-xl border border-white/[0.1] bg-[#0c0a12] px-3 py-2 text-sm text-white focus:border-violet-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                if (wordInput.trim() === currentWord.word.toUpperCase()) {
                  setWordMsg('Betul! Jom perkataan seterusnya.');
                  setWordIdx((p) => p + 1);
                  setWordInput('');
                } else {
                  setWordMsg('Belum tepat, cuba lagi!');
                }
              }}
              className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-500"
            >
              Semak
            </button>
          </div>
          {wordMsg && <p className="text-xs text-violet-300">{wordMsg}</p>}
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <p className="text-sm text-zinc-300">{feedback}</p>
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              max={100}
              value={guess}
              onChange={(e) => setGuess(e.target.value)}
              placeholder="1 - 100"
              className="w-32 rounded-xl border border-white/[0.1] bg-[#0c0a12] px-3 py-2 text-sm text-white tabular-nums focus:border-violet-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                const n = Number(guess);
                if (!Number.isFinite(n)) return;
                const nextTries = tries + 1;
                setTries(nextTries);
                if (n === target) setFeedback(`Syabas! Tepat (${target}) dalam ${nextTries} cubaan.`);
                else if (n < target) setFeedback(`Terlalu rendah! Cuba nombor lebih besar dari ${n}.`);
                else setFeedback(`Terlalu tinggi! Cuba nombor lebih kecil dari ${n}.`);
              }}
              className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-500"
            >
              Teka
            </button>
            <button
              type="button"
              onClick={() => {
                setTarget(Math.floor(Math.random() * 100) + 1);
                setTries(0);
                setGuess('');
                setFeedback('Permainan baharu! Teka nombor 1 hingga 100.');
              }}
              className="rounded-xl border border-white/[0.1] px-3 py-2 text-xs text-zinc-300 hover:bg-white/[0.05]"
            >
              Reset
            </button>
          </div>
          <p className="text-xs text-zinc-500 tabular-nums">Cubaan: {tries}</p>
        </div>
      )}
    </div>
  );
};

const ChartCard: React.FC<{ block: Extract<UIBlock, { type: 'chart' }> }> = ({ block }) => {
  return (
    <div className="rounded-2xl border border-violet-500/20 bg-[#13111c] p-4 sm:p-5">
      <h4 className="mb-4 font-semibold text-white">{block.title}</h4>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {block.chartType === 'line' ? (
            <LineChart data={block.data}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey={block.xKey} stroke="#a1a1aa" fontSize={12} />
              <YAxis stroke="#a1a1aa" fontSize={12} />
              <Tooltip contentStyle={{ background: '#0c0a12', border: '1px solid rgba(139,92,246,0.3)', borderRadius: 12 }} />
              <Line type="monotone" dataKey={block.yKey} stroke="#8b5cf6" strokeWidth={2.5} dot={{ fill: '#c4b5fd' }} />
            </LineChart>
          ) : block.chartType === 'area' ? (
            <AreaChart data={block.data}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey={block.xKey} stroke="#a1a1aa" fontSize={12} />
              <YAxis stroke="#a1a1aa" fontSize={12} />
              <Tooltip contentStyle={{ background: '#0c0a12', border: '1px solid rgba(139,92,246,0.3)', borderRadius: 12 }} />
              <Area type="monotone" dataKey={block.yKey} stroke="#8b5cf6" fill="rgba(139,92,246,0.22)" />
            </AreaChart>
          ) : block.chartType === 'pie' ? (
            <PieChart>
              <Pie data={block.data} dataKey={block.yKey} nameKey={block.xKey} outerRadius={86} label>
                {block.data.map((_, i) => (
                  <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ background: '#0c0a12', border: '1px solid rgba(139,92,246,0.3)', borderRadius: 12 }} />
            </PieChart>
          ) : (
            <BarChart data={block.data}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey={block.xKey} stroke="#a1a1aa" fontSize={12} />
              <YAxis stroke="#a1a1aa" fontSize={12} />
              <Tooltip contentStyle={{ background: '#0c0a12', border: '1px solid rgba(139,92,246,0.3)', borderRadius: 12 }} />
              <Bar dataKey={block.yKey} fill="#8b5cf6" radius={[6, 6, 0, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
};

const TableCard: React.FC<{ block: Extract<UIBlock, { type: 'table' }> }> = ({ block }) => (
  <div className="overflow-hidden rounded-2xl border border-violet-500/20 bg-[#13111c]">
    <div className="border-b border-white/[0.06] px-4 py-3 font-semibold text-white">{block.title}</div>
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm tabular-nums">
        <thead className="bg-white/[0.02] text-xs font-medium text-zinc-400">
          <tr>
            {block.columns.map((c, i) => (
              <th key={i} className="px-4 py-2.5">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.05] text-zinc-200">
          {block.rows.map((row, rIdx) => (
            <tr key={rIdx} className="hover:bg-white/[0.02]">
              {row.map((cell, cIdx) => (
                <td key={cIdx} className="px-4 py-2.5">{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

const FileArtifactCard: React.FC<{
  block: Extract<UIBlock, { type: 'file_artifact' }>;
  onSaved?: (filename: string, mimeType: string, size: number, preview: string) => void;
}> = ({ block, onSaved }) => {
  const [downloading, setDownloading] = useState(false);
  const [done, setDone] = useState(false);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const meta = await generateAndDownloadFile({
        filename: block.filename,
        format: block.format,
        title: block.title,
        content: block.content,
        files: block.files,
      });
      setDone(true);
      onSaved?.(meta.filename, meta.mimeType, meta.size, block.content.slice(0, 600));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-violet-500/25 bg-[#13111c] p-4">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
          {block.format === 'code' || block.format === 'zip' ? (
            <FileCode2 className="h-5 w-5" />
          ) : (
            <FileText className="h-5 w-5" />
          )}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-white">{block.filename}</p>
          <p className="text-xs text-zinc-400">
            {block.format.toUpperCase()} · {block.title || 'Hasil kerja IMRAN AI'}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={handleDownload}
        disabled={downloading}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-medium text-white transition hover:bg-violet-500 disabled:opacity-60"
      >
        <Download className="h-3.5 w-3.5" />
        {downloading ? 'Menjana...' : done ? 'Muat Turun Lagi' : 'Muat Turun'}
      </button>
    </div>
  );
};

const InlineImageGenCard: React.FC<{
  prompt: string;
  caption?: string;
  onImageGenerated?: (prompt: string, imageUrl: string, aspectRatio: string) => void;
}> = ({ prompt, caption, onImageGenerated }) => {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/image/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, aspectRatio: '4:3' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menjana gambar.');
      setImageUrl(data.imageUrl);
      onImageGenerated?.(prompt, data.imageUrl, '4:3');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjana gambar.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-violet-500/20 bg-[#13111c]">
      {imageUrl ? (
        <div>
          <img
            src={imageUrl}
            alt={caption || prompt}
            referrerPolicy="no-referrer"
            className="w-full max-h-[420px] object-cover"
          />
          <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs text-zinc-400">
            <span className="truncate">{caption || prompt}</span>
            <a
              href={imageUrl}
              download="imran_ai_imej.jpg"
              className="shrink-0 font-medium text-violet-300 hover:text-violet-200"
            >
              Simpan Imej
            </a>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
              <ImageIcon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-medium text-white">{caption || 'Gambar sedia dijana'}</p>
              <p className="mt-0.5 text-xs text-zinc-400 line-clamp-2">{prompt}</p>
              {error && <p className="mt-1.5 text-xs text-rose-400">{error}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={generate}
            disabled={loading}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-medium text-white transition hover:bg-violet-500 disabled:opacity-60"
          >
            {loading ? 'Menjana gambar...' : 'Jana Gambar'}
          </button>
        </div>
      )}
    </div>
  );
};
