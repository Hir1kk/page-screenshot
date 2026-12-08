import { applyTheme } from '../shared/theme';
import { applyI18n, t } from '../shared/i18n';
import { deleteCapture, listCaptures } from '../shared/db';
import { getSettings } from '../shared/settings';
import { buildFilename } from '../shared/filename';
import type { CaptureRecord } from '../shared/types';
import { fmtBytes } from '../viewer/info';
import { EXT, download, qualityFor, render } from '../viewer/export';

applyI18n();
applyTheme();
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const grid = $('grid'), empty = $('empty'), count = $('count'), bar = $('bar');
const all = $<HTMLInputElement>('all'), sel = $('sel'), btnDl = $<HTMLButtonElement>('btn-dl'), btnDel = $<HTMLButtonElement>('btn-del');
const urls: string[] = [];
const selected = new Set<string>();
let ids: string[] = [];
let records = new Map<string, CaptureRecord>();

function host(u: string) { try { return new URL(u).hostname; } catch { return u; } }

let toastTimer = 0;
function toast(msg: string) {
  const el = $('toast');
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { el.hidden = true; }, 2600);
}

function updateBar() {
  const n = selected.size;
  sel.textContent = n ? t('hSelected', n) : '';
  all.checked = n > 0 && n === ids.length;
  all.indeterminate = n > 0 && n < ids.length;
  btnDl.disabled = btnDel.disabled = n === 0;
  grid.querySelectorAll<HTMLElement>('.item').forEach((el) => el.classList.toggle('selected', selected.has(el.dataset.id!)));
}

async function render_() {
  urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
  grid.replaceChildren();
  const list = await listCaptures();
  records = new Map(list.map((r) => [r.id, r]));
  ids = list.map((r) => r.id);
  for (const id of [...selected]) if (!records.has(id)) selected.delete(id);
  empty.hidden = list.length > 0;
  bar.hidden = list.length === 0;
  count.textContent = list.length ? String(list.length) : '';
  for (const r of list) {
    const item = document.createElement('div');
    item.className = 'item';
    item.dataset.id = r.id;

    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.className = 'chk'; cb.checked = selected.has(r.id);
    cb.setAttribute('aria-label', r.title || host(r.url));
    cb.onchange = () => { cb.checked ? selected.add(r.id) : selected.delete(r.id); updateBar(); };

    const a = document.createElement('a');
    a.className = 'thumb';
    a.href = chrome.runtime.getURL('src/viewer/viewer.html') + '?id=' + r.id;
    a.title = t('hOpen');
    const im = document.createElement('img');
    const u = URL.createObjectURL(r.thumb ?? r.parts[0]);
    urls.push(u);
    im.src = u; im.alt = ''; im.loading = 'lazy';
    a.append(im);

    const meta = document.createElement('div');
    meta.className = 'meta';
    const b = document.createElement('b'); b.textContent = r.title || host(r.url);
    const s1 = document.createElement('small'); s1.textContent = host(r.url);
    const total = r.parts.reduce((n, p) => n + p.size, 0);
    const s2 = document.createElement('small');
    s2.textContent = `${new Date(r.createdAt).toLocaleString()} · ${r.widthPx} × ${r.partHeights.reduce((x, y) => x + y, 0)} · ${fmtBytes(total)}`;
    meta.append(b, s1, s2);

    const del = document.createElement('button');
    del.className = 'del'; del.title = t('hDelete'); del.setAttribute('aria-label', t('hDelete'));
    del.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    del.onclick = async () => { selected.delete(r.id); await deleteCapture(r.id); render_(); };

    item.append(cb, a, meta, del);
    grid.append(item);
  }
  updateBar();
}

all.onchange = () => {
  selected.clear();
  if (all.checked) ids.forEach((id) => selected.add(id));
  grid.querySelectorAll<HTMLInputElement>('.item .chk').forEach((c) => { c.checked = all.checked; });
  updateBar();
};

function pop(b: HTMLElement) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
function flash(b: HTMLElement) { b.classList.add('ok'); setTimeout(() => b.classList.remove('ok'), 1600); }

async function downloadSelected() {
  const s = await getSettings();
  const f = s.defaultFormat;
  const recs = [...selected].map((id) => records.get(id)!).filter(Boolean);
  let done = 0;
  for (const r of recs) {
    const base = buildFilename(s.filenameTemplate, r.title, r.url, new Date(r.createdAt));
    const q = f === 'pdf' ? undefined : qualityFor(f, s);
    if (f === 'pdf') {
      const blob = await render(r.parts.map((p) => ({ blob: p, crop: null })), 'pdf', s, q, r.dpr);
      await download(blob, `${base}.pdf`, false);
    } else {
      for (let i = 0; i < r.parts.length; i++) {
        const blob = await render([{ blob: r.parts[i], crop: null }], f, s, q, r.dpr);
        await download(blob, `${base}${r.parts.length > 1 ? `_part${i + 1}` : ''}.${EXT[f]}`, false);
      }
    }
    toast(t('hDownloading', ++done, recs.length));
  }
  toast(t('hDownloaded', recs.length));
}

/** Кнопка остаётся «живой» (не серой) на время операции и анимации успеха, даже если выбор уже сброшен. */
async function run(btn: HTMLButtonElement, job: () => Promise<void>, hold = 900) {
  pop(btn);
  btn.classList.add('busy');
  btnDl.disabled = btnDel.disabled = true;
  try { await job(); flash(btn); await new Promise((r) => setTimeout(r, hold)); }
  catch (e: any) { toast(t('vSaveFail', e?.message ?? String(e))); }
  finally { btn.classList.remove('busy'); }
}

btnDl.onclick = async () => {
  if (!selected.size) return;
  await run(btnDl, downloadSelected);
  updateBar();
};

btnDel.onclick = async () => {
  if (!selected.size) return;
  pop(btnDel);
  if (!confirm(t('hConfirmDelete', selected.size))) return;
  const ids = [...selected];
  await run(btnDel, async () => { await Promise.all(ids.map((id) => deleteCapture(id))); }, 1400);
  ids.forEach((id) => selected.delete(id));
  await render_();
};


render_();
