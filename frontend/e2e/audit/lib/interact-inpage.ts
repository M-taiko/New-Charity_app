import type { Page } from '@playwright/test';
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

/**
 * Interaction measurements — the in-page half. Each function is self-contained
 * apart from the runtime and only reads; the Node half that drives the mouse
 * and the keyboard is in interact.ts.
 */

/**
 * Scroll a control into view; say where its centre is and what really sits on top of that point.
 * `target` is an id, or the whole enumerated target { id, path, el }: after a reload the element
 * that carries that id may be another one, so the element is checked against what it was
 * (tag + classes) and, when it is not, found again by its path and given its id back.
 */
export function prepTarget(target: number | { id?: number; path?: string; el?: string }): Any {
  const A = (window as Any).__uiAudit;
  A.resetCaches();
  const id = typeof target === 'number' ? target : target.id;
  const want = typeof target === 'object' ? String(target.el ?? '') : '';
  const wantTag = want.split(/[.#[]/)[0];
  const wantClasses = (want.match(/^[a-z0-9-]+((?:\.[\w-]+)*)/)?.[1] ?? '').split('.').filter(Boolean);
  const isTheOne = (cand: Element | null): cand is Element => !!cand && (!want || (cand.tagName.toLowerCase() === wantTag && wantClasses.every((c) => cand.classList.contains(c))));
  let el = isTheOne(A.byId(id as number)) ? (A.byId(id as number) as HTMLElement) : null;
  if (!el && typeof target === 'object' && target.path) {
    const found = document.querySelector(target.path);
    if (found && isTheOne(found)) {
      if (id !== undefined) found.setAttribute('data-audit-id', String(id));
      el = found as HTMLElement;
    }
  }
  if (!el && id !== undefined && id !== null) {
    A.tag(document);
    el = isTheOne(A.byId(id)) ? (A.byId(id) as HTMLElement) : null;
  }
  if (!el) return { ok: false, why: 'element gone' };
  el.scrollIntoView({ block: 'center', inline: 'nearest' });
  const v = A.visibleRect(el);
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cx = Math.min(vw - 2, Math.max(2, v.x + v.w / 2));
  const cy = Math.min(vh - 2, Math.max(2, v.y + v.h / 2));
  const hit = document.elementFromPoint(cx, cy) as Element | null;
  const self = !!hit && (hit === el || el.contains(hit));
  const ancestorHit = !!hit && !self && hit.contains(el);
  return { ok: v.w >= 3 && v.h >= 3, cx, cy, self, ancestorHit, hit: hit ? A.desc(hit) : null, pointerEvents: getComputedStyle(el).pointerEvents, vw, vh, scrollY: window.scrollY, clipped: v.clipper };
}

/** the active element and its focus ring, measured against the colours on both sides of the ring */
export function focusNow(): Any {
  const A = (window as Any).__uiAudit;
  A.resetCaches();
  const el = document.activeElement as Element | null;
  if (!el || el === document.body || el === document.documentElement) return { tag: 'body' };
  // a stop that was never tagged (something made focusable after enumeration) gets its id now
  if (!el.hasAttribute('data-audit-id')) el.setAttribute('data-audit-id', '0');
  const b = A.boxOf(el);
  const parent = el.parentElement;
  const outsideBg = parent ? A.bgOf(parent).rgb : [255, 255, 255];
  const cs = getComputedStyle(el);
  const outlineC = A.parseColor(cs.outlineColor);
  const shadows = A.shadowsOf(cs.boxShadow).filter((s: { inset: boolean }) => !s.inset);
  const hasOutline = !!outlineC && cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
  const ringC = hasOutline ? outlineC : shadows.length ? A.parseColor(shadows[0].color) : null;
  const ringVs = (bg: number[]): number | null => {
    if (!ringC) return null;
    return A.r2(A.contrast(A.over(ringC, bg), bg));
  };
  return {
    tag: el.tagName.toLowerCase(),
    id: el.getAttribute('data-audit-id') ? Number(el.getAttribute('data-audit-id')) : null,
    el: A.desc(el),
    name: A.nameOf(el),
    txt: A.textOf(el, 60),
    kind: A.interOf(el),
    role: el.getAttribute('role'),
    focusVisible: el.matches(':focus-visible'),
    within: (() => {
      const d = el.closest('[role="dialog"], .p-dialog');
      return d ? A.desc(d) : null;
    })(),
    x: b.x,
    y: b.y,
    w: b.w,
    h: b.h,
    outline: b.outline,
    boxShadow: b.boxShadow,
    extent: b.extent,
    bg: b.bg,
    fg: b.fg,
    textRatio: b.ratio,
    outsideBg: outsideBg.map((n: number) => Math.round(n)),
    ringVsOutside: ringVs(outsideBg),
    ringVsInside: ringVs(b.bg),
    inViewport: b.y >= -2 && b.y + b.h <= window.innerHeight + 2,
  };
}

/** the same controls, unfocused — to see what focus changed (a background or colour change is a ring too) */
export function unfocusBoxes(ids: number[]): Any[] {
  const A = (window as Any).__uiAudit;
  A.resetCaches();
  return ids.map((id) => {
    const el = A.byId(id) as HTMLElement | null;
    if (!el) return null;
    const b = A.boxOf(el);
    return { id, bg: b.bg, fg: b.fg, extent: b.extent };
  });
}

/** per-frame sampler for a theme switch: a frame where the attribute says one theme and the paint still says the other */
export function themeProbeInstall(): void {
  const w = window as unknown as { __themeProbe?: Any };
  if (w.__themeProbe) return;
  const A = (window as Any).__uiAudit;
  const SEL = ['body', '.topbar', '.sidebar', 'main', 'main .chart-card', 'main .stat-tile', 'main .ledger-table', 'main .page-header', 'main .form-section', 'main .card-hero', 'main .key-value-list', 'main .bento__widget', '.p-dialog', '.toast-host__item'];
  const pick = (): string[] =>
    SEL.map((s) => {
      const el = document.querySelector(s) as HTMLElement | null;
      if (!el || !el.offsetWidth) return '-';
      const c = A.parseColor(getComputedStyle(el).backgroundColor);
      const painted = A.bgOf(el).rgb;
      return `${s}:${c ? `${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${Math.round(c[3] * 100)}` : 't'}/${painted.map((n: number) => Math.round(n)).join(',')}`;
    });
  const frames: Any[] = [];
  const probe: Any = { frames, stop: false };
  w.__themeProbe = probe;
  const tick = (): void => {
    if (probe.stop) return;
    A.resetCaches();
    frames.push({ t: Math.round(performance.now()), theme: document.documentElement.getAttribute('data-theme'), paints: pick() });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export const themeProbeRead = (): Any => {
  const w = window as unknown as { __themeProbe?: Any };
  if (!w.__themeProbe) return null;
  w.__themeProbe.stop = true;
  return w.__themeProbe.frames;
};

/** what is painted right now — after a theme switch without a reload */
export function themePaintNow(): Any {
  const A = (window as Any).__uiAudit;
  A.resetCaches();
  const out: Any = { theme: document.documentElement.getAttribute('data-theme'), canvases: [], surfaces: [], lowContrast: [] };
  for (const c of document.querySelectorAll('canvas')) {
    if (!A.shown(c)) continue;
    const r = c.getBoundingClientRect();
    let stats = null;
    try {
      const ctx = c.getContext('2d');
      if (ctx && c.width && c.height) {
        const step = Math.max(1, Math.round(Math.sqrt((c.width * c.height) / 30000)));
        const data = ctx.getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        let sum = 0;
        let light = 0;
        let darkc = 0;
        let painted = 0;
        let total = 0;
        for (let y = 0; y < c.height; y += step) {
          for (let x = 0; x < c.width; x += step) {
            const i = (y * c.width + x) * 4;
            total++;
            if (data[i + 3] < 24) continue;
            painted++;
            const l = A.lum([data[i], data[i + 1], data[i + 2]]);
            sum += l;
            if (l > 0.6) light++;
            if (l < 0.15) darkc++;
            n++;
          }
        }
        stats = n ? { meanLum: A.r2(sum / n), lightFrac: A.r2(light / n), darkFrac: A.r2(darkc / n), paintedFrac: A.r2(painted / total), sampled: n } : { meanLum: null, paintedFrac: 0, sampled: 0 };
      }
    } catch {
      stats = null;
    }
    out.canvases.push({ w: A.r2(r.width), h: A.r2(r.height), el: A.desc(c.parentElement), owner: A.desc(c.closest('.chart-card, .bento__widget, .card, app-chart-card') ?? c), stats });
  }
  const seen = new Set<string>();
  for (const el of document.body.querySelectorAll('*')) {
    if (!A.shown(el) || A.opacityOf(el) < 0.02) continue;
    const own = A.ownBg(el);
    if (!own || own.a < 0.02) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    const key = A.desc(el);
    if (seen.has(key)) continue;
    seen.add(key);
    const under = el.parentElement ? A.bgOf(el.parentElement).rgb : [255, 255, 255];
    const painted = A.over([own.rgb[0], own.rgb[1], own.rgb[2], own.a], under);
    out.surfaces.push({ el: key, bg: painted.map((n: number) => Math.round(n)), lum: A.r2(A.lum(painted)), w: A.r2(r.width), h: A.r2(r.height) });
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node: Text | null;
  while ((node = walker.nextNode() as Text | null)) {
    const parent = node?.parentElement;
    if (!parent || !/\S/.test(node.data) || !A.shown(parent)) continue;
    const cs = getComputedStyle(parent);
    const bg = A.bgOf(parent).rgb;
    const c = A.parseColor(cs.color);
    if (!c) continue;
    const fg = A.over(c, bg);
    const ratio = A.contrast(fg, bg);
    const fsNow = parseFloat(cs.fontSize);
    if (ratio < 4.5) out.lowContrast.push({ t: node.data.replace(/\s+/g, ' ').trim().slice(0, 60), p: A.desc(parent), ratio: A.r2(ratio), large: fsNow >= 24 || (fsNow >= 18.66 && parseInt(cs.fontWeight, 10) >= 700), fg: fg.map((n: number) => Math.round(n)), bg: bg.map((n: number) => Math.round(n)) });
  }
  out.lowContrast = out.lowContrast.slice(0, 400);
  return out;
}
