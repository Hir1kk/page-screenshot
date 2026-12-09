// Функции из этого файла сериализуются и выполняются ВНУТРИ страницы
// (chrome.scripting.executeScript или Runtime.evaluate). Они должны быть
// полностью самодостаточными: никаких ссылок на внешние импорты и переменные.

export interface ProbeInfo {
  inner: boolean;           // прокручивается внутренний контейнер, а не документ
  scrollHeight: number;
  innerWidth: number;
  innerHeight: number;
  dpr: number;
  scrollY: number;
  rect: { x: number; y: number; w: number; h: number }; // область контейнера в CSS px вьюпорта
}

export interface PrepareOpts { hideScrollbars: boolean; overlay: boolean }

export function probe(): ProbeInfo {
  const de = document.scrollingElement || document.documentElement;
  const base = { innerWidth: window.innerWidth, innerHeight: window.innerHeight, dpr: window.devicePixelRatio };
  const docInfo: ProbeInfo = {
    inner: false, scrollHeight: de.scrollHeight, ...base, scrollY: de.scrollTop,
    rect: { x: 0, y: 0, w: base.innerWidth, h: base.innerHeight },
  };
  document.querySelectorAll('[data-ps-scroller]').forEach((e) => e.removeAttribute('data-ps-scroller'));
  if (de.scrollHeight > window.innerHeight + 2) return docInfo;

  let best: Element | null = null;
  let bestScore = 0;
  const all = document.body ? document.body.querySelectorAll('*') : [];
  for (const el of Array.from(all)) {
    const h = el as HTMLElement;
    if (h.scrollHeight <= h.clientHeight + 2) continue;
    const oy = getComputedStyle(h).overflowY;
    if (oy !== 'auto' && oy !== 'scroll' && oy !== 'overlay') continue;
    const r = h.getBoundingClientRect();
    if (r.width * r.height < base.innerWidth * base.innerHeight * 0.4) continue;
    const score = h.scrollHeight - h.clientHeight;
    if (score > bestScore) { best = h; bestScore = score; }
  }
  if (!best) return docInfo;
  best.setAttribute('data-ps-scroller', '1');
  const r = best.getBoundingClientRect();
  return {
    inner: true, scrollHeight: (best as HTMLElement).scrollHeight, ...base,
    scrollY: (best as HTMLElement).scrollTop,
    rect: { x: Math.max(0, r.left), y: Math.max(0, r.top), w: Math.min(r.width, base.innerWidth), h: Math.min(r.height, base.innerHeight) },
  };
}

export function prepare(opts: PrepareOpts): void {
  const w = window as any;
  if (!w.__ps) {
    const de = document.scrollingElement || document.documentElement;
    w.__ps = { y: de.scrollTop, x: de.scrollLeft };
  }
  document.getElementById('__ps_style')?.remove();
  const st = document.createElement('style');
  st.id = '__ps_style';
  st.textContent =
    '*{scroll-behavior:auto !important;caret-color:transparent !important}' +
    (opts.hideScrollbars ? '::-webkit-scrollbar{display:none !important}html,body,*{scrollbar-width:none !important}' : '');
  document.documentElement.appendChild(st);
  if (opts.overlay && !document.getElementById('__ps_overlay')) {
    const ov = document.createElement('div');
    ov.id = '__ps_overlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:transparent;pointer-events:auto;cursor:default';
    document.documentElement.appendChild(ov);
  }
  const ae = document.activeElement as HTMLElement | null;
  if (ae && ae !== document.body && typeof ae.blur === 'function') ae.blur();
}

