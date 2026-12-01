/**
 * The audit's in-page runtime. Installed once per document (idempotent) by
 * `ensureRuntime(page)`; every measure function calls `window.__uiAudit.*`, so
 * the colour / geometry / accessible-name math is written ONCE.
 *
 * Nothing here changes the page: it reads computed styles and rects. The only
 * write is `data-audit-id` on interactive elements (how later calls find them).
 */

export interface AuditRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface PaintedBg {
  rgb: [number, number, number];
  /** an ancestor (or the element) paints a gradient / image under this element's text */
  image: string | null;
}

type El = Element;

export function installRuntime(): void {
  const w = window as unknown as { __uiAudit?: Record<string, unknown> };
  if (w.__uiAudit) return;

  const r2 = (n: number): number => Math.round(n * 100) / 100;

  const parseColor = (c: string): number[] | null => {
    if (!c || /^(color|oklch|oklab|lab|lch|color-mix)\(/.test(c.trim())) return null;
    const m = c.match(/[\d.]+/g);
    if (!m || m.length < 3) return null;
    return [Number(m[0]), Number(m[1]), Number(m[2]), m.length > 3 ? Number(m[3]) : 1];
  };

  const lum = (rgb: readonly number[]): number => {
    const f = (v: number): number => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
  };

  const contrast = (a: readonly number[], b: readonly number[]): number => {
    const la = lum(a);
    const lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };

  const over = (top: readonly number[], under: readonly number[]): [number, number, number] => [
    top[0] * top[3] + under[0] * (1 - top[3]),
    top[1] * top[3] + under[1] * (1 - top[3]),
    top[2] * top[3] + under[2] * (1 - top[3]),
  ];

  const css = (el: El, prop: string): string => getComputedStyle(el)[prop as unknown as keyof CSSStyleDeclaration] as unknown as string;
  const px = (v: string): number => (v.endsWith('px') ? parseFloat(v) : parseFloat(v) || 0);

  const classesOf = (el: El, n = 3): string =>
    [...el.classList].filter((c) => !c.startsWith('ng-') && !c.startsWith('p-c') && !c.startsWith('p-ripple') && c !== 'p-component').slice(0, n).join('.');
  const textOf = (el: El, n = 40): string => ((el as HTMLElement).innerText ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

  /** tag.class.class — how every measure names an element */
  const desc = (el: El | null): string => {
    if (!el) return '(none)';
    const tag = el.tagName.toLowerCase();
    const cls = classesOf(el, 2);
    const id = el.id ? `#${el.id}` : '';
    const a = el.getAttribute('data-audit-id');
    return `${tag}${id}${cls ? `.${cls}` : ''}${a ? `[${a}]` : ''}`;
  };

  let bgCache = new Map<El, PaintedBg>();
  let opCache = new Map<El, number>();
  const resetCaches = (): void => {
    bgCache = new Map();
    opCache = new Map();
  };

  /** what is really painted behind an element's own content (ancestors composited bottom-up over white) */
  const bgOf = (el: El): PaintedBg => {
    const hit = bgCache.get(el);
    if (hit) return hit;
    const cs = getComputedStyle(el);
    const c = parseColor(cs.backgroundColor);
    const under: PaintedBg = el.parentElement ? bgOf(el.parentElement) : { rgb: [255, 255, 255], image: null };
    let out: PaintedBg;
    if (!c || c[3] === 0) {
      out = under;
    } else {
      out = { rgb: over(c, under.rgb), image: c[3] < 1 ? under.image : null };
    }
    const image = cs.backgroundImage;
    if (image && image !== 'none') {
      out = { rgb: out.rgb, image: `${desc(el)}: ${image.slice(0, 48)}` };
    }
    bgCache.set(el, out);
    return out;
  };

  /** own painted background only (not inherited from ancestors) — for theme checks */
  const ownBg = (el: El): { rgb: [number, number, number]; a: number } | null => {
    const c = parseColor(getComputedStyle(el).backgroundColor);
    return c ? { rgb: [c[0], c[1], c[2]], a: c[3] } : null;
  };

  const opacityOf = (el: El): number => {
    const hit = opCache.get(el);
    if (hit !== undefined) return hit;
    const own = parseFloat(getComputedStyle(el).opacity);
    const out = own * (el.parentElement && el.parentElement !== document.documentElement ? opacityOf(el.parentElement) : 1);
    opCache.set(el, out);
    return out;
  };

  /** the part of the element that is really on the page: its rect cut by every clipping ancestor */
  const visibleRect = (el: El): AuditRect & { full: AuditRect; clipper: string | null } => {
    const r = el.getBoundingClientRect();
    let L = r.left;
    let T = r.top;
    let Rr = r.right;
    let B = r.bottom;
    let clipper: string | null = null;
    for (let p = (el as HTMLElement).parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const pr = p.getBoundingClientRect();
        if (Rr > pr.right + 0.5 || L < pr.left - 0.5 || B > pr.bottom + 0.5 || T < pr.top - 0.5) {
          clipper = `${desc(p)} (overflow ${cs.overflowX})`;
        }
        L = Math.max(L, pr.left);
        T = Math.max(T, pr.top);
        Rr = Math.min(Rr, pr.right);
        B = Math.min(B, pr.bottom);
      }
      // a transform / filter / will-change makes an ancestor a containing block, not a clipper — nothing to do
    }
    return { x: r2(L), y: r2(T), w: r2(Math.max(0, Rr - L)), h: r2(Math.max(0, B - T)), full: { x: r2(r.left), y: r2(r.top), w: r2(r.width), h: r2(r.height) }, clipper };
  };

  const shown = (el: El): boolean => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const cs = getComputedStyle(el);
    return cs.visibility === 'visible' && cs.display !== 'none' && cs.contentVisibility !== 'hidden';
  };

  const inOverlay = (el: El): El | null =>
    (el as Element).closest(
      '.p-dialog, .p-menu, .p-select-overlay, .p-multiselect-panel, .p-datepicker-panel, .p-tooltip, .row-actions-menu__panel, .table-filters__panel, .notification-bell__panel, .toast-host__item, .p-autocomplete-overlay, .p-popover, [role="dialog"], [role="menu"], [role="listbox"], [role="tooltip"], p-toast',
    );

  /** the nearest card-like box (for "a control must not leave its card") */
  const CARD = '.chart-card, .stat-tile, .form-section, .key-value-list, .ledger-card, .bento__widget, .empty-state, .error-state, .card-hero, .ledger-table, .page-header, .p-dialog-content, .card, .panel, .table-filters__panel, .notification-bell__panel, .row-actions-menu__panel, .p-menu, section';
  const cardOf = (el: El): El | null => (el as Element).closest(CARD);

  const nameOf = (el: El): string => {
    const e = el as HTMLElement;
    const aria = e.getAttribute('aria-label');
    if (aria && aria.trim()) return aria.trim().slice(0, 100);
    const lb = e.getAttribute('aria-labelledby');
    if (lb) {
      const t = lb
        .split(/\s+/)
        .map((id) => (document.getElementById(id)?.textContent ?? ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (t) return t.slice(0, 100);
    }
    const tag = e.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
      const lab = e.id ? document.querySelector(`label[for="${CSS.escape(e.id)}"]`) : e.closest('label');
      const lt = lab ? (lab.querySelector('.field__label, .table-filters__label') ?? lab) : null;
      const text = lt ? (lt.textContent ?? '').replace(/\s+/g, ' ').trim() : '';
      const ph = e.getAttribute('placeholder') ?? '';
      const title = e.getAttribute('title') ?? '';
      const value = tag === 'INPUT' && /submit|button/.test((e as HTMLInputElement).type) ? (e as HTMLInputElement).value : '';
      const ariaName = e.getAttribute('aria-label') ?? '';
      return (ariaName || text || ph || title || value || `${tag.toLowerCase()} ${(e as HTMLInputElement).type}`).slice(0, 100);
    }
    const title = e.getAttribute('title');
    const text = textOf(e, 100);
    const img = e.querySelector('img[alt]');
    return (text || (title ?? '') || (img ? img.getAttribute('alt') ?? '' : '') || '').slice(0, 100);
  };

  const interOf = (el: El): string | null => {
    const e = el as HTMLElement;
    const tag = e.tagName;
    const role = e.getAttribute('role');
    if (tag === 'A' && e.hasAttribute('href')) return e.getAttribute('aria-disabled') === 'true' || e.classList.contains('row-actions__btn--disabled') ? 'link:disabled' : 'link';
    if (tag === 'BUTTON') return e.disabled ? 'button:disabled' : 'button';
    if (tag === 'INPUT') return `input:${(e as HTMLInputElement).type}${e.disabled ? ':disabled' : ''}`;
    if (tag === 'SELECT' || tag === 'TEXTAREA') return `${tag.toLowerCase()}${e.disabled ? ':disabled' : ''}`;
    if (role && /^(button|link|tab|menuitem|option|checkbox|radio|switch|combobox|spinbutton|slider|treeitem)$/.test(role)) {
      return e.getAttribute('aria-disabled') === 'true' ? `${role}:disabled` : role;
    }
    if (e.hasAttribute('tabindex') && e.getAttribute('tabindex') !== '-1') return 'tabbable';
    if (e.isContentEditable) return 'editable';
    return null;
  };

  const INTERACTIVE = 'a[href], button, input, select, textarea, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="option"], [role="checkbox"], [role="radio"], [role="switch"], [role="combobox"], [role="spinbutton"], [tabindex]';

  const padOf = (cs: CSSStyleDeclaration): [number, number, number, number] => [px(cs.paddingTop), px(cs.paddingRight), px(cs.paddingBottom), px(cs.paddingLeft)];
  const borderOf = (cs: CSSStyleDeclaration): { w: [number, number, number, number]; colors: string[] } => ({
    w: [px(cs.borderTopWidth), px(cs.borderRightWidth), px(cs.borderBottomWidth), px(cs.borderLeftWidth)],
    colors: [cs.borderTopColor, cs.borderRightColor, cs.borderBottomColor, cs.borderLeftColor].map((c) => c.replace(/\s+/g, '')),
  });

  /** box-shadow list → spread radius and colour of each non-inset shadow (a focus halo) */
  const shadowsOf = (value: string): { spread: number; blur: number; color: string; inset: boolean }[] => {
    const out: { spread: number; blur: number; color: string; inset: boolean }[] = [];
    if (!value || value === 'none') return out;
    const parts = value.split(/,(?![^()]*\))/);
    for (const part of parts) {
      const inset = /\binset\b/.test(part);
      const color = (part.match(/rgba?\([^)]*\)|#[0-9a-f]+/i) ?? [''])[0].replace(/\s+/g, '');
      const lens = (part.replace(/rgba?\([^)]*\)|#[0-9a-f]+/i, '').match(/-?[\d.]+(px)?/g) ?? []).map((n) => px(n));
      out.push({ spread: lens[3] ?? 0, blur: lens[2] ?? 0, color, inset });
    }
    return out;
  };

  const radiusOf = (cs: CSSStyleDeclaration): string => cs.borderTopLeftRadius.replace(/\s+/g, ' ');

  /** everything needed to compare a control's box before / after hover, press, focus, click */
  const boxOf = (el: El): Record<string, unknown> => {
    const v = visibleRect(el);
    const cs = getComputedStyle(el);
    const bg = bgOf(el);
    const color = parseColor(cs.color);
    const outColor = color ? over(color, bg.rgb) : bg.rgb;
    const shadows = shadowsOf(cs.boxShadow);
    const outlineExtent = cs.outlineStyle !== 'none' ? Math.max(0, px(cs.outlineWidth) + Math.max(0, px(cs.outlineOffset))) : 0;
    const shadowExtent = Math.max(0, ...shadows.filter((s) => !s.inset).map((s) => s.spread + s.blur));
    const extent = Math.max(outlineExtent, shadowExtent);
    return {
      x: v.x,
      y: v.y,
      w: v.w,
      h: v.h,
      fw: v.full.w,
      fh: v.full.h,
      color: cs.color,
      fg: outColor.map((n) => Math.round(n)),
      bg: bg.rgb.map((n) => Math.round(n)),
      bgImage: bg.image,
      ratio: r2(contrast(outColor, bg.rgb)),
      fontSize: r2(px(cs.fontSize)),
      fontWeight: cs.fontWeight,
      radius: radiusOf(cs),
      pad: padOf(cs).map(r2),
      border: { w: borderOf(cs).w.map(r2), colors: borderOf(cs).colors },
      outline: { style: cs.outlineStyle, width: px(cs.outlineWidth), offset: px(cs.outlineOffset), color: cs.outlineColor.replace(/\s+/g, '') },
      boxShadow: cs.boxShadow === 'none' ? 'none' : cs.boxShadow,
      extent: r2(extent),
      paintedBox: { w: r2(v.full.w + 2 * extent), h: r2(v.full.h + 2 * extent) },
      transition: cs.transitionProperty === 'none' || cs.transitionDuration === '0s' ? 'none' : `${cs.transitionProperty} ${cs.transitionDuration}`,
      cursor: cs.cursor,
      opacity: r2(opacityOf(el)),
    };
  };

  const MIRROR = /[()[\]{}<>«»‹›"'“”‘’]/;
  /**
   * The bidi check (brief E2): inside Arabic text a number or Latin code must
   * read left-to-right as one unit. Every run of ASCII characters in a text
   * node is a token; its characters' x positions must increase from its first
   * to its last letter (brackets and quotes at a token's ends are mirrored by
   * the browser and are left out). A token that runs over two lines is skipped.
   */
  const bidiTokens = (node: Text): { token: string; xs: number[]; y: number }[] => {
    const text = node.data;
    if (!/[\x21-\x7E]/.test(text)) return [];
    const bad: { token: string; xs: number[]; y: number }[] = [];
    const parent = node.parentElement;
    if (!parent) return [];
    // a character's position: a one-character range
    const charRect = (i: number): DOMRect | null => {
      const range = document.createRange();
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const rects = range.getClientRects();
      return rects.length ? rects[0] : null;
    };
    const re = /[\x21-\x7E]+(?: [\x21-\x7E]+)*/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      let start = m.index;
      let end = m.index + m[0].length;
      while (start < end && MIRROR.test(text[start])) start++;
      while (end > start && MIRROR.test(text[end - 1])) end--;
      const token = text.slice(start, end);
      if (token.length < 2 || !/[A-Za-z0-9]/.test(token)) continue;
      const xs: number[] = [];
      let y: number | null = null;
      let multiLine = false;
      for (let i = start; i < end && !multiLine; i++) {
        const r = charRect(i);
        if (!r || r.width === 0) continue;
        if (y === null) y = r.top;
        else if (Math.abs(r.top - y) > 4) multiLine = true;
        xs.push(r2(r.left));
      }
      if (multiLine || xs.length < 2) continue;
      for (let i = 1; i < xs.length; i++) {
        if (xs[i] < xs[i - 1] - 0.6) {
          bad.push({ token, xs, y: y ?? 0 });
          break;
        }
      }
    }
    return bad;
  };

  let nextId = 1;
  w.__uiAudit = {
    r2,
    parseColor,
    lum,
    contrast,
    over,
    css,
    px,
    classesOf,
    textOf,
    desc,
    bgOf,
    ownBg,
    opacityOf,
    visibleRect,
    shown,
    inOverlay,
    cardOf,
    CARD,
    nameOf,
    interOf,
    INTERACTIVE,
    padOf,
    borderOf,
    shadowsOf,
    radiusOf,
    boxOf,
    bidiTokens,
    resetCaches,
    /**
     * Gives every interactive element an id. An element of the page content keeps the same id
     * after a reload whatever the shell does (measured: a sidebar branch that opens by itself
     * moved every id by four and a click on a status chip landed on the split button's menu):
     * ids 1…99999 are positions inside <main>, 100001… are the shell and overlays.
     */
    tag: (root: Element): number => {
      const mainEl = document.querySelector('main');
      const inside = mainEl ? [...mainEl.querySelectorAll(INTERACTIVE)] : [];
      const position = new Map<Element, number>();
      inside.forEach((el, i) => position.set(el, i + 1));
      [...document.querySelectorAll(INTERACTIVE)].filter((el) => !position.has(el)).forEach((el, i) => position.set(el, 100001 + i));
      let n = 0;
      for (const el of root.querySelectorAll(INTERACTIVE)) {
        if (!el.hasAttribute('data-audit-id')) {
          el.setAttribute('data-audit-id', String(position.get(el) ?? nextId++));
          n++;
        }
      }
      return n;
    },
    byId: (id: number): El | null => document.querySelector(`[data-audit-id="${id}"]`),
    /**
     * A CSS path that survives a reload: #id when the id is unique, else the element's place
     * among its same-tag siblings, up to <main> (or to a unique id).
     */
    pathOf: (el: Element): string => {
      const unique = (e: Element): boolean => !!e.id && document.querySelectorAll(`#${CSS.escape(e.id)}`).length === 1;
      if (unique(el)) return `#${CSS.escape(el.id)}`;
      const parts: string[] = [];
      for (let e: Element | null = el; e && e.tagName && e !== document.body; e = e.parentElement) {
        const tag = e.tagName.toLowerCase();
        if (tag === 'main') { parts.unshift('main'); break; }
        if (unique(e)) { parts.unshift(`#${CSS.escape(e.id)}`); break; }
        const parent = e.parentElement;
        let part = tag;
        if (!parent) { parts.unshift(part); break; }
        const same = [...parent.children].filter((c) => c.tagName === e.tagName);
        if (same.length > 1) part += `:nth-of-type(${same.indexOf(e) + 1})`;
        parts.unshift(part);
      }
      return parts.join(' > ');
    },
  };
}

export const rt = (): Record<string, (...args: unknown[]) => unknown> => (window as unknown as { __uiAudit: Record<string, (...args: unknown[]) => unknown> }).__uiAudit;
