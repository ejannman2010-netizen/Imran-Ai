import React, { useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import { Archive, Download, FileText, FolderOpen, Search, Upload, X } from 'lucide-react';
import { formatBytes } from '../lib/uiParser';

interface ZipEntryItem {
  path: string;
  size: number;
  isDir: boolean;
}

export const ZipExtractorCard: React.FC = () => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [archiveName, setArchiveName] = useState<string | null>(null);
  const [zipObj, setZipObj] = useState<JSZip | null>(null);
  const [entries, setEntries] = useState<ZipEntryItem[]>([]);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    setEntries([]);
    setZipObj(null);

    try {
      if (file.size > 60 * 1024 * 1024) {
        throw new Error('Saiz fail melebihi had 60 MB untuk ekstrak terus di pelayar.');
      }
      const buf = await file.arrayBuffer();
      const loaded = await JSZip.loadAsync(buf);
      const list: ZipEntryItem[] = [];
      let count = 0;

      loaded.forEach((relativePath, entry) => {
        if (count >= 300) return;
        count += 1;
        const safePath = relativePath.replace(/\.\./g, '').replace(/^\/+/, '');
        if (!safePath) return;
        const approxSize = (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize || 0;
        list.push({
          path: safePath,
          size: approxSize,
          isDir: entry.dir,
        });
      });

      list.sort((a, b) => Number(a.isDir) - Number(b.isDir) || a.path.localeCompare(b.path));
      setArchiveName(file.name);
      setZipObj(loaded);
      setEntries(list.filter((item) => !item.isDir));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Fail tidak dapat dibuka. Pastikan ia adalah fail .zip atau .apk yang sah.'
      );
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const downloadSingleEntry = async (entryPath: string) => {
    if (!zipObj) return;
    const entry = zipObj.file(entryPath);
    if (!entry) return;
    try {
      const blob = await entry.async('blob');
      const basename = entryPath.split('/').pop() || 'fail';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = basename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(url);
      }, 400);
    } catch {
      setError(`Gagal mengekstrak ${entryPath}.`);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) => e.path.toLowerCase().includes(q));
  }, [entries, search]);

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#13111c] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-semibold text-white">
            <Archive className="h-4 w-4 text-violet-400" />
            Ekstrak & Muat Turun Fail ZIP / APK
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            Buka mana-mana fail <span className="font-mono text-zinc-300">.zip</span> atau{' '}
            <span className="font-mono text-zinc-300">.apk</span> terus di pelayar anda untuk melihat isi dan memuat turun fail satu per satu dengan selamat.
          </p>
        </div>

        <div>
          <input
            ref={fileRef}
            type="file"
            accept=".zip,.apk,application/zip,application/vnd.android.package-archive"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-violet-600 px-4 text-xs font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            {busy ? 'Membaca...' : 'Pilih Fail ZIP / APK'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {archiveName && zipObj && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#09090b] px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs text-zinc-200">
              <FolderOpen className="h-4 w-4 text-violet-300" />
              <span className="font-medium">{archiveName}</span>
              <span className="text-zinc-500">({entries.length} fail)</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setArchiveName(null);
                setZipObj(null);
                setEntries([]);
                setSearch('');
              }}
              className="text-zinc-500 hover:text-zinc-200"
              title="Tutup arkib"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama fail dalam arkib..."
              className="min-h-[38px] w-full rounded-xl border border-white/[0.08] bg-[#09090b] pl-9 pr-3 text-xs text-white placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
            />
          </div>

          <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {filtered.length === 0 ? (
              <p className="py-4 text-center text-xs text-zinc-500">Tiada fail sepadan ditemui.</p>
            ) : (
              filtered.map((item) => (
                <div
                  key={item.path}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#09090b] px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-violet-300" />
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs text-zinc-200">{item.path}</p>
                      {item.size > 0 && (
                        <p className="text-[10px] text-zinc-500">{formatBytes(item.size)}</p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadSingleEntry(item.path)}
                    className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-lg bg-white/[0.08] px-3 text-[11px] font-medium text-white transition hover:bg-violet-600"
                  >
                    <Download className="h-3 w-3" />
                    Ekstrak
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
