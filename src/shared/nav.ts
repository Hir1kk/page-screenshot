/** Открывает страницу расширения сразу справа от вкладки, где было совершено действие. */
export async function openExtPage(path: string, from?: chrome.tabs.Tab): Promise<void> {
  const url = chrome.runtime.getURL(path);
  const cur = from?.id != null ? from : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  await chrome.tabs.create(cur?.id != null
    ? { url, windowId: cur.windowId, index: cur.index + 1, openerTabId: cur.id }
    : { url });
}

export const openHistory = (from?: chrome.tabs.Tab) => openExtPage('src/history/history.html', from);
export const openSettings = (from?: chrome.tabs.Tab) => openExtPage('src/options/options.html', from);
