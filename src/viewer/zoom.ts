export type ZoomMode = 'fit' | number;

/** Управляет шириной изображения: «По ширине» или явный масштаб (1 = один px устройства на один px экрана). */
export class Zoom {
  mode: ZoomMode = 'fit';
  constructor(private img: HTMLImageElement, private stage: HTMLElement, private label: HTMLElement, private onChange: () => void) {
    new ResizeObserver(() => { if (this.mode === 'fit') this.apply(); }).observe(stage);
    stage.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      this.step(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY);
    }, { passive: false });
  }

  get scale(): number {
    return this.img.naturalWidth ? this.img.clientWidth / (this.img.naturalWidth / window.devicePixelRatio) : 1;
  }

  fit() { this.mode = 'fit'; this.apply(); }
  actual() { this.mode = 1; this.apply(); }

  step(factor: number, cx?: number, cy?: number) {
    const cur = this.scale;
    const next = Math.min(8, Math.max(0.05, cur * factor));
    const r = this.stage.getBoundingClientRect();
    const px = (cx ?? r.left + r.width / 2) - r.left + this.stage.scrollLeft;
    const py = (cy ?? r.top + r.height / 2) - r.top + this.stage.scrollTop;
    const k = next / cur;
    this.mode = next;
    this.apply();
    this.stage.scrollLeft = px * k - ((cx ?? r.left + r.width / 2) - r.left);
    this.stage.scrollTop = py * k - ((cy ?? r.top + r.height / 2) - r.top);
  }

  apply() {
    if (!this.img.naturalWidth) return;
    const natural = this.img.naturalWidth / window.devicePixelRatio;
    const avail = this.stage.clientWidth - 32;
    const w = this.mode === 'fit' ? Math.min(avail, natural * 8) : natural * this.mode;
    this.img.style.width = Math.max(1, w) + 'px';
    this.label.textContent = Math.round((w / natural) * 100) + '%';
    this.onChange();
  }
}
