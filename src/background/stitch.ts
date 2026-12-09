import type { Settings } from '../shared/settings';
import type { CaptureMode, CaptureResult } from '../shared/types';
import { MAX_SIDE } from '../shared/tiling';
import { Frame, blobSize, composeParts, dataUrlToBlob } from './compose';
import * as ps from './page-scripts';

const MAX_TOTAL_H = 200_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function run<A extends unknown[], R>(tabId: number, fn: (...a: A) => R, ...args: A): Promise<Awaited<R>> {
  const [res] = await chrome.scripting.executeScript({ target: { tabId }, func: fn as any, args: args as any });
  return res.result as Awaited<R>;
}

export async function captureStitch(tabId: number, windowId: number, mode: CaptureMode, s: Settings, progress: (v: number) => void = () => {}): Promise<CaptureResult> {
  const warnings: string[] = [];
  let lastShot = 0;
  const grab = async (): Promise<Blob> => {
    // Лимит Chrome: ~2 вызова captureVisibleTab в секунду. Держим минимальный интервал и повторяем при отказе.
    for (let attempt = 0; ; attempt++) {
      const wait = 520 - (Date.now() - lastShot);
      if (wait > 0) await sleep(wait);
      try {
        const url = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' });
        lastShot = Date.now();
        return dataUrlToBlob(url);
      } catch (e: any) {
        lastShot = Date.now();
        if (attempt < 6 && /MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND|quota/i.test(String(e?.message))) { await sleep(400); continue; }
        throw e;
      }
    }
  };

  try {
    await run(tabId, ps.prepare, { hideScrollbars: s.hideScrollbars, overlay: true });
    let info = await run(tabId, ps.probe);
    if (info.inner && mode === 'full') {
      // Приложение с внутренним скроллом: пробуем «раскрыть» вёрстку, чтобы прокручивался сам документ.
      await run(tabId, ps.expandInner);
      await run(tabId, ps.nextFrames);
      const after = await run(tabId, ps.probe);
      if (!after.inner && after.scrollHeight > after.innerHeight + 2) info = after;
      else { await run(tabId, ps.undoExpand); info = await run(tabId, ps.probe); }
    }
    await run(tabId, ps.nextFrames);

    if (mode === 'visible') {
      const blob = await grab();
      const sz = await blobSize(blob);
      return { parts: [blob], partHeights: [sz.h], widthPx: sz.w, cssWidth: info.innerWidth, cssHeight: info.innerHeight, dpr: info.dpr, warnings };
    }

    if (info.inner) warnings.push('warnInnerScroll');
    progress(0.06);
    // Заранее пролистываем страницу, чтобы отложенные картинки успели загрузиться, а высота — устояться.
    if (s.preScrollLazyLoad && (await run(tabId, ps.hasLazyContent))) await run(tabId, ps.lazyScroll);

    const probeNow = await run(tabId, ps.probe);
    const totalCss = probeNow.scrollHeight;
    const viewH = info.inner ? info.rect.h : info.innerHeight;
    const frames: Frame[] = [];
    let scale = info.dpr;
    let widthPx = 0;
    let firstSize: { w: number; h: number } | null = null;

    for (let y = 0; y < totalCss;) {
      const first = y === 0;
      const last = y + viewH >= totalCss;
      const phase: ps.FixedPhase = !s.hideStickyOnScroll || (first && last) ? 'none' : first ? 'first' : last ? 'last' : 'middle';
      const actual = await run(tabId, ps.frameAt, y, phase);
      const blob = await grab();
      if (!firstSize) firstSize = await blobSize(blob);   // остальные кадры того же размера — не декодируем
      const sz = firstSize;
      scale = sz.w / info.innerWidth;                       // реальный масштаб экрана
      const dstY = Math.round(actual * scale);
      if (info.inner) {
        const c = { x: Math.round(info.rect.x * scale), y: Math.round(info.rect.y * scale), w: Math.round(info.rect.w * scale), h: Math.round(info.rect.h * scale) };
        widthPx = c.w;
        frames.push({ blob, dstY, h: c.h, crop: c });
      } else {
        widthPx = sz.w;
        frames.push({ blob, dstY, h: sz.h });
      }
      progress(0.06 + 0.8 * Math.min(1, (y + viewH) / totalCss));
      if (frames.length * viewH * scale > MAX_TOTAL_H) { warnings.push('warnTruncated'); break; }
      // Следующий кадр — от фактической позиции: если сайт сдвинул прокрутку, между кадрами не будет дыры.
      y = Math.max(y + 1, Math.floor(actual) + viewH);
    }

    let totalH = Math.round(totalCss * scale);
    if (totalH > MAX_TOTAL_H) { totalH = MAX_TOTAL_H; if (!warnings.includes('warnTruncated')) warnings.push('warnTruncated'); }
    if (widthPx > MAX_SIDE) { widthPx = MAX_SIDE; warnings.push('warnTruncated'); }
    progress(0.9);
    const { parts, partHeights } = await composeParts(frames, widthPx, totalH);
    return { parts, partHeights, widthPx, cssWidth: Math.round(widthPx / scale), cssHeight: totalCss, dpr: scale, warnings };
  } finally {
    try { await run(tabId, ps.restore); } catch { /* ignore */ }
  }
}
