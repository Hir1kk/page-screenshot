import { openHistory, openSettings } from '../shared/nav';
import { applyTheme } from '../shared/theme';
import { applyI18n, t } from '../shared/i18n';

applyI18n();
applyTheme();

const bar = document.getElementById('bar')!;
const fill = document.getElementById('fill')!;
const pct = document.getElementById('pct')!;
const status = document.getElementById('status')!;

function setProgress(v: number) {
  const p = Math.round(Math.max(0, Math.min(1, v)) * 100);
  fill.style.width = p + '%';
  pct.textContent = p + '%';
  bar.classList.toggle('done', p >= 100);
  bar.setAttribute('aria-valuenow', String(p));
}

function fail(message: string) {
  status.textContent = message;
  status.classList.add('error');
  bar.classList.add('failed');
}

let tabId = -1;
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.tabId !== tabId) return;
  if (msg.type === 'progress') setProgress(msg.value);
  else if (msg.type === 'done') { setProgress(1); status.textContent = t('popupDone'); }
  else if (msg.type === 'error') fail(msg.message);
});

document.getElementById('history')!.onclick = () => { openHistory().then(() => window.close()); };
document.getElementById('settings')!.onclick = () => { openSettings().then(() => window.close()); };

(async () => {
  const forced = Number(new URLSearchParams(location.search).get('tabId'));   // для автотестов
  if (forced) tabId = forced;
  else {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return fail(t('popupNoTab'));
    tabId = tab.id;
  }
  const res = await chrome.runtime.sendMessage({ type: 'start', tabId }).catch(() => null);
  if (res?.value != null) setProgress(res.value);
})();