/** Снимает ограничения высоты у контейнера и всех его предков, чтобы страница росла по контенту. */
export function expandInner(): void {
  const w = window as any;
  const sc = document.querySelector('[data-ps-scroller]') as HTMLElement | null;
  if (!sc) return;
  if (!w.__ps) w.__ps = { y: 0, x: 0 };
  w.__ps.scroller = sc;
  w.__ps.innerTop = sc.scrollTop;
  w.__ps.changed = [];
  let el: HTMLElement | null = sc;
  while (el) {
    w.__ps.changed.push([el, el.getAttribute('style')]);
    el.style.setProperty('height', 'auto', 'important');
    el.style.setProperty('max-height', 'none', 'important');
    el.style.setProperty('overflow', 'visible', 'important');
    el = el.parentElement;
  }
}

export function undoExpand(): void {
  const w = window as any;
  const s = w.__ps;
  if (!s || !s.changed) return;
  for (const [el, st] of s.changed as [HTMLElement, string | null][]) {
    if (st === null) el.removeAttribute('style'); else el.setAttribute('style', st);
  }
  s.changed = null;
  if (s.scroller) { s.scroller.setAttribute('data-ps-scroller', '1'); s.scroller.scrollTop = s.innerTop; }
}

/**
 * Как обращаться с закреплёнными элементами в кадре склейки:
 * none — ничего не трогать; first — видна шапка (прижатое к верху), скрыто прижатое к низу;
 * middle — скрыто всё закреплённое; last — видно прижатое к низу, скрыта шапка.
 */
export type FixedPhase = 'none' | 'first' | 'middle' | 'last';

/**
 * Прокручивает страницу (или внутренний контейнер) к y и готовит кадр склейки.
 * Закреплённые элементы ищутся заново в каждом кадре: многие сайты (Steam, «появляющиеся» шапки)
 * делают элемент fixed скриптом только после прокрутки, и разовая проверка их пропускает.
 * - sticky становится обычным (relative без смещения) и попадает в снимок один раз, на своём месте;
 * - фон с background-attachment: fixed переводится в scroll, чтобы не повторяться в каждом кадре;
 * - fixed скрывается по фазе; полноэкранные подложки и fixed внутри трансформированных
 *   контейнеров (они ведут себя как обычные) не трогаются.
 * Возвращает фактическую позицию прокрутки.
 */
export function frameAt(y: number, phase: FixedPhase): Promise<number> {
  const w = window as any;
  if (!w.__ps) w.__ps = { y: 0, x: 0 };
  const inner = document.querySelector('[data-ps-scroller]') as HTMLElement | null;
  const sc = inner || document.scrollingElement || document.documentElement;
  const settle = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60))));
  const tmp: Map<HTMLElement, Map<string, [string, string]>> = w.__ps.tmp || (w.__ps.tmp = new Map());
  const set = (el: HTMLElement, prop: string, val: string) => {
    let m = tmp.get(el);
    if (!m) { m = new Map(); tmp.set(el, m); }
    if (!m.has(prop)) m.set(prop, [el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)]);
    el.style.setProperty(prop, val, 'important');
  };
  const unset = (el: HTMLElement, prop: string) => {
    const o = tmp.get(el)?.get(prop);
    if (!o) return;
    if (o[0]) el.style.setProperty(prop, o[0], o[1]); else el.style.removeProperty(prop);
    tmp.get(el)!.delete(prop);
  };
  // fixed внутри transform/filter/contain позиционируется относительно предка, а не экрана.
  const contained = (el: HTMLElement) => {
    for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.transform !== 'none' || s.filter !== 'none' || s.perspective !== 'none' ||
        /paint|layout|strict|content/.test(s.contain) || /transform|filter|perspective/.test(s.willChange)) return true;
    }
    return false;
  };

  sc.scrollTop = y;
  return settle().then(() => {
    // Сайт мог сам сдвинуть прокрутку, когда его скрипт закрепил элемент (так делает Steam): возвращаем на место.
    if (Math.abs(sc.scrollTop - y) > 1) { sc.scrollTop = y; return settle(); }
  }).then(() => {
    if (phase === 'none') return sc.scrollTop;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const walk = (root: Document | ShadowRoot) => {
      root.querySelectorAll('*').forEach((node) => {
        const el = node as HTMLElement;
        if (el.shadowRoot) walk(el.shadowRoot);
        if (el.id === '__ps_overlay' || !el.style) return;
        const cs = getComputedStyle(el);
        if (cs.backgroundAttachment.includes('fixed')) set(el, 'background-attachment', 'scroll');
        const pos = cs.position;
        if (pos === 'sticky' || pos === '-webkit-sticky') {
          set(el, 'position', 'relative');
          for (const p of ['top', 'bottom', 'left', 'right']) set(el, p, 'auto');
          return;
        }
        if (pos !== 'fixed') return;
        const r = el.getBoundingClientRect();
        if (r.width * r.height >= vw * vh * 0.85 || contained(el)) return;
        const bottom = r.top + r.height / 2 > vh / 2;
        const hide = phase === 'middle' || (phase === 'first' && bottom) || (phase === 'last' && !bottom);
        if (hide) { set(el, 'visibility', 'hidden'); set(el, 'opacity', '0'); }
        else { unset(el, 'visibility'); unset(el, 'opacity'); }
      });
    };
    walk(document);
    return settle().then(() => sc.scrollTop);
  });
}

