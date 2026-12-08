import type { Format } from '../shared/types';
import type { Settings } from '../shared/settings';
import type { Rect } from './crop';
import type { EncodeReq } from './encode.worker';
import { buildPdf } from './pdf';

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { ok: (v: { blob: Blob; w: number; h: number }) => void; fail: (e: Error) => void }>();

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./encode.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if (e.data.error) p.fail(new Error(e.data.error)); else p.ok(e.data);
    };
  }
  return worker;
}

export function encode(blob: Blob, type: EncodeReq['type'], quality?: number, crop?: Rect) {
  return new Promise<{ blob: Blob; w: number; h: number }>((ok, fail) => {
    const id = ++seq;
    pending.set(id, { ok, fail });
    getWorker().postMessage({ id, blob, type, quality, crop } satisfies EncodeReq);
  });
}

export const EXT: Record<Format, string> = { png: 'png', jpeg: 'jpg', webp: 'webp', pdf: 'pdf' };
const MIME = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' } as const;

export function qualityFor(f: Format, s: Settings): number | undefined {
  return f === 'jpeg' ? s.jpegQuality : f === 'webp' ? s.webpQuality : undefined;
}

export interface PartInput { blob: Blob; crop?: Rect | null }

/** Готовит итоговый файл для набора частей. Для картинок — ровно одна часть. */
export async function render(parts: PartInput[], format: Format, s: Settings, quality: number | undefined, dpr: number): Promise<Blob> {
  if (format === 'pdf') return buildPdf(parts, s, dpr);
  const p = parts[0];
  if (format === 'png' && !p.crop) return p.blob;
  return (await encode(p.blob, MIME[format], quality, p.crop ?? undefined)).blob;
}

/** В буфер обмена всегда уходит PNG. */
export async function copyPng(p: PartInput): Promise<void> {
  const png = p.crop ? (await encode(p.blob, 'image/png', undefined, p.crop)).blob : p.blob;
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
}

export class SaveCanceled extends Error {}

/** Резолвится только когда файл реально записан на диск; отмена в диалоге — SaveCanceled. */
export async function download(blob: Blob, filename: string, saveAs: boolean): Promise<void> {
  const url = URL.createObjectURL(blob);
  try {
    let id: number;
    try {
      id = await chrome.downloads.download({ url, filename, saveAs });
    } catch (e: any) {
      if (/cancel/i.test(String(e?.message))) throw new SaveCanceled();
      throw e;
    }
    await new Promise<void>((resolve, reject) => {
      const onChanged = (d: chrome.downloads.DownloadDelta) => {
        if (d.id !== id) return;
        if (d.state?.current === 'complete') { done(); resolve(); }
        else if (d.state?.current === 'interrupted') {
          done();
          reject(d.error?.current === 'USER_CANCELED' ? new SaveCanceled() : new Error(d.error?.current ?? 'interrupted'));
        }
      };
      const done = () => chrome.downloads.onChanged.removeListener(onChanged);
      chrome.downloads.onChanged.addListener(onChanged);
      chrome.downloads.search({ id }).then(([it]) => {
        if (it?.state === 'complete') { done(); resolve(); }
        else if (it?.state === 'interrupted') { done(); reject(new Error(it.error ?? 'interrupted')); }
      });
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
