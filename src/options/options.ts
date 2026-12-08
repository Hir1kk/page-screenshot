import { applyTheme } from '../shared/theme';
import { applyI18n, t } from '../shared/i18n';
import { DEFAULTS, getSettings, resetSettings, setSettings, Settings } from '../shared/settings';

applyI18n();
applyTheme();
type Field = HTMLInputElement | HTMLElement;
const fields = Array.from(document.querySelectorAll<Field>('[data-key]'));
const savedEl = document.getElementById('saved')!;
let timer = 0;

const isGroup = (el: Field) => el.classList.contains('seg') || el.classList.contains('choice-cards');
const keyOf = (el: Field) => el.dataset.key as keyof Settings;

function syncOutput(el: Field) {
  const out = el.parentElement?.querySelector('output');
  if (out && el instanceof HTMLInputElement) out.textContent = Math.round(Number(el.value) * 100) + '%';
}

function paint(s: Settings) {
  for (const el of fields) {
    const v = s[keyOf(el)];
    if (isGroup(el)) {
      el.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === String(v))));
    } else if (el instanceof HTMLInputElement) {
      if (el.type === 'checkbox') el.checked = !!v; else el.value = String(v);
      syncOutput(el);
    }
  }
}

function read(el: HTMLInputElement): unknown {
  const def = (DEFAULTS as any)[el.dataset.key!];
  if (el.type === 'checkbox') return el.checked;
  if (el.type === 'number') {
    const n = Number(el.value);
    const min = el.min !== '' ? Number(el.min) : 0, max = el.max !== '' ? Number(el.max) : 5000;
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : def;
  }
  if (el.type === 'range') return Number.isFinite(Number(el.value)) ? Number(el.value) : def;
  return el.value.trim() || def;
}

function flash() {
  savedEl.hidden = false;
  clearTimeout(timer);
  timer = window.setTimeout(() => { savedEl.hidden = true; }, 1400);
}

async function save(patch: Partial<Settings>) {
  await setSettings(patch);
  flash();
}

for (const el of fields) {
  if (isGroup(el)) {
    el.addEventListener('click', async (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      await save({ [keyOf(el)]: b.dataset.value } as Partial<Settings>);
    });
  } else if (el instanceof HTMLInputElement) {
    el.addEventListener('input', () => syncOutput(el));
    el.addEventListener('change', () => save({ [keyOf(el)]: read(el) } as Partial<Settings>));
  }
}

document.getElementById('reset')!.onclick = async () => {
  await resetSettings();
  paint(await getSettings());
  flash();
};
document.getElementById('shortcuts-link')!.onclick = () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });

async function showShortcuts() {
  const ul = document.getElementById('shortcuts')!;
  ul.replaceChildren();
  for (const c of await chrome.commands.getAll()) {
    if (!c.name || c.name.startsWith('_')) continue;
    const li = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = c.description ?? c.name;
    const keys = document.createElement('span');
    if (c.shortcut) {
      keys.className = 'keys';
      for (const part of c.shortcut.split('+')) {
        const k = document.createElement('kbd');
        k.textContent = part;
        keys.appendChild(k);
      }
    } else {
      keys.className = 'kbd-none';
      keys.textContent = t('oShortcutNone');
    }
    li.append(label, keys);
    ul.appendChild(li);
  }
}

getSettings().then(paint);
showShortcuts();
