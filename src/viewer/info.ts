import type { CaptureRecord } from '../shared/types';
import { t } from '../shared/i18n';

export function fmtBytes(n: number): string {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  return (n / 1024 / 1024).toFixed(2) + ' MB';
}

export function renderInfo(list: HTMLElement, rec: CaptureRecord, partIdx: number, format: string, estimate: number | null) {
  const rows: [string, string | Node][] = [];
  const h = rec.partHeights[partIdx];
  rows.push([t('iSize'), `${rec.widthPx} × ${rec.partHeights.reduce((a, b) => a + b, 0)}` + (rec.parts.length > 1 ? ` (${t('vPart', partIdx + 1, rec.parts.length)}: ${rec.widthPx} × ${h})` : '')]);
  rows.push([t('iCss'), `${rec.cssWidth} × ${rec.cssHeight}`]);
  rows.push([t('iDpr'), String(Math.round(rec.dpr * 100) / 100)]);
  rows.push([t('iTitle'), rec.title || '—']);
  const a = document.createElement('a');
  a.href = rec.url; a.textContent = rec.url; a.target = '_blank'; a.rel = 'noreferrer';
  rows.push([t('iUrl'), a]);
  rows.push([t('iDate'), new Date(rec.createdAt).toLocaleString()]);
  rows.push([t('iMode'), t(rec.mode === 'full' ? 'mFull' : 'mVisible')]);
  rows.push([t('iMethod'), t(rec.method === 'cdp' ? 'mCdp' : 'mStitch')]);
  rows.push([t('iParts'), String(rec.parts.length)]);
  const w = `PNG: ${fmtBytes(rec.parts[partIdx].size)}` + (format !== 'png' && estimate != null ? `, ${format.toUpperCase()}: ${fmtBytes(estimate)}` : '');
  rows.push([t('iWeight'), w]);

  list.replaceChildren();
  for (const [k, v] of rows) {
    const dt = document.createElement('dt'); dt.textContent = k;
    const dd = document.createElement('dd');
    if (typeof v === 'string') dd.textContent = v; else dd.appendChild(v);
    list.append(dt, dd);
  }
}
