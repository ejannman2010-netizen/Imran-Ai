import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import { Document, Packer, Paragraph, HeadingLevel, TextRun } from 'docx';
import * as XLSX from 'xlsx';
import PptxGenJS from 'pptxgenjs';

export type ExportFormat = 'txt' | 'pdf' | 'docx' | 'xlsx' | 'csv' | 'pptx' | 'md' | 'code' | 'zip';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 500);
}

function ensureExt(filename: string, ext: string): string {
  const clean = filename.trim().replace(/[<>:"/\\|?*]/g, '_') || `imran_ai_hasil.${ext}`;
  return clean.includes('.') ? clean : `${clean}.${ext}`;
}

function parseTableRows(content: string): string[][] {
  const lines = content.split('\n').map((l) => l.trim()).filter(Boolean);
  const csvRows: string[][] = [];
  for (const line of lines) {
    if (line.includes('|')) {
      const cells = line
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim());
      if (cells.every((c) => /^[-:]+$/.test(c))) continue;
      csvRows.push(cells);
    } else if (line.includes(',')) {
      csvRows.push(line.split(',').map((c) => c.trim()));
    } else if (line.includes('\t')) {
      csvRows.push(line.split('\t').map((c) => c.trim()));
    } else {
      csvRows.push([line]);
    }
  }
  return csvRows.length > 0 ? csvRows : [['Tajuk', 'Kandungan'], ['IMRAN AI', content]];
}

export async function generateAndDownloadFile(opts: {
  filename: string;
  format: ExportFormat;
  title?: string;
  content: string;
  files?: Array<{ path: string; content: string }>;
}): Promise<{ filename: string; mimeType: string; size: number }> {
  const title = opts.title || 'Dokumen IMRAN AI';
  const text = opts.content || '';

  switch (opts.format) {
    case 'txt': {
      const name = ensureExt(opts.filename, 'txt');
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      triggerDownload(blob, name);
      return { filename: name, mimeType: blob.type, size: blob.size };
    }

    case 'md': {
      const name = ensureExt(opts.filename, 'md');
      const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
      triggerDownload(blob, name);
      return { filename: name, mimeType: blob.type, size: blob.size };
    }

    case 'code': {
      const name = ensureExt(opts.filename, 'ts');
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      triggerDownload(blob, name);
      return { filename: name, mimeType: blob.type, size: blob.size };
    }

    case 'csv': {
      const name = ensureExt(opts.filename, 'csv');
      const rows = parseTableRows(text);
      const ws = XLSX.utils.aoa_to_sheet(rows);
      const csv = XLSX.utils.sheet_to_csv(ws);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      triggerDownload(blob, name);
      return { filename: name, mimeType: blob.type, size: blob.size };
    }

    case 'xlsx': {
      const name = ensureExt(opts.filename, 'xlsx');
      const rows = parseTableRows(text);
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, 'IMRAN AI');
      const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([out], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      triggerDownload(blob, name);
      return { filename: name, mimeType: blob.type, size: blob.size };
    }

    case 'pdf': {
      const name = ensureExt(opts.filename, 'pdf');
      const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
      pdf.setFillColor(12, 10, 18);
      pdf.rect(0, 0, pdf.internal.pageSize.getWidth(), 72, 'F');
      pdf.setTextColor(196, 181, 253);
      pdf.setFontSize(10);
      pdf.text('IMRAN AI  ·  IMRAN AI TECHNOLOGIES', 40, 28);
      pdf.setTextColor(255, 255, 255);
      pdf.setFontSize(18);
      pdf.text(title.slice(0, 64), 40, 54);

      pdf.setTextColor(30, 30, 35);
      pdf.setFontSize(11);
      const lines = pdf.splitTextToSize(text.replace(/[#*`]/g, ''), 515);
      let y = 104;
      for (const line of lines) {
        if (y > 780) {
          pdf.addPage();
          y = 56;
        }
        pdf.text(String(line), 40, y);
        y += 16;
      }
      const blob = pdf.output('blob');
      triggerDownload(blob, name);
      return { filename: name, mimeType: 'application/pdf', size: blob.size };
    }

    case 'docx': {
      const name = ensureExt(opts.filename, 'docx');
      const paragraphs = [
        new Paragraph({
          text: title,
          heading: HeadingLevel.HEADING_1,
        }),
        new Paragraph({
          children: [new TextRun({ text: 'Dijana oleh IMRAN AI Technologies', italics: true, color: '6D28D9' })],
        }),
        new Paragraph({ text: '' }),
        ...text.split('\n').map((line) => {
          if (line.startsWith('## ')) {
            return new Paragraph({ text: line.slice(3), heading: HeadingLevel.HEADING_2 });
          }
          if (line.startsWith('# ')) {
            return new Paragraph({ text: line.slice(2), heading: HeadingLevel.HEADING_1 });
          }
          return new Paragraph({ text: line });
        }),
      ];
      const doc = new Document({ sections: [{ properties: {}, children: paragraphs }] });
      const blob = await Packer.toBlob(doc);
      triggerDownload(blob, name);
      return {
        filename: name,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        size: blob.size,
      };
    }

    case 'pptx': {
      const name = ensureExt(opts.filename, 'pptx');
      const pptx = new PptxGenJS();
      pptx.author = 'IMRAN AI Technologies';
      pptx.title = title;

      // Title Slide
      const s1 = pptx.addSlide();
      s1.background = { color: '09090B' };
      s1.addText('IMRAN AI TECHNOLOGIES', { x: 0.7, y: 1.5, w: 8.6, fontSize: 12, color: 'A78BFA', bold: true });
      s1.addText(title, { x: 0.7, y: 2.1, w: 8.6, fontSize: 34, color: 'FFFFFF', bold: true });
      s1.addText('Pembentangan dijana secara automatik oleh IMRAN AI', { x: 0.7, y: 3.4, w: 8.6, fontSize: 14, color: 'A1A1AA' });

      // Content slides split by --- or headings
      const chunks = text
        .split(/\n---+\n|\n(?=# )/g)
        .map((c) => c.trim())
        .filter(Boolean);

      const slidesData = chunks.length > 0 ? chunks : [text];
      slidesData.slice(0, 12).forEach((chunk, idx) => {
        const lines = chunk.split('\n').filter((l) => l.trim());
        const slideTitle = (lines[0] || `Slaid ${idx + 1}`).replace(/^#+\s*/, '').slice(0, 80);
        const body = lines.slice(1).join('\n').slice(0, 900) || lines[0] || '';
        const slide = pptx.addSlide();
        slide.background = { color: '110E1A' };
        slide.addText(slideTitle, { x: 0.7, y: 0.6, w: 8.6, fontSize: 24, color: 'DDD6FE', bold: true });
        slide.addText(body, { x: 0.7, y: 1.4, w: 8.6, h: 3.8, fontSize: 14, color: 'E4E4E7', valign: 'top' });
      });

      const blob = (await pptx.write({ outputType: 'blob' })) as Blob;
      triggerDownload(blob, name);
      return {
        filename: name,
        mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        size: blob.size,
      };
    }

    case 'zip': {
      const name = ensureExt(opts.filename, 'zip');
      const zip = new JSZip();
      if (opts.files && opts.files.length > 0) {
        for (const f of opts.files) {
          const safePath = f.path.replace(/\.\./g, '').replace(/^\/+/, '');
          if (safePath) zip.file(safePath, f.content);
        }
      } else {
        zip.file('README.md', `# ${title}\n\nDijana oleh IMRAN AI Technologies.\n\n${text}`);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      triggerDownload(blob, name);
      return { filename: name, mimeType: 'application/zip', size: blob.size };
    }
  }
}
