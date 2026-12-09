import { openHistory, openSettings } from '../shared/nav';
import { applyTheme } from '../shared/theme';
import { applyI18n, t } from '../shared/i18n';
import { getSettings, Settings } from '../shared/settings';
import { deleteCapture, getCapture } from '../shared/db';
import { buildFilename } from '../shared/filename';
import type { CaptureRecord, Format } from '../shared/types';
import { Zoom } from './zoom';
import { CropTool } from './crop';
import { renderInfo } from './info';
import { EXT, PartInput, SaveCanceled, copyPng, download, qualityFor, render } from './export';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
applyI18n();
applyTheme();
document.documentElement.lang = chrome.i18n.getUILanguage().startsWith('ru') ? 'ru' : 'en';

const img = $<HTMLImageElement>('img');
const stage = $('stage');
const formatSel = $<HTMLSelectElement>('format');
const qualityEl = $<HTMLInputElement>('quality');

let rec: CaptureRecord;
let settings: Settings;
let partIdx = 0;
let objectUrl = '';
let estimateTimer = 0;
let estimate: number | null = null;
const crops = new Map<number, { x: number; y: number; w: number; h: number }>();

const zoom = new Zoom(img, stage, $('z-label'), () => {});
const crop = new CropTool($('crop-layer'), img, () => { if (crop.rect) crops.set(partIdx, crop.rect); else crops.delete(partIdx); updateCropUi(); refreshInfo(); });

/** Подсказка в режиме обрезки: сначала «выделите область», после выделения — «поправьте и примените». */
function updateCropHint() {
  const hint = $('crop-hint');
  hint.hidden = !crop.active;
  if (!crop.active) return;
  $('crop-hint-text').innerHTML = crop.hasDraft ? t('vCropHintEdit') : t('vCropHintStart');
  ($('btn-crop-apply') as HTMLButtonElement).disabled = !crop.hasDraft;
}
crop.onDraft = updateCropHint;

let toastTimer = 0;
function toast(msg: string, error = false) {
  const el = $('toast');
  el.textContent = msg;
  el.className = 'toast' + (error ? ' error' : '');
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { el.hidden = true; }, error ? 6000 : 2200);
}

const fmt = (): Format => formatSel.value as Format;
const part = (i = partIdx): PartInput => ({ blob: rec.parts[i], crop: crops.get(i) ?? null });

function refreshInfo() {
  renderInfo($('info-list'), rec, partIdx, fmt(), estimate);
}

function scheduleEstimate() {
  estimate = null;
  refreshInfo();
  clearTimeout(estimateTimer);
  if (fmt() === 'png') return;
  estimateTimer = window.setTimeout(async () => {
    try {
      const b = await render([part()], fmt(), settings, fmt() === 'pdf' ? undefined : Number(qualityEl.value), rec.dpr);
      estimate = b.size;
      refreshInfo();
    } catch { /* оценка не критична */ }
  }, 400);
}

function updateCropUi() {
  const cropping = crop.active;
  $('btn-crop').hidden = cropping;
  $('btn-crop-apply').hidden = !cropping;
  $('btn-crop-cancel').hidden = !cropping;
  $('btn-crop-reset').hidden = cropping || !crop.rect;
  updateCropHint();
  scheduleEstimate();
}

function applyCrop() { crop.apply(); updateCropUi(); }

function updateFormatUi() {
  const f = fmt();
  const hasQ = f === 'jpeg' || f === 'webp';
  $('quality-wrap').hidden = !hasQ;
  if (hasQ) {
    qualityEl.value = String(qualityFor(f, settings));
    $('quality-out').textContent = Math.round(Number(qualityEl.value) * 100) + '%';
  }
  const multi = rec.parts.length > 1;
  $('btn-save-part').hidden = !multi;
  $('btn-save-all').hidden = !multi;
  scheduleEstimate();
}

function showPart(i: number) {
  partIdx = i;
  crop.clear();
  const c = crops.get(i);
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = URL.createObjectURL(rec.parts[i]);
  img.onload = () => {
    zoom.apply();
    if (c) { crop.rect = c; crop.refreshApplied(); }
    updateCropUi();
  };
  img.src = objectUrl;
  document.querySelectorAll('#parts button').forEach((b, n) => b.classList.toggle('active', n === i));
}

function buildPartsNav() {
  const nav = $('parts');
  if (rec.parts.length < 2) return;
  nav.hidden = false;
  rec.parts.forEach((blob, i) => {
    const b = document.createElement('button');
    const im = document.createElement('img');
    im.src = URL.createObjectURL(blob);
    const label = document.createElement('div');
    label.textContent = t('vPart', i + 1, rec.parts.length);
    b.append(im, label);
    b.onclick = () => showPart(i);
    nav.appendChild(b);
  });
}

function baseName() { return buildFilename(settings.filenameTemplate, rec.title, rec.url, new Date(rec.createdAt)); }

/** Анимация успеха: иконка заменяется галочкой. */
function flash(btn: HTMLElement) {
  btn.classList.add('ok');
  setTimeout(() => btn.classList.remove('ok'), 1600);
}

