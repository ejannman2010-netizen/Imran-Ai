import type { UIBlock } from '../shared/types';

export function parseAssistantUIBlocks(rawText: string): {
  cleanText: string;
  uiBlocks: UIBlock[];
} {
  const uiBlocks: UIBlock[] = [];
  const regex = /```imran-ui\s*([\s\S]*?)```/gi;
  const cleanText = rawText
    .replace(regex, (_match, jsonBody: string) => {
      try {
        const parsed = JSON.parse(jsonBody.trim()) as UIBlock;
        if (parsed && typeof parsed === 'object' && 'type' in parsed) {
          uiBlocks.push(parsed);
        }
      } catch {
        // Leave broken block omitted silently so chat stays clean
      }
      return '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleanText, uiBlocks };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRelativeTime(ms: number): string {
  const diff = Date.now() - ms;
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'Baru sebentar';
  if (min < 60) return `${min} min lepas`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} jam lepas`;
  const days = Math.floor(hr / 24);
  if (days < 7) return `${days} hari lepas`;
  return new Date(ms).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function calculateAge(birthDateStr: string): number | null {
  if (!birthDateStr) return null;
  const d = new Date(birthDateStr);
  if (Number.isNaN(d.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - d.getFullYear();
  const m = today.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--;
  return age;
}
