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
    w.__ps = { y: de.scrollTop, x: de.scrollLeft, hidden: [] as [HTMLElement, string][] };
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
  if (!w.__ps) w.__ps = { y: 0, x: 0, hidden: [] };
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

export function scrollStep(y: number): Promise<number> {
  const inner = document.querySelector('[data-ps-scroller]') as HTMLElement | null;
  const el = inner || document.scrollingElement || document.documentElement;
  el.scrollTop = y;
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => resolve(el.scrollTop), 60)));
  });
}

export function hideFixed(): number {
  const w = window as any;
  if (!w.__ps) w.__ps = { y: 0, x: 0, hidden: [] };
  let n = 0;
  document.querySelectorAll('body *').forEach((node) => {
    const el = node as HTMLElement;
    if (el.id === '__ps_overlay') return;
    const pos = getComputedStyle(el).position;
    if (pos === 'fixed' || pos === 'sticky') {
      w.__ps.hidden.push([el, el.style.visibility]);
      el.style.setProperty('visibility', 'hidden', 'important');
      n++;
    }
  });
  return n;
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
    for (const [el, v] of s.hidden as [HTMLElement, string][]) {
      if (v) el.style.visibility = v; else el.style.removeProperty('visibility');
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
