import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, Download } from 'lucide-react';
import { generateAndDownloadFile } from '../lib/fileGenerator';

function CodeBlock({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const code = String(children ?? '').replace(/\n$/, '');
  const langMatch = /language-(\w+)/.exec(className || '');
  const lang = langMatch?.[1] || 'kod';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownload = async () => {
    const extMap: Record<string, string> = {
      typescript: 'ts',
      ts: 'ts',
      tsx: 'tsx',
      javascript: 'js',
      js: 'js',
      jsx: 'jsx',
      python: 'py',
      py: 'py',
      html: 'html',
      css: 'css',
      json: 'json',
      sql: 'sql',
      bash: 'sh',
      md: 'md',
    };
    const ext = extMap[lang.toLowerCase()] || 'txt';
    await generateAndDownloadFile({
      filename: `imran_ai_kod.${ext}`,
      format: 'code',
      content: code,
    });
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-violet-500/15 bg-[#0c0a12]">
      <div className="flex items-center justify-between border-b border-white/[0.06] bg-white/[0.02] px-3.5 py-2 text-xs text-zinc-400">
        <span className="font-mono">{lang}</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-100"
            title="Muat turun fail kod"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Simpan</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-100"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Disalin' : 'Salin'}</span>
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-4 text-[13px] leading-relaxed text-zinc-200">
        <code className="font-mono">{code}</code>
      </pre>
    </div>
  );
}

export const MarkdownRenderer: React.FC<{ content: string }> = ({ content }) => {
  return (
    <div className="space-y-2.5 text-[15px] leading-[1.68] text-zinc-200">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <p className="leading-[1.68]">{children}</p>,
          h1: ({ children }) => (
            <h1 className="mt-4 text-xl font-semibold text-white">{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-3 text-lg font-semibold text-white">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-2.5 text-base font-semibold text-violet-200">{children}</h3>
          ),
          ul: ({ children }) => <ul className="ml-5 list-disc space-y-1 text-zinc-200">{children}</ul>,
          ol: ({ children }) => <ol className="ml-5 list-decimal space-y-1 text-zinc-200">{children}</ol>,
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          a: ({ href, children }) => {
            const safe = href && /^https?:\/\//i.test(href) ? href : undefined;
            return safe ? (
              <a
                href={safe}
                target="_blank"
                rel="noopener noreferrer"
                className="text-violet-300 underline decoration-violet-400/40 underline-offset-2 transition hover:text-violet-200"
              >
                {children}
              </a>
            ) : (
              <span>{children}</span>
            );
          },
          blockquote: ({ children }) => (
            <blockquote className="rounded-lg border border-violet-500/20 bg-violet-500/[0.06] px-4 py-2.5 text-zinc-300">
              {children}
            </blockquote>
          ),
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-xl border border-white/[0.08]">
              <table className="w-full border-collapse text-left text-sm tabular-nums">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="border-b border-white/[0.08] bg-white/[0.03] text-xs font-medium text-zinc-300">
              {children}
            </thead>
          ),
          th: ({ children }) => <th className="px-3.5 py-2.5">{children}</th>,
          td: ({ children }) => (
            <td className="border-t border-white/[0.05] px-3.5 py-2 text-zinc-300">{children}</td>
          ),
          code: ({ className, children, ...props }) => {
            const isBlock = Boolean(className) || String(children ?? '').includes('\n');
            if (isBlock) {
              return <CodeBlock className={className}>{children}</CodeBlock>;
            }
            return (
              <code
                className="rounded-md bg-violet-500/15 px-1.5 py-0.5 font-mono text-[13px] text-violet-200"
                {...props}
              >
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
