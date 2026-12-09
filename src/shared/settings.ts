import type { CaptureMethod, CaptureMode, Format } from './types';

export interface Settings {
  captureMethod: CaptureMethod;
  defaultMode: CaptureMode;
  defaultFormat: Format;
  jpegQuality: number;
  webpQuality: number;
  pdfLayout: 'a4' | 'single';
  saveAs: boolean;
  filenameTemplate: string;
  autoCopy: boolean;
  autoSave: boolean;
  hideScrollbars: boolean;
  hideStickyOnScroll: boolean;
  preScrollLazyLoad: boolean;
  captureDelayMs: number;
  theme: 'system' | 'light' | 'dark';
  historyLimit: number;     // 0 — не хранить историю
}

export const DEFAULTS: Settings = {
  captureMethod: 'stitch',
  defaultMode: 'full',
  defaultFormat: 'png',
  jpegQuality: 0.92,
  webpQuality: 0.92,
  pdfLayout: 'a4',
  saveAs: false,
  filenameTemplate: '{title}_{date}_{time}',
  autoCopy: false,
  autoSave: false,
  hideScrollbars: true,
  hideStickyOnScroll: true,
  preScrollLazyLoad: true,
  captureDelayMs: 300,
  theme: 'system',
  historyLimit: 100,
};

export async function getSettings(): Promise<Settings> {
  const stored = await chrome.storage.sync.get(null);
  return { ...DEFAULTS, ...stored } as Settings;
}

export async function setSettings(patch: Partial<Settings>): Promise<void> {
  await chrome.storage.sync.set(patch);
}

export async function resetSettings(): Promise<void> {
  await chrome.storage.sync.clear();
}