async function doCopy(silent = false) {
  try {
    await copyPng(part());
    toast(fmt() === 'png' || silent ? t('vCopied') : t('vCopiedPng'));
    flash($('btn-copy'));
  } catch (e: any) {
    toast(t('vCopyFail', e?.message ?? String(e)), true);
  }
}

async function doSave(all: boolean, fmtOverride?: Format) {
  const f = fmtOverride ?? fmt();
  const q = f === 'pdf' ? undefined : (fmtOverride ? qualityFor(f, settings) : Number(qualityEl.value));
  try {
    if (f === 'pdf') {
      const idxs = all || rec.parts.length === 1 ? rec.parts.map((_, i) => i) : [partIdx];
      const blob = await render(idxs.map((i) => part(i)), 'pdf', settings, q, rec.dpr);
      await download(blob, `${baseName()}.pdf`, settings.saveAs);
    } else if (all) {
      for (let i = 0; i < rec.parts.length; i++) {
        const blob = await render([part(i)], f, settings, q, rec.dpr);
        await download(blob, `${baseName()}_part${i + 1}.${EXT[f]}`, settings.saveAs);
      }
    } else {
      const blob = await render([part()], f, settings, q, rec.dpr);
      const suffix = rec.parts.length > 1 ? `_part${partIdx + 1}` : '';
      await download(blob, `${baseName()}${suffix}.${EXT[f]}`, settings.saveAs);
    }
    toast(t('vSaved'));
    flash($('btn-save'));
  } catch (e: any) {
    if (e instanceof SaveCanceled) return;
    toast(t('vSaveFail', e?.message ?? String(e)), true);
  }
}

function wireUi() {
  for (const id of ['btn-copy', 'btn-save']) $(id).addEventListener('click', (ev) => {
    const b = ev.currentTarget as HTMLElement;
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  });
  $('btn-copy').onclick = () => doCopy();
  $('btn-save').onclick = () => doSave(rec.parts.length === 1 || fmt() === 'pdf');
  $('btn-save-part').onclick = () => doSave(false);
  $('btn-save-all').onclick = () => doSave(true);
  formatSel.onchange = updateFormatUi;
  qualityEl.oninput = () => {
    $('quality-out').textContent = Math.round(Number(qualityEl.value) * 100) + '%';
    scheduleEstimate();
  };
  $('btn-crop').onclick = () => { crop.start(); updateCropUi(); };
  $('btn-crop-apply').onclick = () => applyCrop();
  $('btn-crop-cancel').onclick = () => { crop.cancel(); updateCropUi(); };
  $('btn-crop-reset').onclick = () => crop.reset();
  $('z-whole').onclick = () => zoom.whole();
  $('z-fit').onclick = () => zoom.fit();
  $('z-100').onclick = () => zoom.actual();
  $('z-in').onclick = () => zoom.step(1.25);
  $('z-out').onclick = () => zoom.step(1 / 1.25);
  $('btn-history').onclick = () => openHistory();
  $('btn-settings').onclick = () => openSettings();
  $('btn-info').onclick = () => { const i = $('info'); i.hidden = !i.hidden; zoom.apply(); };

  document.addEventListener('keydown', (e) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'SELECT') return;
    if (e.ctrlKey && e.key.toLowerCase() === 'c' && !String(getSelection())) { e.preventDefault(); doCopy(); }
    else if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); $('btn-save').click(); }
    else if (!e.ctrlKey && !e.altKey && !e.metaKey) {
      if (e.key.toLowerCase() === 'c' || e.key === 'с' || e.key === 'С') { if (crop.active) applyCrop(); else { crop.start(); updateCropUi(); } }
      else if (e.key === '0') zoom.actual();
      else if (e.key.toLowerCase() === 'f' || e.key.toLowerCase() === 'а') zoom.whole();
      else if (e.key.toLowerCase() === 'w' || e.key.toLowerCase() === 'ц') zoom.fit();
      else if (e.key === 'Enter' && crop.active) applyCrop();
      else if (e.key === 'Escape' && crop.active) { crop.cancel(); updateCropUi(); }
    }
  });

  window.addEventListener('pagehide', () => { if (settings.historyLimit <= 0) deleteCapture(rec.id).catch(() => {}); });
}

async function main() {
  const id = new URLSearchParams(location.search).get('id');
  const found = id ? await getCapture(id) : undefined;
  if (!found) {
    const m = $('msg'); m.textContent = t('vNotFound'); m.hidden = false;
    document.querySelectorAll('.dock button, .dock select').forEach((b) => ((b as HTMLButtonElement).disabled = true));
    return;
  }
  rec = found;
  settings = await getSettings();
  document.title = `${t('vTitle')} — ${rec.title || rec.url}`;
  $('canvas').hidden = false;
  formatSel.value = settings.defaultFormat;
  if (rec.warnings.length) {
    const w = $('warnings');
    w.textContent = [...new Set(rec.warnings)].map((k) => t(k)).join(' ');
    w.hidden = false;
  }
  buildPartsNav();
  wireUi();
  updateFormatUi();
  showPart(0);

  // Автодействия
  if (settings.autoCopy) await doCopy(true);
  if (settings.autoSave) await doSave(rec.parts.length > 1, settings.defaultFormat);
}

main();
