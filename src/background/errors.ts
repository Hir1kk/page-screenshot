import { t } from '../shared/i18n';

export class CaptureError extends Error {}

const RESTRICTED = /^(chrome|edge|about|devtools|chrome-extension|chrome-search|chrome-untrusted|view-source|brave|opera|vivaldi):/i;

export function isRestricted(url: string | undefined): boolean {
  if (!url) return false; // url скрыт без activeTab — пробуем снять, ошибку покажет сама съёмка
  if (RESTRICTED.test(url)) return true;
  if (/^https:\/\/(chrome\.google\.com\/webstore|chromewebstore\.google\.com)/i.test(url)) return true;
  return false;
}

export async function setBadge(tabId: number | undefined, text: string, color = '#3b82f6') {
  try {
    await chrome.action.setBadgeBackgroundColor({ color, tabId });
    await chrome.action.setBadgeText({ text, tabId });
  } catch { /* вкладка могла закрыться */ }
}

export async function reportError(tabId: number | undefined, message: string) {
  await setBadge(tabId, '!', '#dc2626');
  setTimeout(() => setBadge(tabId, ''), 6000);
  chrome.notifications.create({
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/128.png'),
    title: t('notifTitle'),
    message,
  });
}
