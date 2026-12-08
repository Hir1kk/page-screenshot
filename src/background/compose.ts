import { planParts } from '../shared/tiling';

export interface Frame {
  blob: Blob;
  dstY: number;                                   // смещение сверху в px устройства
  h: number;                                      // высота кадра в итоговом изображении
  crop?: { x: number; y: number; w: number; h: number }; // область источника, px
}

export async function blobSize(blob: Blob): Promise<{ w: number; h: number }> {
  const bmp = await createImageBitmap(blob);
  const r = { w: bmp.width, h: bmp.height };
  bmp.close();
  return r;
}

export async function dataUrlToBlob(url: string): Promise<Blob> {
  return (await fetch(url)).blob();
}

/** Собирает кадры в части (PNG), с учётом лимитов canvas. */
export async function composeParts(frames: Frame[], widthPx: number, totalH: number) {
  const plan = planParts(widthPx, totalH);
  if (frames.length === 1 && !frames[0].crop && plan.length === 1) {
    return { parts: [frames[0].blob], partHeights: plan };
  }
  const parts: Blob[] = [];
  let start = 0;
  for (const h of plan) {
    const canvas = new OffscreenCanvas(widthPx, h);
    const ctx = canvas.getContext('2d')!;
    for (const f of frames) {
      if (f.dstY + f.h <= start || f.dstY >= start + h) continue;
      const bmp = await createImageBitmap(f.blob);
      const c = f.crop ?? { x: 0, y: 0, w: bmp.width, h: bmp.height };
      ctx.drawImage(bmp, c.x, c.y, c.w, c.h, 0, f.dstY - start, c.w, c.h);
      bmp.close();
    }
    parts.push(await canvas.convertToBlob({ type: 'image/png' }));
    start += h;
  }
  return { parts, partHeights: plan };
}
