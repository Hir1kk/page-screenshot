export interface Rect { x: number; y: number; w: number; h: number }

/** Рамка обрезки. Координаты хранятся в пикселях исходного изображения, отображаются в процентах, поэтому масштаб не влияет. */
export class CropTool {
  rect: Rect | null = null;          // применённая обрезка
  private draft: Rect = { x: 0, y: 0, w: 0, h: 0 };
  active = false;
  /** Вызывается при каждом изменении черновой рамки (для подсказки и состояния кнопки «Применить»). */
  onDraft: (() => void) | null = null;
  private el: HTMLElement;
  private sizeEl: HTMLElement;

  constructor(private layer: HTMLElement, private img: HTMLImageElement, private onChange: () => void) {
    this.el = layer.querySelector('.crop-rect')!;
    this.sizeEl = layer.querySelector('.crop-size')!;
    layer.addEventListener('pointerdown', (e) => this.down(e));
  }

  get nw() { return this.img.naturalWidth; }
  get nh() { return this.img.naturalHeight; }

  start() {
    this.active = true;
    // Стартовой области нет: пользователь сам выделяет нужную (если обрезка уже применялась — показываем её для правки)
    this.draft = this.rect ? { ...this.rect } : { x: 0, y: 0, w: 0, h: 0 };
    this.layer.classList.remove('applied');
    this.layer.hidden = false;
    this.render();
  }

  /** Есть ли выделенная область достаточного размера. */
  get hasDraft() { return this.draft.w >= 8 && this.draft.h >= 8; }

  apply() {
    if (!this.hasDraft) { this.cancel(); return; }
    this.active = false;
    this.rect = { ...this.draft };
    this.refreshApplied();
    this.onChange();
  }

  cancel() {
    this.active = false;
    this.refreshApplied();
  }

  reset() {
    this.active = false;
    this.rect = null;
    this.layer.hidden = true;
    this.onChange();
  }

  /** Вызывать при смене части/изображения. */
  clear() { this.active = false; this.rect = null; this.layer.hidden = true; }

  refreshApplied() {
    if (!this.rect) { this.layer.hidden = true; return; }
    this.draft = { ...this.rect };
    this.layer.classList.add('applied');
    this.layer.hidden = false;
    this.render();
  }

  private render() {
    const d = this.draft;
    const s = this.el.style;
    s.left = (d.x / this.nw) * 100 + '%';
    s.top = (d.y / this.nh) * 100 + '%';
    s.width = (d.w / this.nw) * 100 + '%';
    s.height = (d.h / this.nh) * 100 + '%';
    this.el.hidden = !this.hasDraft && !(this.draft.w > 0 && this.draft.h > 0);
    this.sizeEl.textContent = `${Math.round(d.w)} × ${Math.round(d.h)} px`;
    this.onDraft?.();
  }

  private down(e: PointerEvent) {
    if (!this.active) return;
    e.preventDefault();
    const handle = (e.target as HTMLElement).dataset?.h || '';
    const k = this.nw / this.img.clientWidth;                // исходные px на один CSS px
    const lb = this.layer.getBoundingClientRect();
    const toImg = (ev: PointerEvent) => ({ x: (ev.clientX - lb.left) * k, y: (ev.clientY - lb.top) * k });
    const start = toImg(e);
    const orig = { ...this.draft };
    const inside = (e.target as HTMLElement).closest('.crop-rect') !== null;
    const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
    const MIN = 8;

    let mode: 'new' | 'move' | 'resize' = handle ? 'resize' : inside ? 'move' : 'new';
    if (mode === 'new') this.draft = { x: clamp(start.x, 0, this.nw), y: clamp(start.y, 0, this.nh), w: 0, h: 0 };

    const move = (ev: PointerEvent) => {
      const p = toImg(ev);
      const dx = p.x - start.x, dy = p.y - start.y;
      if (mode === 'new') {
        const x2 = clamp(p.x, 0, this.nw), y2 = clamp(p.y, 0, this.nh);
        const x1 = clamp(start.x, 0, this.nw), y1 = clamp(start.y, 0, this.nh);
        this.draft = { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
      } else if (mode === 'move') {
        this.draft = { ...orig, x: clamp(orig.x + dx, 0, this.nw - orig.w), y: clamp(orig.y + dy, 0, this.nh - orig.h) };
      } else {
        let l = orig.x, t = orig.y, r = orig.x + orig.w, b = orig.y + orig.h;
        if (handle.includes('w')) l = clamp(orig.x + dx, 0, r - MIN);
        if (handle.includes('e')) r = clamp(r + dx, l + MIN, this.nw);
        if (handle.includes('n')) t = clamp(orig.y + dy, 0, b - MIN);
        if (handle.includes('s')) b = clamp(b + dy, t + MIN, this.nh);
        this.draft = { x: l, y: t, w: r - l, h: b - t };
      }
      this.render();
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (this.draft.w < MIN || this.draft.h < MIN) this.draft = { ...orig };
      this.render();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  /** Текущая рамка (во время правки) либо применённая обрезка — в целых px. */
  get draftRect(): Rect { const d = this.draft; return { x: Math.round(d.x), y: Math.round(d.y), w: Math.round(d.w), h: Math.round(d.h) }; }
}
