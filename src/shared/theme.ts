import { getSettings, Settings } from './settings';

function set(theme: Settings['theme']) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}

/** Применяет тему из настроек (system | light | dark) и следит за её изменением. */
export function applyTheme(): void {
  getSettings().then((s) => set(s.theme)).catch(() => {});
  chrome.storage.onChanged.addListener((changes) => { if (changes.theme) set((changes.theme.newValue ?? 'system') as Settings['theme']); });
}
