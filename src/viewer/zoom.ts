/** whole — изображение целиком в окне, width — по ширине, число — явный масштаб. */
export type ZoomMode = 'whole' | 'width' | number;

/** Управляет размером изображения (масштаб 1 = один px устройства на один px экрана). */
export class Zoom {
  mode: ZoomMode = 0.5;   // при открытии скриншот показывается в 50%
  constructor(private img: HTMLImageElement, private stage: HTMLElement, private label: HTMLElement, private onChange: () => void) {
    new ResizeObserver(() => { if (typeof this.mode !== 'number') this.apply(); }).observe(stage);
    stage.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      this.step(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY);
    }, { passive: false });
  }

  get scale(): number {
    return this.img.naturalWidth ? this.img.clientWidth / (this.img.naturalWidth / window.devicePixelRatio) : 1;
  }

  whole() { this.mode = 'whole'; this.apply(); }
  fit() { this.mode = 'width'; this.apply(); }
  actual() { this.mode = 1; this.apply(); }

  step(factor: number, cx?: number, cy?: number) {
    const cur = this.scale;
    const next = Math.min(8, Math.max(0.01, cur * factor));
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
    const cs = getComputedStyle(this.stage);
    const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    let w: number;
    if (this.mode === 'width') {
      w = Math.min(this.stage.clientWidth - 32, natural * 8);
    } else if (this.mode === 'whole') {
      // Вписываем по обеим сторонам, но не увеличиваем сверх 100%.
      const availW = this.stage.clientWidth - padX;
      const availH = this.stage.clientHeight - padY;
      w = Math.min(natural, availW, availH * (this.img.naturalWidth / this.img.naturalHeight));
    } else {
      w = natural * this.mode;
    }
    this.img.style.width = Math.max(1, w) + 'px';
    this.label.textContent = Math.round((w / natural) * 100) + '%';
    if (this.mode === 'whole') { this.stage.scrollTop = 0; this.stage.scrollLeft = 0; }
    this.onChange();
  }
}
