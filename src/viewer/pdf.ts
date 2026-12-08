import { PDFDocument } from 'pdf-lib';
import type { Settings } from '../shared/settings';
import type { PartInput } from './export';
import { encode } from './export';

const A4_W = 595.28;
const A4_H = 841.89;
const MAX_PT = 14400; // предел страницы PDF — 200 дюймов

/** Собирает PDF: каждая часть режется на страницы A4 или на длинные страницы. Изображения кодируются в JPEG. */
export async function buildPdf(parts: PartInput[], s: Settings, dpr: number): Promise<Blob> {
  const pdf = await PDFDocument.create();
  for (const p of parts) {
    const bmp = await createImageBitmap(p.blob);
    const full = p.crop ?? { x: 0, y: 0, w: bmp.width, h: bmp.height };
    bmp.close();

    // pt на один px изображения
    const k = s.pdfLayout === 'a4' ? A4_W / full.w : 0.75 / dpr;
    const pageW = s.pdfLayout === 'a4' ? A4_W : full.w * k;
    const maxH = s.pdfLayout === 'a4' ? A4_H : MAX_PT;
    const sliceH = Math.max(1, Math.floor(maxH / k));

    for (let y = 0; y < full.h; y += sliceH) {
      const h = Math.min(sliceH, full.h - y);
      const { blob } = await encode(p.blob, 'image/jpeg', s.jpegQuality, { x: full.x, y: full.y + y, w: full.w, h });
      const img = await pdf.embedJpg(new Uint8Array(await blob.arrayBuffer()));
      const pageH = s.pdfLayout === 'a4' ? A4_H : h * k;
      const page = pdf.addPage([pageW, pageH]);
      page.drawImage(img, { x: 0, y: pageH - h * k, width: full.w * k, height: h * k });
    }
  }
  const bytes = await pdf.save();
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}
