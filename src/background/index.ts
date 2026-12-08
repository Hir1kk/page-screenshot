import { capture, currentProgress, isRunning, popupStartSuppressed, suppressPopupStart } from './capture';
import { getSettings } from '../shared/settings';
import { openHistory, openSettings } from '../shared/nav';
import { t } from '../shared/i18n';
import { pruneHistory } from '../shared/db';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'full', title: t('menuFull'), contexts: ['action'] });
    chrome.contextMenus.create({ id: 'visible', title: t('menuVisible'), contexts: ['action'] });
    chrome.contextMenus.create({ id: 'history', title: t('menuHistory'), contexts: ['action'] });
    chrome.contextMenus.create({ id: 'settings', title: t('menuSettings'), contexts: ['action'] });
  });
});

chrome.runtime.onStartup.addListener(() => { getSettings().then((s) => pruneHistory(s.historyLimit)).catch(() => {}); });

/** Запускает съёмку и показывает popup с прогрессом (если Chrome позволяет открыть его программно). */
function captureWithPopup(tab: chrome.tabs.Tab | undefined, mode: 'full' | 'visible') {
  if (!tab?.id) return;
  suppressPopupStart(tab.id);
  const p = capture(tab, mode);
  chrome.action.openPopup({ windowId: tab.windowId }).catch(() => { /* не критично: прогресс виден на значке */ });
  return p;
}

// Клик по иконке открывает popup; он сам просит запустить съёмку.
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== 'start' || typeof msg.tabId !== 'number') return;
  (async () => {
    const tabId: number = msg.tabId;
    if (isRunning(tabId) || popupStartSuppressed(tabId)) {
      sendResponse({ running: true, value: currentProgress(tabId) });
      return;
    }
    try {
      const tab = await chrome.tabs.get(tabId);
      const s = await getSettings();
      sendResponse({ running: true, value: 0.02 });
      await capture(tab, s.defaultMode);
    } catch {
      sendResponse({ running: false });
    }
  })();
  return true;
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'settings') openSettings(tab);
  else if (info.menuItemId === 'history') openHistory(tab);
  else if (info.menuItemId === 'full' || info.menuItemId === 'visible') captureWithPopup(tab, info.menuItemId);
});

chrome.commands.onCommand.addListener((cmd, tab) => {
  if (cmd === 'capture-full') captureWithPopup(tab, 'full');
  else if (cmd === 'capture-visible') captureWithPopup(tab, 'visible');
});
