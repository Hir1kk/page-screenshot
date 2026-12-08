import type { Settings } from '../shared/settings';
import type { CaptureMode, CaptureResult } from '../shared/types';
import { CDP_CHUNK, MAX_SIDE } from '../shared/tiling';
import { CaptureError } from './errors';
import { Frame, blobSize, composeParts, dataUrlToBlob } from './compose';
import * as ps from './page-scripts';

const MAX_TOTAL_H = 200_000;

function send<T = any>(target: chrome.debugger.Debuggee, method: string, params?: object): Promise<T> {
  return chrome.debugger.sendCommand(target, method, params) as Promise<T>;
}

async function evaluate<T = any>(target: chrome.debugger.Debuggee, fn: Function, ...args: unknown[]): Promise<T> {
  const expr = `(${fn.toString()})(${args.map((a) => JSON.stringify(a)).join(',')})`;
  const r: any = await send(target, 'Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new CaptureError(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value as T;
}

async function shot(target: chrome.debugger.Debuggee, params: object): Promise<Blob> {
  const r = await send<{ data: string }>(target, 'Page.captureScreenshot', { format: 'png', ...params });
  return dataUrlToBlob('data:image/png;base64,' + r.data);
}

/** Растягивает вьюпорт, пока внутренний контейнер не перестанет прокручиваться. */
async function expandViewport(target: chrome.debugger.Debuggee, info: ps.ProbeInfo): Promise<{ w: number; h: number } | null> {
  const maxH = Math.floor(MAX_TOTAL_H / Math.max(1, info.dpr));
  let h = info.innerHeight;
  let cur = info;
  for (let i = 0; i < 6; i++) {
    const need = Math.ceil(cur.scrollHeight - cur.rect.h);
    if (need <= 1) break;
    h = Math.min(maxH, h + need);
    await send(target, 'Emulation.setDeviceMetricsOverride', { width: info.innerWidth, height: h, deviceScaleFactor: 0, mobile: false });
    await evaluate(target, ps.nextFrames);
    await new Promise((r) => setTimeout(r, 150));
    cur = await evaluate<ps.ProbeInfo>(target, ps.probe);
    if (!cur.inner || h >= maxH) break;
  }
  if (cur.inner && Math.ceil(cur.scrollHeight - cur.rect.h) > 2 && h < maxH) return null;
  const dim = await evaluate<{ w: number; h: number }>(target, () => ({ w: window.innerWidth, h: window.innerHeight }));
  return dim;
}

/** Возвращает null, если страница прокручивается внутренним контейнером (нужна склейка). */
export async function captureCdp(tabId: number, mode: CaptureMode, s: Settings, progress: (v: number) => void = () => {}): Promise<CaptureResult | null> {
  const target = { tabId };
  try {
    await chrome.debugger.attach(target, '1.3');
  } catch (e: any) {
    if (/already attached|another debugger/i.test(String(e?.message))) throw new CaptureError('errDebuggerBusy');
    throw e;
  }
  const warnings: string[] = [];
  try {
    await send(target, 'Page.enable');
    if (s.hideScrollbars) await send(target, 'Emulation.setScrollbarsHidden', { hidden: true });
    await evaluate(target, ps.prepare, { hideScrollbars: false, overlay: true });
    const info = await evaluate<ps.ProbeInfo>(target, ps.probe);

    // Сброс hover: уводим курсор за пределы страницы и ждём пересчёта стилей.
    await send(target, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: -1, y: -1 });
    progress(0.08);
    if (mode === 'full' && s.preScrollLazyLoad && (await evaluate<boolean>(target, ps.hasLazyContent))) await evaluate(target, ps.lazyScroll);
    progress(0.25);
    await evaluate(target, ps.nextFrames);

    // Приложение с внутренним скроллом (шапка и меню снаружи): растягиваем окно браузера
    // до полной высоты контента, чтобы вёрстка 100vh раскрылась целиком, как на экране.
    let expanded: { w: number; h: number } | null = null;
    if (info.inner && mode === 'full') {
      expanded = await expandViewport(target, info);
      if (!expanded) return null; // не удалось — запасной вариант: склейка
    }

    const dpr = info.dpr;
    if (mode === 'visible') {
      const blob = await shot(target, {});
      const sz = await blobSize(blob);
      return { parts: [blob], partHeights: [sz.h], widthPx: sz.w, cssWidth: info.innerWidth, cssHeight: info.innerHeight, dpr, warnings };
    }

    let cssW: number;
    let cssH: number;
    if (expanded) {
      cssW = expanded.w;
      cssH = expanded.h;
    } else {
      const m: any = await send(target, 'Page.getLayoutMetrics');
      const cs = m.cssContentSize ?? m.contentSize;
      cssW = Math.ceil(cs.width);
      cssH = Math.ceil(cs.height);
    }
    if (cssW * dpr > MAX_SIDE) { cssW = Math.floor(MAX_SIDE / dpr); warnings.push('warnTruncated'); }
    if (cssH * dpr > MAX_TOTAL_H) { cssH = Math.floor(MAX_TOTAL_H / dpr); warnings.push('warnTruncated'); }

    const chunkCss = Math.max(1, Math.floor(CDP_CHUNK / dpr));
    const frames: Frame[] = [];
    let scale = 1;
    let widthPx = 0;
    let dstY = 0;
    for (let y = 0; y < cssH; y += chunkCss) {
      const h = Math.min(chunkCss, cssH - y);
      const clip = (sc: number) => ({ clip: { x: 0, y, width: cssW, height: h, scale: sc }, captureBeyondViewport: true });
      let blob = await shot(target, clip(scale));
      let sz = await blobSize(blob);
      if (frames.length === 0) {
        // Узнаём реальный масштаб вывода CDP и при необходимости приводим к разрешению экрана.
        const f = sz.w / cssW;
        if (f < dpr - 0.01) {
          scale = dpr / f;
          blob = await shot(target, clip(scale));
          sz = await blobSize(blob);
        }
        widthPx = sz.w;
      }
      frames.push({ blob, dstY, h: sz.h });
      dstY += sz.h;
      progress(0.25 + 0.6 * Math.min(1, (y + h) / cssH));
    }
    progress(0.88);
    const { parts, partHeights } = await composeParts(frames, widthPx, dstY);
    return { parts, partHeights, widthPx, cssWidth: cssW, cssHeight: cssH, dpr, warnings };
  } finally {
    try { await send(target, 'Emulation.clearDeviceMetricsOverride'); } catch { /* ignore */ }
    try { await evaluate(target, ps.restore); } catch { /* страница могла уйти */ }
    try { await send(target, 'Emulation.setScrollbarsHidden', { hidden: false }); } catch { /* ignore */ }
    try { await chrome.debugger.detach(target); } catch { /* ignore */ }
  }
}
