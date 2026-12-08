export const MAX_SIDE = 32_000;
export const MAX_AREA = 250_000_000;
export const CDP_CHUNK = 4096;

/** Максимальная высота одной части для заданной ширины (px устройства). */
export function maxPartHeight(widthPx: number): number {
  return Math.max(1, Math.min(MAX_SIDE, Math.floor(MAX_AREA / Math.max(1, widthPx))));
}

/** Делит высоту на части не выше лимита. Возвращает высоты частей. */
export function planParts(widthPx: number, heightPx: number): number[] {
  return splitHeight(heightPx, maxPartHeight(widthPx));
}

/** Делит высоту на куски не более `chunk`. */
export function splitHeight(total: number, chunk: number): number[] {
  const out: number[] = [];
  let left = Math.max(0, Math.floor(total));
  while (left > 0) {
    const h = Math.min(chunk, left);
    out.push(h);
    left -= h;
  }
  return out;
}