/** Есть ли на странице отложенно загружаемые изображения/фреймы (иначе пролистывание не нужно). */
export function hasLazyContent(): boolean {
  const sel = 'img[loading="lazy"],iframe[loading="lazy"],img[data-src],img[data-lazy-src],img[data-original],img[data-srcset],img.lazyload,img.lazy,[data-bg],[data-background-image],picture source[data-srcset]';
  const nodes = document.querySelectorAll(sel);
  for (const n of Array.from(nodes)) {
    if (n instanceof HTMLImageElement && n.complete && n.naturalWidth > 0) continue;
    return true;
  }
  return false;
}

/** Быстро пролистывает страницу сверху вниз (шаг — высота экрана), затем возвращает позицию. */
export function lazyScroll(): Promise<void> {
  return new Promise((resolve) => {
    const inner = document.querySelector('[data-ps-scroller]') as HTMLElement | null;
    const el = inner || document.scrollingElement || document.documentElement;
    const start = el.scrollTop;
    const step = Math.max(200, window.innerHeight);
    let y = 0;
    const tick = () => {
      el.scrollTop = y;
      if (y + el.clientHeight >= el.scrollHeight - 2 || y > 400000) {
        setTimeout(() => { el.scrollTop = start; requestAnimationFrame(() => setTimeout(resolve, 60)); }, 150);
        return;
      }
      y += step;
      setTimeout(tick, 45);
    };
    tick();
  });
}

export function restore(): void {
  const w = window as any;
  document.getElementById('__ps_style')?.remove();
  document.getElementById('__ps_overlay')?.remove();
  const s = w.__ps;
  if (s) {
    if (s.tmp) {
      for (const [el, m] of s.tmp as Map<HTMLElement, Map<string, [string, string]>>) {
        for (const [prop, [v, prio]] of m) { if (v) el.style.setProperty(prop, v, prio); else el.style.removeProperty(prop); }
      }
    }
    if (s.changed) {
      for (const [el, st] of s.changed as [HTMLElement, string | null][]) {
        if (st === null) el.removeAttribute('style'); else el.setAttribute('style', st);
      }
    }
    const inner = (s.scroller as HTMLElement | undefined) || (document.querySelector('[data-ps-scroller]') as HTMLElement | null);
    if (inner) inner.scrollTop = s.innerTop ?? s.y;
    else (document.scrollingElement || document.documentElement).scrollTop = s.y;
    delete w.__ps;
  }
  document.querySelectorAll('[data-ps-scroller]').forEach((e) => e.removeAttribute('data-ps-scroller'));
}

export function nextFrames(): Promise<void> {
  return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60))));
}
