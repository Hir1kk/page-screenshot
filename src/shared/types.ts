export type CaptureMode = 'full' | 'visible';
export type CaptureMethod = 'cdp' | 'stitch';
export type Format = 'png' | 'jpeg' | 'webp' | 'pdf';

export interface CaptureResult {
  parts: Blob[];            // PNG-части сверху вниз
  partHeights: number[];    // высота каждой части в px устройства
  widthPx: number;          // ширина в px устройства
  cssWidth: number;
  cssHeight: number;
  dpr: number;
  warnings: string[];       // ключи i18n
}

export interface CaptureRecord extends CaptureResult {
  id: string;
  createdAt: number;
  title: string;
  url: string;
  mode: CaptureMode;
  method: CaptureMethod;
  thumb?: Blob;             // миниатюра для истории
}
