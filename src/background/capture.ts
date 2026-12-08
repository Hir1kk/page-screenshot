import { getSettings } from '../shared/settings';
import { putCapture, pruneHistory } from '../shared/db';
import type { CaptureMode, CaptureRecord, CaptureResult } from '../shared/types';
import { t } from '../shared/i18n';
import { CaptureError, isRestricted, reportError, setBadge } from './errors';
import { captureCdp } from './cdp';
import { captureStitch } from './stitch';

const running = new Set<number>();
const progressByTab = new Map<number, number>();
/** Для захватов, запущенных горячей клавишей/меню: popup, который откроется следом, не должен стартовать второй. */
const suppressStart = new Map<number, number>();

export const isRunning = (tabId: number) => running.has(tabId);
export const currentProgress = (tabId: number) => progressByTab.get(tabId) ?? 0;
export function suppressPopupStart(tabId: number, ms = 4000) { suppressStart.set(tabId, Date.now() + ms); }
export const popupStartSuppressed = (tabId: number) => (suppressStart.get(tabId) ?? 0) > Date.now();

function notify(msg: object) {
  chrome.runtime.sendMessage(msg).catch(() => { /* popup закрыт — это нормально */ });
}

function report(tabId: number, v: number) {
  const value = Math.max(0, Math.min(1, v));
  progressByTab.set(tabId, value);
  notify({ type: 'progress', tabId, value });
  setBadge(tabId, Math.round(value * 100) + '%');
}

export async function capture(tab: chrome.tabs.Tab | undefined, modeOverride?: CaptureMode): Promise<void> {
  if (!tab?.id || running.has(tab.id)) return;
  const tabId = tab.id;
  if (isRestricted(tab.url)) {
    notify({ type: 'error', tabId, message: t('errRestricted') });
    await reportError(tabId, t('errRestricted'));
    return;
  }
  running.add(tabId);
  report(tabId, 0.02);
  const progress = (v: number) => report(tabId, v);
  try {
    const s = await getSettings();
    const mode = modeOverride ?? s.defaultMode;
    if (s.captureDelayMs > 0) await new Promise((r) => setTimeout(r, s.captureDelayMs));

    let method = s.captureMethod;
    let res: CaptureResult | null = null;
    if (method === 'cdp') {
      res = await captureCdp(tabId, mode, s, progress);
      if (!res) method = 'stitch';
    }
    if (!res) res = await captureStitch(tabId, tab.windowId, mode, s, progress);

    const rec: CaptureRecord = {
      ...res,
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      title: tab.title || '',
      url: tab.url || '',
      mode,
      method,
    };
    rec.thumb = await makeThumb(res.parts[0]).catch(() => undefined);
    await pruneHistory(s.historyLimit - 1).catch(() => {});
    progress(0.95);
    await putCapture(rec);
    await chrome.tabs.create({
      url: chrome.runtime.getURL('src/viewer/viewer.html') + '?id=' + rec.id,
      index: tab.index + 1,
      openerTabId: tabId,
    });
    progress(1);
    notify({ type: 'done', tabId });
    await setBadge(tabId, '');
  } catch (e: any) {
    console.error(e);
    let msg: string;
    if (e instanceof CaptureError && /^err/.test(e.message)) msg = t(e.message);
    else if (/file:\/\//i.test(String(tab.url)) && /cannot access|permission/i.test(String(e?.message))) msg = t('errFileAccess');
    else msg = t('errGeneric', e?.message ?? String(e));
    notify({ type: 'error', tabId, message: msg });
    await reportError(tabId, msg);
  } finally {
    running.delete(tabId);
    progressByTab.delete(tabId);
  }
}

/** Миниатюра ~360 px по ширине из верхней части скриншота. */
async function makeThumb(blob: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const w = Math.min(360, bmp.width);
  const k = w / bmp.width;
  const h = Math.max(1, Math.min(Math.round(bmp.height * k), 260));
  const c = new OffscreenCanvas(w, h);
  c.getContext('2d')!.drawImage(bmp, 0, 0, bmp.width, h / k, 0, 0, w, h);
  bmp.close();
  return c.convertToBlob({ type: 'image/jpeg', quality: 0.8 });
}
