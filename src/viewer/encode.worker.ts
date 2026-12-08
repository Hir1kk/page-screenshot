export interface EncodeReq {
  id: number;
  blob: Blob;
  type: 'image/png' | 'image/jpeg' | 'image/webp';
  quality?: number;
  crop?: { x: number; y: number; w: number; h: number };
}

self.onmessage = async (e: MessageEvent<EncodeReq>) => {
  const { id, blob, type, quality, crop } = e.data;
  try {
    const bmp = await createImageBitmap(blob);
    const c = crop ?? { x: 0, y: 0, w: bmp.width, h: bmp.height };
    const w = Math.max(1, Math.min(c.w, bmp.width - c.x));
    const h = Math.max(1, Math.min(c.h, bmp.height - c.y));
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d')!;
    if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
    ctx.drawImage(bmp, c.x, c.y, w, h, 0, 0, w, h);
    bmp.close();
    const out = await canvas.convertToBlob({ type, quality });
    (self as any).postMessage({ id, blob: out, w, h });
  } catch (err: any) {
    (self as any).postMessage({ id, error: String(err?.message ?? err) });
  }
};
