/**
 * Raw measurements, taken IN THE PAGE. Every function is self-contained apart
 * from the runtime (`installRuntime`), and only REPORTS — the verdicts are
 * made by the analyzer, from the stored JSON, so thresholds can be tuned
 * without re-driving the browser.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export function measurePage(opts: { theme: 'light' | 'dark' }): Any {
  const A = (window as Any).__uiAudit;
  if (!A) throw new Error('audit runtime not installed');
  A.resetCaches();
  const { desc, shown, visibleRect, bgOf, ownBg, opacityOf, nameOf, interOf, inOverlay, cardOf, textOf, lum, contrast, over, parseColor, px, bidiTokens, padOf, borderOf, radiusOf } = A;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const htmlEl = document.documentElement;
  const body = document.body;
  const main = document.querySelector('main');
  const isRtl = getComputedStyle(htmlEl).direction === 'rtl';
  const r2 = A.r2;
  const round3 = (rgb: number[]): number[] => rgb.map((n) => Math.round(n));
  const out: Any = {};

  out.meta = {
    url: location.pathname + location.search,
    referrerPath: document.referrer ? new URL(document.referrer).pathname : null,
    title: document.title,
    lang: htmlEl.getAttribute('lang'),
    dir: isRtl ? 'rtl' : 'ltr',
    theme: htmlEl.getAttribute('data-theme'),
    vw,
    vh,
    dpr: window.devicePixelRatio,
    docW: htmlEl.scrollWidth,
    docH: htmlEl.scrollHeight,
    clientW: htmlEl.clientWidth,
    clientH: htmlEl.clientHeight,
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    htmlBg: getComputedStyle(htmlEl).backgroundColor,
    bodyBg: getComputedStyle(body).backgroundColor,
    fontsLoaded: document.fonts.status,
    activeAtMeasure: desc(document.activeElement),
  };

  // ── every visible element, once ───────────────────────────────────────────
  const all = body.querySelectorAll('*');
  const vis: Any[] = [];
  for (const el of all) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'template' || tag === 'head') continue;
    if (el.namespaceURI === 'http://www.w3.org/2000/svg' && tag !== 'svg') continue;
    if (!shown(el)) continue;
    const op = opacityOf(el);
    if (op < 0.02) continue;
    const cs = getComputedStyle(el);
    vis.push({ el, cs, op, tag });
  }

  const where = (el: Element): string => {
    if (el.closest('td, th')) return 'table';
    if (el.closest('button, a[href], [role="tab"], [role="menuitem"], [role="option"], .p-menu-item, .p-menu-item-link, label, .p-button, .field__label, .table-filters__label, p-toastitem, .toast-host__item, .topbar__crumb, .sidebar__link, .section-nav__link, .app-tabs__tab, .p-paginator, .empty-state, .error-state, .p-dialog-title, .p-dialog-footer')) return 'control';
    if (/^h[1-6]$/.test(el.tagName) || el.closest('.page-header__title, .chart-card__title, .form-section__title, .stat-tile__label, .card-title, .key-value-list dt, .sidebar__group-label')) return 'title';
    return 'content';
  };

  // ── text nodes: colour, contrast, bidi ────────────────────────────────────
  const texts: Any[] = [];
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const lowContrast: Any[] = [];
  let textChecked = 0;
  let node: Text | null;
  const bucket = (ratio: number): number => Math.floor(ratio * 2) / 2;
  const ratioHistogram: Record<string, number> = {};
  while ((node = walker.nextNode() as Text | null)) {
    const raw = node.data;
    if (!raw || !/\S/.test(raw)) continue;
    const parent = node.parentElement;
    if (!parent) continue;
    const ptag = parent.tagName.toLowerCase();
    if (ptag === 'script' || ptag === 'style' || ptag === 'option' || parent.namespaceURI === 'http://www.w3.org/2000/svg') continue;
    if (!shown(parent) || opacityOf(parent) < 0.02) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rr = range.getBoundingClientRect();
    if (rr.width === 0 || rr.height === 0) continue;
    const cs = getComputedStyle(parent);
    const bg = bgOf(parent);
    const color = parseColor(cs.color);
    if (!color) continue;
    const fg = over([color[0], color[1], color[2], color[3] * opacityOf(parent)], bg.rgb);
    const ratio = contrast(fg, bg.rgb);
    const fs = px(cs.fontSize);
    const fw = parseInt(cs.fontWeight, 10) || 400;
    const large = fs >= 24 || (fs >= 18.66 && fw >= 700);
    const disabled = !!parent.closest('[disabled], [aria-disabled="true"], .p-disabled, .row-actions__btn--disabled');
    const place = where(parent);
    const v = visibleRect(parent);
    const record: Any = {
      t: raw.replace(/\s+/g, ' ').trim().slice(0, 90),
      p: desc(parent),
      x: r2(rr.left),
      y: r2(rr.top),
      w: r2(rr.width),
      h: r2(rr.height),
      fg: round3(fg),
      bg: round3(bg.rgb),
      bgImage: bg.image,
      ratio: r2(ratio),
      fs: r2(fs),
      fw,
      place,
      disabled,
      ov: inOverlay(parent) ? desc(inOverlay(parent)) : null,
    };
    textChecked++;
    ratioHistogram[String(bucket(ratio))] = (ratioHistogram[String(bucket(ratio))] ?? 0) + 1;
    // every run of ASCII characters in Arabic text is checked for its order (E2)
    const hasAscii = /[A-Za-z0-9]/.test(raw);
    const bidi = hasAscii ? bidiTokens(node) : [];
    const need = large ? 3 : 4.5;
    if (ratio < need || bidi.length) {
      lowContrast.push({ ...record, large, need, bidi, ratioOk: ratio >= need });
    }
    // table text without Latin/digits is not sampled (it would only repeat the row text)
    if ((place !== 'table' || hasAscii) && texts.length < 1400) texts.push(record);
  }
  out.text = { checked: textChecked, lowContrast, ratioHistogram, samples: texts };

  // ── controls ──────────────────────────────────────────────────────────────
  const controls: Any[] = [];
  A.tag(document);
  for (const { el, cs, op } of vis) {
    const kind = interOf(el);
    if (!kind) continue;
    const v = visibleRect(el);
    if (v.full.w === 0 || v.full.h === 0) continue;
    const bg = bgOf(el);
    const color = parseColor(cs.color);
    const fg = color ? over([color[0], color[1], color[2], color[3] * op], bg.rgb) : bg.rgb;
    const classes = A.classesOf(el, 8).split('.').filter((c: string) => /^p-button|topbar__icon-btn|row-actions__btn|app-tabs__tab|sidebar__link|section-nav__link|p-inputtext|p-inputwrapper|stamp|agent-fab|user-chip|p-checkbox|p-radiobutton|ledger-table__checkbox|bottom-nav__item/.test(c));
    controls.push({
      id: el.getAttribute('data-audit-id') ? Number(el.getAttribute('data-audit-id')) : null,
      kind,
      name: nameOf(el),
      el: desc(el),
      x: v.x,
      y: v.y,
      w: v.w,
      h: v.h,
      fw: v.full.w,
      fh: v.full.h,
      clippedBy: v.clipper,
      inMain: !!el.closest('main'),
      ov: inOverlay(el) ? desc(inOverlay(el)) : null,
      fs: r2(px(cs.fontSize)),
      fontWeight: cs.fontWeight,
      fg: round3(fg),
      bg: round3(bg.rgb),
      bgImage: bg.image,
      ratio: r2(contrast(fg, bg.rgb)),
      radius: radiusOf(cs),
      pad: padOf(cs).map(r2),
      border: { w: borderOf(cs).w.map(r2), colors: borderOf(cs).colors },
      outline: { style: cs.outlineStyle, width: px(cs.outlineWidth), offset: px(cs.outlineOffset), color: cs.outlineColor.replace(/\s+/g, '') },
      boxShadow: cs.boxShadow === 'none' ? 'none' : cs.boxShadow.slice(0, 120),
      transition: cs.transitionProperty === 'none' || cs.transitionDuration === '0s' ? 'none' : `${cs.transitionProperty}:${cs.transitionDuration}`,
      cursor: cs.cursor,
      tabIndex: el.getAttribute('tabindex'),
      ariaExpanded: el.getAttribute('aria-expanded'),
      ariaPressed: el.getAttribute('aria-pressed'),
      ariaCurrent: el.getAttribute('aria-current'),
      title: el.getAttribute('title'),
      ariaLabel: el.getAttribute('aria-label'),
      placeholder: el.getAttribute('placeholder'),
      type: el.getAttribute('type'),
      href: el.getAttribute('href'),
      iconOnly: !/[^\s]/.test(textOf(el, 20)) && !!el.querySelector('svg'),
      txt: textOf(el, 60),
      sig: `${el.tagName.toLowerCase()}|${classes.join('.')}|${kind.split(':')[0]}`,
      cls3: [...el.classList].filter((c: string) => !/^(ng-|p-c|pc\d|u-[\w-]+$|p-component|p-ripple|pripple|p-disabled|p-focus|p-button-loading|p-button-icon-right|p-button-icon-only$)$/.test(c) && !/^app-tab-|^app-panel-/.test(c)).slice(0, 3).join('.'),
    });
  }
  A.tag(document);
  out.controls = controls;

  // ── icons (same role → same size) ─────────────────────────────────────────
  const icons: Any[] = [];
  for (const { el, cs } of vis) {
    if (el.tagName.toLowerCase() !== 'svg') continue;
    const r = el.getBoundingClientRect();
    const use = el.querySelector('use');
    const owner = el.closest('button, a[href], [role="button"], .stat-tile, .page-header__chip, .empty-state__chip, .stamp, .sidebar__link-tile, .topbar, .app-icon');
    // the role an icon plays = the nearest ancestor with a class of its own (app-icon / u-* wrappers are transparent)
    let roleEl: Element | null = el.parentElement;
    while (roleEl && roleEl !== document.body && (!roleEl.classList.length || [...roleEl.classList].every((c) => /^(app-icon|u-[\w-]+|ng-[\w-]+|p-[\w-]*icon[\w-]*|p-ripple|p-element|p-component|p-disabled|p-focus)$/.test(c)))) roleEl = roleEl.parentElement;
    icons.push({
      w: r2(r.width),
      h: r2(r.height),
      attrW: el.getAttribute('width'),
      href: (use?.getAttribute('href') ?? use?.getAttribute('xlink:href') ?? '').replace(/^.*#/, ''),
      parent: desc(el.parentElement),
      roleKey: roleEl ? `${roleEl.tagName.toLowerCase()}.${[...roleEl.classList].find((c) => !/^(p-ripple|p-element|p-component|p-disabled|p-focus|ng-.+)$/.test(c)) ?? roleEl.classList[0]}` : 'svg',
      roleEl: roleEl ? desc(roleEl) : desc(el.parentElement),
      owner: owner ? desc(owner) : desc(el.parentElement),
      ownerName: owner ? nameOf(owner) : '',
      color: cs.color,
      ariaHidden: el.getAttribute('aria-hidden'),
    });
  }
  out.icons = icons;

  // ── stamps (F4: a status is never colour alone) ───────────────────────────
  out.stamps = vis
    .filter(({ el }) => el.classList.contains('stamp'))
    .map(({ el, cs }) => {
      const own = ownBg(el);
      const under = el.parentElement ? bgOf(el.parentElement).rgb : [255, 255, 255];
      const color = parseColor(cs.color);
      const bg = own ? over([own.rgb[0], own.rgb[1], own.rgb[2], own.a], under) : under;
      const fg = color ? over(color, bg) : bg;
      const r = el.getBoundingClientRect();
      return {
        text: textOf(el, 40),
        cls: A.classesOf(el, 4),
        w: r2(r.width),
        h: r2(r.height),
        radius: radiusOf(cs),
        bg: round3(bg),
        fg: round3(fg),
        ratio: r2(contrast(fg, bg)),
        fs: r2(px(cs.fontSize)),
        icon: !!el.querySelector('svg'),
        lum: r2(lum(bg)),
        el: desc(el),
        ov: inOverlay(el) ? desc(inOverlay(el)) : null,
      };
    });

  // ── cards, tiles ──────────────────────────────────────────────────────────
  const CARD = A.CARD;
  out.cards = vis
    .filter(({ el }) => el.matches(CARD) && !el.matches('section:not([class])'))
    .map(({ el, cs }) => {
      const r = el.getBoundingClientRect();
      const own = ownBg(el);
      return {
        el: desc(el),
        w: r2(r.width),
        h: r2(r.height),
        x: r2(r.left),
        y: r2(r.top),
        pad: padOf(cs).map(r2),
        radius: radiusOf(cs),
        border: { w: borderOf(cs).w.map(r2), colors: borderOf(cs).colors },
        bg: round3(bgOf(el).rgb),
        ownBg: own ? { rgb: round3(own.rgb), a: r2(own.a) } : null,
        lum: r2(lum(bgOf(el).rgb)),
        overflowX: cs.overflowX,
        text: textOf(el, 30),
        ov: inOverlay(el) ? desc(inOverlay(el)) : null,
      };
    });
  out.tiles = vis
    .filter(({ el }) => el.matches('.stat-tile, app-chart-card .chart-card'))
    .map(({ el, cs }) => {
      const r = el.getBoundingClientRect();
      const value = el.querySelector('.stat-tile__value');
      return {
        cls: A.classesOf(el, 3),
        w: r2(r.width),
        h: r2(r.height),
        x: r2(r.left),
        y: r2(r.top),
        pad: padOf(cs).map(r2),
        radius: radiusOf(cs),
        label: textOf(el.querySelector('.stat-tile__label, .chart-card__title') ?? el, 40),
        value: value ? textOf(value, 30) : null,
        valueColor: value ? getComputedStyle(value).color : null,
        valueRatio: value ? (() => { const c = parseColor(getComputedStyle(value).color); const bg = bgOf(value); return c ? r2(contrast(over(c, bg.rgb), bg.rgb)) : null; })() : null,
        icon: (() => { const s = el.querySelector('.stat-tile__icon svg, .stat-tile__circle svg, .stat-tile__icon, .stat-tile__circle'); if (!s) return null; const sr = s.getBoundingClientRect(); return { w: r2(sr.width), h: r2(sr.height) }; })(),
        grid: el.parentElement ? A.classesOf(el.parentElement, 2) : null,
        canvas: !!el.querySelector('canvas'),
      };
    });

  // ── painted surfaces (F1: nothing painted in the other theme's colours) ───
  const surfaceSig = new Map<string, Any>();
  for (const { el, cs } of vis) {
    const own = ownBg(el);
    if (!own || own.a < 0.02) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) continue;
    const image = cs.backgroundImage;
    const under = el.parentElement ? bgOf(el.parentElement).rgb : [255, 255, 255];
    const painted = over([own.rgb[0], own.rgb[1], own.rgb[2], own.a], under);
    const key = `${desc(el)}|${painted.map(Math.round).join(',')}|${image !== 'none' ? 'img' : ''}`;
    const hit = surfaceSig.get(key);
    if (hit) {
      hit.n += 1;
      continue;
    }
    surfaceSig.set(key, { el: desc(el), n: 1, bg: round3(painted), a: r2(own.a), lum: r2(lum(painted)), w: r2(r.width), h: r2(r.height), image: image !== 'none' ? image.slice(0, 40) : null, ov: inOverlay(el) ? desc(inOverlay(el)) : null });
  }
  out.surfaces = [...surfaceSig.values()].slice(0, 900);

  // ── canvases: the pixels a chart really painted (a canvas does not repaint when the theme is switched) ─
  const canvasStats = (c: HTMLCanvasElement): Any => {
    try {
      const ctx = c.getContext('2d');
      if (!ctx || !c.width || !c.height) return null;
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
          const l = lum([data[i], data[i + 1], data[i + 2]]);
          sum += l;
          if (l > 0.6) light++;
          if (l < 0.15) darkc++;
          n++;
        }
      }
      return n ? { meanLum: r2(sum / n), lightFrac: r2(light / n), darkFrac: r2(darkc / n), paintedFrac: r2(painted / total), sampled: n } : { meanLum: null, paintedFrac: 0, sampled: 0 };
    } catch {
      return null;
    }
  };
  out.canvases = ([...document.querySelectorAll('canvas')] as HTMLCanvasElement[]).filter(shown).map((c) => {
    const r = c.getBoundingClientRect();
    return { w: r2(r.width), h: r2(r.height), bw: c.width, bh: c.height, el: desc(c.parentElement), owner: desc(c.closest('.chart-card, .bento__widget, .card, app-chart-card') ?? c), stats: canvasStats(c) };
  });

  // ── page structure (D1: blocks that start together) ───────────────────────
  const rectOf = (el: Element): Any => { const r = el.getBoundingClientRect(); return { x: r2(r.left), y: r2(r.top), w: r2(r.width), h: r2(r.height), start: r2(isRtl ? r.right : r.left), end: r2(isRtl ? r.left : r.right) }; };
  const blocks: Any[] = [];
  // the page host (main's one app-* child) is transparent: its children are the page's blocks
  const isWrapper = (el: Element, depth: number): boolean => {
    const tag = el.tagName.toLowerCase();
    if (tag === 'router-outlet' || tag === 'app-page-header') return false;
    const kids = [...el.children].filter((k) => shown(k) && getComputedStyle(k).position !== 'absolute' && getComputedStyle(k).position !== 'fixed');
    if (depth === 0 && el.parentElement === main && main && main.children.length === 1 && tag.includes('-')) return true;
    if (kids.length !== 1) return false;
    const own = ownBg(el);
    const r = el.getBoundingClientRect();
    const kr = kids[0].getBoundingClientRect();
    return !own?.a && Math.abs(kr.width - r.width) <= 1 && Math.abs(kr.height - r.height) <= 1;
  };
  const collect = (el: Element, depth: number): void => {
    for (const kid of el.children) {
      if (!shown(kid) || kid.tagName.toLowerCase() === 'router-outlet') continue;
      if (depth < 8 && isWrapper(kid, depth)) {
        collect(kid, depth + 1);
      } else {
        blocks.push({ el: desc(kid), ...rectOf(kid) });
      }
    }
  };
  if (main) collect(main, 0);
  out.mainBlocks = blocks;

  const header = document.querySelector('main app-page-header');
  out.header = header
    ? (() => {
        const title = header.querySelector('.page-header__title');
        const chip = header.querySelector('.page-header__chip');
        const tr = title ? title.getBoundingClientRect() : null;
        const textRange = title ? (() => { const range = document.createRange(); const tn = [...title.childNodes].find((n) => n.nodeType === 3 && /\S/.test(n.textContent ?? '')); if (tn) { range.selectNodeContents(tn); return range.getBoundingClientRect(); } return null; })() : null;
        return {
          rect: rectOf(header),
          title: title ? { text: textOf(title, 80), rect: tr ? { x: r2(tr.left), y: r2(tr.top), w: r2(tr.width), h: r2(tr.height) } : null, textRect: textRange ? { x: r2(textRange.left), y: r2(textRange.top), w: r2(textRange.width), h: r2(textRange.height), start: r2(isRtl ? textRange.right : textRange.left) } : null, fs: r2(px(getComputedStyle(title).fontSize)), fw: getComputedStyle(title).fontWeight } : null,
          chip: chip ? (() => { const cr = chip.getBoundingClientRect(); return { w: r2(cr.width), h: r2(cr.height), x: r2(cr.left), y: r2(cr.top) }; })() : null,
          subtitle: header.querySelector('.page-header__subtitle') ? { text: textOf(header.querySelector('.page-header__subtitle')!, 80), rect: rectOf(header.querySelector('.page-header__subtitle')!) } : null,
          actions: [...header.querySelectorAll('.page-header__actions .p-button, .page-header__actions a, .page-header__actions button')].filter((b) => shown(b) && !(b.parentElement && b.parentElement.closest('.p-button'))).map((b) => ({ name: nameOf(b), el: desc(b), ...rectOf(b), filled: (() => { const own = ownBg(b); return !!own && own.a > 0.5 && lum(own.rgb) !== 1; })(), bg: round3(bgOf(b).rgb), disabled: (b as HTMLButtonElement).disabled || b.getAttribute('aria-disabled') === 'true' })),
          meta: [...header.querySelectorAll('.page-header__meta > *')].filter(shown).map((m) => ({ el: desc(m), ...rectOf(m) })),
          mainTop: r2(main ? main.getBoundingClientRect().top : 0),
        };
      })()
    : null;

  out.stickyActions = [...document.querySelectorAll('.sticky-actions')].filter(shown).map((bar) => ({
    rect: rectOf(bar),
    buttons: [...bar.querySelectorAll('.p-button, a, button')].filter((b) => shown(b) && !(b.parentElement && b.parentElement.closest('.p-button'))).map((b) => ({ name: nameOf(b), ...rectOf(b) })),
  }));
  out.sectionNav = [...document.querySelectorAll('main .section-nav')].filter(shown).map((nav) => ({
    rect: rectOf(nav),
    links: [...nav.querySelectorAll('a')].filter(shown).map((a) => ({ text: textOf(a, 40), href: a.getAttribute('href'), active: a.classList.contains('section-nav__link--active'), ariaCurrent: a.getAttribute('aria-current'), ...rectOf(a) })),
  }));
  out.tabs = [...document.querySelectorAll('main .app-tabs, [role="tablist"]')].filter(shown).map((tabs) => ({
    el: desc(tabs),
    rect: rectOf(tabs),
    label: tabs.getAttribute('aria-label'),
    tabs: [...tabs.querySelectorAll('[role="tab"]')].filter(shown).map((t) => ({ text: textOf(t.querySelector('.app-tabs__label') ?? t, 40), badge: t.querySelector('.app-tabs__badge') ? textOf(t.querySelector('.app-tabs__badge')!, 12) : null, selected: t.getAttribute('aria-selected') === 'true', disabled: (t as HTMLButtonElement).disabled, ...rectOf(t) })),
  }));

  // ── forms (D4) ────────────────────────────────────────────────────────────
  const fieldControl = (field: Element): Element | null => field.querySelector('input:not([type="hidden"]), select, textarea, p-select, p-multiselect, p-datepicker, p-inputnumber, .p-inputwrapper, [role="combobox"]');
  out.forms = [...document.querySelectorAll('main form, main app-form-section, main .form')].filter((f) => f.tagName.toLowerCase() !== 'app-form-section' || !f.closest('form')).map((form) => {
    const fields = [...form.querySelectorAll('.field, app-field')].filter((f) => f.tagName.toLowerCase() !== 'app-field' || !f.closest('.field'));
    return {
      el: desc(form),
      rect: rectOf(form),
      sections: [...form.querySelectorAll('.form-section, app-form-section')].filter(shown).map((s) => ({ el: desc(s), title: textOf(s.querySelector('.form-section__title') ?? s, 40), ...rectOf(s), pad: padOf(getComputedStyle(s)).map(r2), grid: getComputedStyle(s.querySelector('.form-section__grid') ?? s).display })),
      fields: fields.filter(shown).map((f) => {
        const label = f.querySelector('.field__label, label');
        const control = fieldControl(f);
        const required = f.querySelector('.field__required');
        let labelText: Any = null;
        if (label) {
          const tn = [...label.childNodes].find((n) => n.nodeType === 3 && /\S/.test(n.textContent ?? ''));
          if (tn) {
            const range = document.createRange();
            range.selectNodeContents(tn);
            const lr = range.getBoundingClientRect();
            if (lr.width > 0) labelText = { x: r2(lr.left), y: r2(lr.top), w: r2(lr.width), h: r2(lr.height), start: r2(isRtl ? lr.right : lr.left), end: r2(isRtl ? lr.left : lr.right) };
          }
        }
        const hint = f.querySelector('.field__hint');
        const error = f.querySelector('.field__error');
        return {
          label: label ? textOf(label, 50) : null,
          labelRect: label ? rectOf(label) : null,
          required: !!required,
          requiredRect: required ? rectOf(required) : null,
          labelText,
          control: control ? { el: desc(control), kind: control.tagName.toLowerCase(), type: control.getAttribute('type'), ariaRequired: control.getAttribute('aria-required'), ...rectOf(control), disabled: (control as HTMLInputElement).disabled || control.getAttribute('aria-disabled') === 'true' } : null,
          hint: hint ? { text: textOf(hint, 60), rect: rectOf(hint) } : null,
          error: error ? { text: textOf(error, 80), rect: rectOf(error) } : null,
          invalid: f.classList.contains('field--invalid') || !!f.querySelector('.ng-invalid:not(.ng-pristine)'),
          ...rectOf(f),
        };
      }),
      buttons: [...form.querySelectorAll('button, a[href]')].filter((b) => shown(b) && !(b.parentElement && b.parentElement.closest('.p-button')) && !b.closest('.field')).map((b) => ({ name: nameOf(b), type: b.getAttribute('type'), el: desc(b), ...rectOf(b), disabled: (b as HTMLButtonElement).disabled })),
    };
  });

  // ── tables (C2, E2, H) ────────────────────────────────────────────────────
  out.tables = [...document.querySelectorAll('.ledger-table')].filter(shown).map((card, index) => {
    const scroller = card.querySelector('.p-datatable-table-container');
    const ths = [...card.querySelectorAll('.p-datatable-thead > tr > th')].filter(shown);
    const trs = [...card.querySelectorAll('.p-datatable-tbody > tr')].filter((tr) => tr.querySelector('td') && !tr.classList.contains('p-datatable-emptymessage') && shown(tr));
    const headerRow = ths.map((th) => {
      const textEl = th.querySelector('.ledger-table__header-text');
      const icon = th.querySelector('p-sorticon');
      const cs = getComputedStyle(th);
      let arrow: string = 'none';
      let lines: number | null = null;
      if (textEl) {
        const tb = textEl.getBoundingClientRect();
        const lh = px(getComputedStyle(textEl).lineHeight) || px(cs.fontSize) * 1.4;
        lines = Math.round(tb.height / lh);
        if (icon) arrow = icon.getBoundingClientRect().top >= tb.bottom - 2 ? 'below' : 'beside';
      }
      return {
        index: ths.indexOf(th),
        field: th.getAttribute('data-field'),
        text: textOf(th, 40),
        w: r2(th.getBoundingClientRect().width),
        h: r2(th.getBoundingClientRect().height),
        lines,
        arrow,
        sortable: !!icon || th.getAttribute('aria-sort') !== null,
        ariaSort: th.getAttribute('aria-sort'),
        clipped: th.scrollWidth > th.clientWidth + 1,
        sticky: cs.position,
        numeric: th.classList.contains('ledger-table__cell-num'),
      };
    });
    const dataRow = (tr: Element): Any => {
      const tds = [...tr.children].filter((td) => td.tagName === 'TD');
      return {
        h: r2(tr.getBoundingClientRect().height),
        activatable: tr.classList.contains('ledger-table__row--activatable'),
        cells: tds.map((td) => {
          const cs = getComputedStyle(td);
          const bad: string[] = [];
          const walker2 = document.createTreeWalker(td, NodeFilter.SHOW_TEXT);
          let n: Text | null;
          while ((n = walker2.nextNode() as Text | null)) {
            // a token that starts with a neutral character (": 12", "(12)") is the Arabic sentence's punctuation, not a reversed number
            if (/[A-Za-z0-9]/.test(n.data) && n.parentElement && shown(n.parentElement)) bad.push(...bidiTokens(n).map((b) => b.token).filter((tok) => /^[A-Za-z0-9#]/.test(tok) && !/\s$/.test(tok)));
          }
          return {
            text: textOf(td, 36),
            numeric: td.classList.contains('ledger-table__cell-num'),
            w: r2(td.getBoundingClientRect().width),
            textAlign: cs.textAlign,
            bidiBad: bad,
            wraps: (function count(): number { const range = document.createRange(); range.selectNodeContents(td); const rects = [...range.getClientRects()].filter((r) => r.width > 1); const tops = new Set(rects.map((r) => Math.round(r.top / 4))); return tops.size; })(),
          };
        }),
        controls: [...tr.querySelectorAll('a[href], button, input, [role="button"]')].filter(shown).map((c) => ({ kind: interOf(c), name: nameOf(c), w: r2(c.getBoundingClientRect().width), h: r2(c.getBoundingClientRect().height) })),
      };
    };
    return {
      index,
      el: desc(card),
      rect: rectOf(card),
      phoneFirst: card.getAttribute('data-phone-first'),
      phoneColumns: card.getAttribute('data-phone-columns'),
      columns: card.getAttribute('data-columns'),
      title: textOf(card.querySelector('.ledger-table__title') ?? card, 40),
      scroller: scroller ? { clientW: (scroller as HTMLElement).clientWidth, scrollW: (scroller as HTMLElement).scrollWidth, scrollLeft: (scroller as HTMLElement).scrollLeft } : null,
      toolbar: card.querySelector('.ledger-table__header') ? rectOf(card.querySelector('.ledger-table__header')!) : null,
      toolbarControls: [...card.querySelectorAll('.ledger-table__header input, .ledger-table__header button, .ledger-table__header .p-button')].filter(shown).map((c) => ({ kind: interOf(c), name: nameOf(c), ...rectOf(c) })),
      header: headerRow,
      rows: trs.slice(0, 40).map(dataRow),
      rowCount: trs.length,
      rowHeights: trs.map((tr) => r2(tr.getBoundingClientRect().height)),
      splitButtons: [...card.querySelectorAll('.p-splitbutton')].filter(shown).map((s) => ({ halves: [...s.querySelectorAll('.p-button')].map((b) => ({ w: r2(b.getBoundingClientRect().width), h: r2(b.getBoundingClientRect().height) })) })),
      footer: card.querySelector('.p-datatable-tfoot') ? { rect: rectOf(card.querySelector('.p-datatable-tfoot')!), text: textOf(card.querySelector('.p-datatable-tfoot')!, 120) } : null,
      summary: card.querySelector('.ledger-table__summary') ? textOf(card.querySelector('.ledger-table__summary')!, 200) : null,
      pager: card.querySelector('.p-paginator') ? pagerOf(card.querySelector('.p-paginator')!) : null,
      scrollHint: card.querySelector('.ledger-table__scroll-hint') ? getComputedStyle(card.querySelector('.ledger-table__scroll-hint')!).display : null,
      fades: [...card.querySelectorAll('.ledger-table__fade')].map((f) => getComputedStyle(f).opacity),
      empty: card.querySelector('.p-datatable-emptymessage') ? { text: textOf(card.querySelector('.p-datatable-emptymessage')!, 200), compact: !!card.querySelector('.empty-state--compact'), hasSearch: true, buttons: [...card.querySelectorAll('.p-datatable-emptymessage button, .p-datatable-emptymessage a')].filter(shown).map((b) => nameOf(b)) } : null,
      loading: card.querySelector('.p-datatable-loadingbody, .skeleton--row') !== null,
    };
  });

  function pagerOf(p: Element): Any {
    const report = p.querySelector('.p-paginator-current');
    return {
      rect: rectOf(p),
      text: textOf(p, 120),
      report: report ? textOf(report, 60) : null,
      pages: [...p.querySelectorAll('.p-paginator-page, .p-paginator-page-link')].filter(shown).map((pg) => ({ n: textOf(pg, 6), active: pg.getAttribute('aria-current') === 'page' || pg.classList.contains('p-paginator-page-active') || pg.classList.contains('p-highlight'), disabled: (pg as HTMLButtonElement).disabled || pg.getAttribute('aria-disabled') === 'true', ...rectOf(pg) })),
      rpp: p.querySelector('.p-paginator-rpp-option-label, .p-select-label') ? { text: textOf(p.querySelector('.p-paginator-rpp-option-label, .p-select-label')!, 20), rect: rectOf(p.querySelector('.p-paginator-rpp-option-label, .p-select-label')!) } : null,
      buttons: [...p.querySelectorAll('button')].filter(shown).map((b) => ({ name: nameOf(b), disabled: (b as HTMLButtonElement).disabled, ...rectOf(b) })),
    };
  }
  out.pagers = [...document.querySelectorAll('main .p-paginator')].filter(shown).map(pagerOf);

  out.emptyStates = [...document.querySelectorAll('main .empty-state')].filter(shown).map((e) => ({
    rect: rectOf(e),
    compact: e.classList.contains('empty-state--compact'),
    title: textOf(e.querySelector('.empty-state__title') ?? e, 80),
    text: textOf(e.querySelector('.empty-state__text') ?? e, 160),
    action: e.querySelector('.empty-state__action .p-button, .empty-state__action a') ? nameOf(e.querySelector('.empty-state__action .p-button, .empty-state__action a')!) : null,
    full: textOf(e, 300),
  }));
  out.errorStates = [...document.querySelectorAll('main .error-state, .error-state--page')].filter(shown).map((e) => ({ rect: rectOf(e), title: textOf(e.querySelector('.error-state__title') ?? e, 80), text: textOf(e.querySelector('.error-state__text') ?? e, 200), buttons: [...e.querySelectorAll('button, a')].filter(shown).map((b) => nameOf(b)), role: e.getAttribute('role') }));

  // ── shell ─────────────────────────────────────────────────────────────────
  const sidebar = document.querySelector('.sidebar');
  const topbar = document.querySelector('.topbar');
  out.shell = {
    sidebar: sidebar && shown(sidebar)
      ? {
          rect: rectOf(sidebar),
          collapsed: sidebar.classList.contains('sidebar--collapsed'),
          open: sidebar.classList.contains('sidebar--open'),
          fixed: getComputedStyle(sidebar).position,
          links: [...sidebar.querySelectorAll('.sidebar__link')].filter(shown).map((a) => ({ text: textOf(a, 40), href: a.getAttribute('href'), active: a.classList.contains('sidebar__link--active'), ariaCurrent: a.getAttribute('aria-current'), child: a.classList.contains('sidebar__link--child'), badge: a.querySelector('.sidebar__badge') ? textOf(a.querySelector('.sidebar__badge')!, 12) : null, ...rectOf(a) })),
          chevrons: [...sidebar.querySelectorAll('.sidebar__chevron')].filter(shown).map((b) => ({ label: b.getAttribute('aria-label'), expanded: b.getAttribute('aria-expanded'), ...rectOf(b) })),
        }
      : null,
    topbar: topbar && shown(topbar)
      ? {
          rect: rectOf(topbar),
          crumbs: textOf(topbar.querySelector('.topbar__crumbs') ?? topbar, 120),
          buttons: [...topbar.querySelectorAll('button, a[href]')].filter((b) => shown(b) && !b.closest('.p-menu, .notification-bell__panel, .p-dialog')).map((b) => ({ name: nameOf(b), ariaLabel: b.getAttribute('aria-label'), title: b.getAttribute('title'), el: desc(b), ...rectOf(b) })),
          search: topbar.querySelector('.topbar__search') ? { text: textOf(topbar.querySelector('.topbar__search')!, 60), ...rectOf(topbar.querySelector('.topbar__search')!) } : null,
          bell: topbar.querySelector('.notification-bell__badge') ? { text: textOf(topbar.querySelector('.notification-bell__badge')!, 12) } : null,
          user: topbar.querySelector('.user-chip__name') ? { name: textOf(topbar.querySelector('.user-chip__name')!, 40), role: textOf(topbar.querySelector('.user-chip__role')!, 60) } : null,
          offline: !!topbar.querySelector('.stamp--pending'),
        }
      : null,
    bottomNav: document.querySelector('.bottom-nav') && shown(document.querySelector('.bottom-nav')!)
      ? { rect: rectOf(document.querySelector('.bottom-nav')!), items: [...document.querySelector('.bottom-nav')!.querySelectorAll('a')].filter(shown).map((a) => ({ text: textOf(a, 40), href: a.getAttribute('href'), active: a.classList.contains('bottom-nav__item--active'), ...rectOf(a) })) }
      : null,
    fab: document.querySelector('.agent-fab') && shown(document.querySelector('.agent-fab')!) ? { text: textOf(document.querySelector('.agent-fab')!, 40), ...rectOf(document.querySelector('.agent-fab')!) } : null,
    broadcast: document.querySelector('.broadcast-banner') && shown(document.querySelector('.broadcast-banner')!) ? { text: textOf(document.querySelector('.broadcast-banner')!, 200), ...rectOf(document.querySelector('.broadcast-banner')!) } : null,
  };

  // ── gaps between siblings (D2) ────────────────────────────────────────────
  const gaps: Any[] = [];
  const parents = new Set<Element>();
  for (const { el } of vis) {
    if (el.closest('.p-dialog, .p-menu, [role="dialog"]')) continue;
    if (el.matches('main *, app-page-header *, .topbar, .sidebar nav, .bottom-nav, .p-paginator')) parents.add(el);
  }
  for (const p of parents) {
    const cs = getComputedStyle(p);
    const disp = cs.display;
    if (!disp.includes('flex') && !disp.includes('grid') && !disp.includes('block')) {
      // block flow: vertical rhythm between block children
    }
    if ([...p.children].some((k) => /spacer/.test(k.className) || parseFloat(getComputedStyle(k).flexGrow) > 0)) continue;
    if (p.closest('svg')) continue;
    const kids = [...p.children].filter((k) => shown(k) && !/absolute|fixed|sticky/.test(getComputedStyle(k).position));
    if (kids.length < 2 || kids.length > 60) continue;
    const rects = kids.map((k) => k.getBoundingClientRect());
    const flex = disp.includes('flex') || disp.includes('grid');
    let dir: 'row' | 'column' | 'mixed' = 'mixed';
    if (disp.includes('grid')) {
      const cols = new Set(rects.map((r) => Math.round(r.top / 6))).size;
      dir = cols === 1 && rects[0].width < p.getBoundingClientRect().width * 0.9 ? 'row' : cols === kids.length ? 'column' : 'mixed';
    } else if (flex) {
      dir = cs.flexDirection.startsWith('row') ? 'row' : 'column';
    } else {
      const first = rects[0];
      dir = rects.every((r) => Math.abs(r.top - first.top) < 4) ? 'row' : 'column';
    }
    if (dir === 'mixed') continue;
    const list: number[] = [];
    for (let i = 1; i < kids.length; i++) {
      const a = rects[i - 1];
      const b = rects[i];
      list.push(r2(dir === 'row' ? (isRtl ? a.left - b.right : b.left - a.right) : b.top - a.bottom));
    }
    gaps.push({ p: desc(p), dir, display: disp, n: kids.length, gaps: list, gap: cs.gap, kids: kids.map((k) => desc(k)), hasGrow: kids.some((k) => parseFloat(getComputedStyle(k).flexGrow) > 0) && cs.justifyContent !== 'normal' && cs.justifyContent !== 'flex-start' && cs.justifyContent !== 'start' });
  }
  out.gaps = gaps.slice(0, 1600);

  // ── overlap (B1): every pair of visible boxes that intersect ──────────────
  type Box = { el: Element; x: number; y: number; w: number; h: number; idx: number; tag: string; pos: string; disp: string; txt: string };
  const boxes: Box[] = [];
  const indexOf = new Map<Element, number>();
  const parentOf: number[] = [];
  for (const { el, cs, tag } of vis) {
    const r = el.getBoundingClientRect();
    let keep = false;
    if (interOf(el)) keep = true;
    else if (tag === 'svg' || tag === 'img' || tag === 'canvas' || tag === 'hr') keep = true;
    else if (cs.position === 'absolute' || cs.position === 'fixed' || cs.position === 'sticky') keep = true;
    else if (ownBg(el) && (ownBg(el) as Any).a > 0) keep = true;
    else if (px(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none') keep = true;
    else if (['td', 'th', 'li', 'option', 'label', 'h1', 'h2', 'h3', 'h4', 'p', 'span', 'strong', 'b', 'em', 'small', 'dt', 'dd', 'blockquote', 'pre', 'code', 'kbd', 'mark'].includes(tag)) keep = true;
    if (!keep) continue;
    const v = visibleRect(el);
    if (v.w <= 0 || v.h <= 0) continue;
    indexOf.set(el, boxes.length);
    parentOf.push(-1);
    boxes.push({ el, x: v.x, y: v.y, w: v.w, h: v.h, idx: boxes.length, tag, pos: cs.position, disp: cs.display, txt: textOf(el, 30) });
  }
  // the nearest positioned ancestor: two in-flow elements with DIFFERENT such roots do not push each other — one floats over the other
  const stackRoot = (el: El): El | null => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).position !== 'static') return p;
    }
    return null;
  };
  // ancestry is read from the DOM itself: wrapper elements that are not boxes would break a boxes-only chain
  const isAncestor = (a: number, b: number): boolean => a !== b && (boxes[a].el.contains(boxes[b].el) || boxes[b].el.contains(boxes[a].el));
  const CHROME = '.topbar, .sidebar, .bottom-nav, .agent-fab, .toast-host, .sidebar-backdrop, .ledger-table__bulk, .topbar__progress';
  const order = boxes.map((_, i) => i).sort((a, b) => boxes[a].y - boxes[b].y);
  const pairs: Any[] = [];
  const counts: Record<string, number> = { block: 0, inline: 0, stacked: 0, overlay: 0, stickyCell: 0, chrome: 0 };
  const MAX: Record<string, number> = { block: 250, inline: 80, stacked: 260, overlay: 80, stickyCell: 60, chrome: 0 };
  for (let oi = 0; oi < order.length; oi++) {
    const i = order[oi];
    const a = boxes[i];
    for (let oj = oi + 1; oj < order.length; oj++) {
      const b = boxes[order[oj]];
      if (b.y >= a.y + a.h) break;
      const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      if (w <= 1) continue;
      const hh = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (hh <= 1) continue;
      if (isAncestor(i, b.idx)) continue;
      const ovA = inOverlay(a.el);
      const ovB = inOverlay(b.el);
      let cat: string;
      if ((a.tag === 'td' || a.tag === 'th') && (b.tag === 'td' || b.tag === 'th') && (a.pos === 'sticky' || b.pos === 'sticky')) cat = 'stickyCell';
      else if (ovA || ovB) cat = 'overlay';
      else if (a.el.matches(CHROME) || b.el.matches(CHROME)) cat = 'chrome';
      else if (a.pos !== 'static' || b.pos !== 'static' || stackRoot(a.el) !== stackRoot(b.el)) cat = 'stacked';
      else if (a.disp.startsWith('inline') && b.disp.startsWith('inline') && a.el.parentElement === b.el.parentElement) cat = 'inline';
      else cat = 'block';
      counts[cat] = (counts[cat] ?? 0) + 1;
      if (counts[cat] > MAX[cat]) continue;
      pairs.push({ cat, w: r2(w), h: r2(hh), a: { el: desc(a.el), txt: a.txt, x: a.x, y: a.y, w: a.w, h: a.h, pos: a.pos, disp: a.disp }, b: { el: desc(b.el), txt: b.txt, x: b.x, y: b.y, w: b.w, h: b.h, pos: b.pos, disp: b.disp } });
    }
  }
  out.overlaps = { boxesChecked: boxes.length, counts, pairs };

  // ── clipped text / controls (B2) ──────────────────────────────────────────
  const clipped: Any[] = [];
  const ellipsis: Any[] = [];
  for (const { el, cs, tag } of vis) {
    if (tag === 'svg' || el.namespaceURI === 'http://www.w3.org/2000/svg') continue;
    const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && /\S/.test(n.textContent ?? ''));
    const isControl = !!interOf(el) || tag === 'img';
    if (!hasText && !isControl) continue;
    const v = visibleRect(el);
    const cutL = v.full.x - v.x;
    const cutT = v.full.y - v.y;
    const cutR = v.full.x + v.full.w - (v.x + v.w);
    const cutB = v.full.y + v.full.h - (v.y + v.h);
    if (v.clipper && (cutL > 1 || cutT > 1 || cutR > 1 || cutB > 1)) {
      const clipperEl = document.querySelector(v.clipper.split(' ')[0].split('(')[0]) ?? null;
      const style = clipperEl ? getComputedStyle(clipperEl).overflowX : '';
      clipped.push({ el: desc(el), txt: textOf(el, 60), clipper: v.clipper, overflow: style, cut: { l: r2(cutL), t: r2(cutT), r: r2(cutR), b: r2(cutB) }, control: isControl, full: { w: v.full.w, h: v.full.h } });
    }
    if (cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) {
      const value = tag === 'input' ? (el as HTMLInputElement).value : '';
      const full = (value || (el as HTMLElement).innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (full.length > 2) ellipsis.push({ el: desc(el), text: full.slice(0, 90), w: v.full.w, needed: el.scrollWidth, title: el.getAttribute('title') ?? el.getAttribute('aria-label') ?? null, control: isControl, inTable: !!el.closest('td, th') });
    }
  }
  out.clipped = clipped.slice(0, 300);
  out.ellipsis = ellipsis.slice(0, 300);

  const beyond: Any[] = [];
  for (const c of controls) {
    if (c.ov) continue;
    const el = A.byId(c.id);
    if (!el) continue;
    const v = visibleRect(el);
    const card = cardOf(el);
    const inScroller = !!el.closest('.p-datatable-table-container, [class*="scroll"], .p-dialog-content');
    const offX = v.x < -0.5 || v.x + v.w > vw + 0.5;
    let cardBeyond: Any = null;
    if (card && card !== el && !el.closest('.p-datatable-table-container')) {
      const cr = card.getBoundingClientRect();
      const l = cr.left - v.full.x;
      const t = cr.top - v.full.y;
      const r = v.full.x + v.full.w - cr.right;
      const b = v.full.y + v.full.h - cr.bottom;
      if (l > 1 || t > 1 || r > 1 || b > 1) cardBeyond = { card: desc(card), by: { l: r2(l), t: r2(t), r: r2(r), b: r2(b) } };
    }
    if (offX || cardBeyond) beyond.push({ name: c.name, el: c.el, offX, inScroller, cardBeyond, x: v.x, w: v.w, vw });
  }
  out.beyond = beyond.slice(0, 200);

  // ── attributes shown to the user (G1–G3) ──────────────────────────────────
  const attrs: Any[] = [];
  for (const { el } of vis) {
    for (const n of ['title', 'aria-label', 'placeholder', 'alt', 'aria-placeholder', 'aria-valuetext', 'aria-roledescription']) {
      const v = el.getAttribute(n);
      if (v && v.trim()) attrs.push({ n, v: v.trim().slice(0, 100), el: desc(el) });
    }
    const ph = el.getAttribute('aria-placeholder');
    if (ph) attrs.push({ n: 'aria-placeholder', v: ph.slice(0, 100), el: desc(el) });
  }
  out.attrs = attrs.slice(0, 1500);
  out.text = { ...(out.text as Any), all: (main ? main.innerText : body.innerText).slice(0, 120000), body: body.innerText.slice(0, 150000) };

  return out;
}

/** interactive elements, tagged with data-audit-id — the hover / click / focus flows address them by id */
export function enumerateTargets(opts: { root?: string; includeDisabled?: boolean; shell?: boolean } = {}): Any[] {
  const A = (window as Any).__uiAudit;
  A.tag(document);
  const { shown, visibleRect, nameOf, interOf, inOverlay, desc, textOf } = A;
  const root = opts.root ? document.querySelector(opts.root) : null;
  const scope: ParentNode = root ?? document;
  const list: Any[] = [];
  for (const el of scope.querySelectorAll(A.INTERACTIVE)) {
    const kind = interOf(el);
    if (!kind) continue;
    if (!opts.includeDisabled && kind.endsWith(':disabled')) continue;
    if (!shown(el)) continue;
    const v = visibleRect(el);
    if (v.w < 3 || v.h < 3) continue;
    if (!opts.shell && !el.closest('main') && !el.closest('.bottom-nav, .agent-fab, .topbar__menu-btn')) continue;
    const b = A.boxOf(el);
    list.push({
      id: Number(el.getAttribute('data-audit-id')),
      path: A.pathOf(el),
      kind,
      name: nameOf(el),
      el: desc(el),
      text: textOf(el, 40),
      x: v.x,
      y: v.y,
      w: v.w,
      h: v.h,
      inMain: !!el.closest('main'),
      shell: !!el.closest('.sidebar, .topbar, .bottom-nav'),
      ov: inOverlay(el) ? desc(inOverlay(el)) : null,
      extent: b.extent,
      tabIndex: el.getAttribute('tabindex'),
      ariaExpanded: el.getAttribute('aria-expanded'),
      href: el.getAttribute('href'),
      type: el.getAttribute('type'),
      placeholder: el.getAttribute('placeholder'),
    });
  }
  return list;
}

/** the box of one control, for before/after comparisons */
export function boxOfId(id: number): Any {
  const A = ( window as Any).__uiAudit;
  A.resetCaches();
  const el = A.byId(id);
  if (!el) return null;
  const b = A.boxOf(el);
  return { ...b, exists: true, shown: A.shown(el), active: document.activeElement === el, focusVisible: el.matches(':focus-visible'), hover: el.matches(':hover'), disabled: !!el.disabled };
}

export function focusNow(): Any {
  const A = (window as Any).__uiAudit;
  A.resetCaches();
  const el = document.activeElement;
  if (!el || el === document.body) return { tag: 'body' };
  const b = A.boxOf(el);
  const cs = getComputedStyle(el);
  return {
    tag: el.tagName.toLowerCase(),
    id: el.getAttribute('data-audit-id') ? Number(el.getAttribute('data-audit-id')) : null,
    el: A.desc(el),
    name: A.nameOf(el),
    kind: A.interOf(el),
    role: el.getAttribute('role'),
    focusVisible: el.matches(':focus-visible'),
    within: (() => { const d = el.closest('[role="dialog"], .p-dialog'); return d ? A.desc(d) : null; })(),
    ...b,
    inlineSize: cs.inlineSize,
    backgroundFocus: cs.backgroundColor,
  };
}

/** what is on top of the page right now: dialogs, menus, drawers, toasts, tooltips */
export function overlaysNow(): Any {
  const A = (window as Any).__uiAudit;
  A.resetCaches();
  const { shown, desc, nameOf, textOf } = A;
  const r = (el: Element): Any => { const b = el.getBoundingClientRect(); return { x: A.r2(b.left), y: A.r2(b.top), w: A.r2(b.width), h: A.r2(b.height) }; };
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const SEL = '.p-dialog-mask, .p-dialog, .quick-view, .p-menu, .p-select-overlay, .p-multiselect-panel, .p-datepicker-panel, .p-tooltip, .row-actions-menu__panel, .p-menu-overlay, .p-connected-overlay, .p-inputtext-overlay, .table-filters__panel, .notification-bell__panel, .toast-host__item, [role="dialog"], [role="menu"], [role="listbox"], [role="tooltip"]';
  const out: Any[] = [];
  for (const el of document.querySelectorAll(SEL)) {
    if (!shown(el)) continue;
    A.tag(el);
    const b = el.getBoundingClientRect();
    if (b.width < 4 || b.height < 4) continue;
    const tag = el.tagName.toLowerCase();
    const classes = [...el.classList];
    const type = classes.includes('p-dialog') || classes.includes('p-dialog-mask') ? 'dialog' : classes.includes('quick-view') ? 'dialog' : classes.includes('p-menu') || el.getAttribute('role') === 'menu' || classes.includes('row-actions-menu__panel') ? 'menu' : classes.includes('toast-host__item') ? 'toast' : classes.includes('p-tooltip') || el.getAttribute('role') === 'tooltip' ? 'tooltip' : classes.includes('notification-bell__panel') ? 'panel' : classes.includes('table-filters__panel') ? 'panel' : 'overlay';
    const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x <= vw && y <= vh;
    const corners = [
      [b.left, b.top],
      [b.right, b.top],
      [b.left, b.bottom],
      [b.right, b.bottom],
    ];
    out.push({
      type,
      el: desc(el),
      role: el.getAttribute('role'),
      ariaLabel: el.getAttribute('aria-label'),
      ariaModal: el.getAttribute('aria-modal'),
      x: A.r2(b.left),
      y: A.r2(b.top),
      w: A.r2(b.width),
      h: A.r2(b.height),
      fullyInsideViewport: corners.every(([x, y]) => inside(x, y)),
      header: textOf(el.querySelector('.p-dialog-title, .p-dialog-header, .notification-bell__title, .quick-view__subtitle') ?? el, 80),
      text: textOf(el, 240),
      buttons: [...el.querySelectorAll('button, a[href], [role="menuitem"], [role="option"]')].filter((c) => shown(c) && !(c.parentElement && c.parentElement.closest('.p-button'))).slice(0, 40).map((c) => ({ name: nameOf(c), el: desc(c), id: c.getAttribute('data-audit-id') ? Number(c.getAttribute('data-audit-id')) : null, ...r(c), disabled: (c as HTMLButtonElement).disabled || c.getAttribute('aria-disabled') === 'true' })),
      footerButtons: [...el.querySelectorAll('.p-dialog-footer button, .p-dialog-footer a, .quick-view__actions a, .quick-view__actions button, .table-filters__actions button')].filter(shown).map((c) => ({ name: nameOf(c), el: desc(c), id: c.getAttribute('data-audit-id') ? Number(c.getAttribute('data-audit-id')) : null, ...r(c), h: A.r2(c.getBoundingClientRect().height), disabled: (c as HTMLButtonElement).disabled })),
      close: (() => { const c = el.querySelector('.p-dialog-close-button, [aria-label*="إغلاق"], [aria-label*="关闭"], button.p-dialog-header-close'); return c && shown(c) ? { name: nameOf(c), id: c.getAttribute('data-audit-id') ? Number(c.getAttribute('data-audit-id')) : null, ...r(c) } : null; })(),
      position: getComputedStyle(el).position,
    });
  }
  return out;
}

/** a dialog in detail (E3): centred? fits? its buttons one height, one row? */
export function dialogNow(): Any {
  const A = (window as Any).__uiAudit;
  A.resetCaches();
  const { shown, desc, nameOf } = A;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const dialogs = [...document.querySelectorAll('.p-dialog')].filter((d) => shown(d) && !(d.parentElement && d.parentElement.closest('.p-dialog')));
  const dialog = dialogs[dialogs.length - 1];
  if (!dialog) return null;
  const b = dialog.getBoundingClientRect();
  const isRtl = getComputedStyle(document.documentElement).direction === 'rtl';
  const footer = dialog.querySelector('.p-dialog-footer, .quick-view__actions');
  const footerButtons = footer ? [...footer.querySelectorAll('button, a[href]')].filter((c) => shown(c) && !(c.parentElement && c.parentElement.closest('.p-button'))) : [];
  const header = dialog.querySelector('.p-dialog-title');
  const content = dialog.querySelector('.p-dialog-content');
  const focusables = [...dialog.querySelectorAll(A.INTERACTIVE)].filter((c) => shown(c) && A.interOf(c) && !String(A.interOf(c)).endsWith(':disabled'));
  return {
    el: desc(dialog),
    classes: [...dialog.classList],
    role: dialog.getAttribute('role'),
    ariaLabel: dialog.getAttribute('aria-label'),
    ariaModal: dialog.getAttribute('aria-modal'),
    labelledBy: dialog.getAttribute('aria-labelledby'),
    x: A.r2(b.left),
    y: A.r2(b.top),
    w: A.r2(b.width),
    h: A.r2(b.height),
    vw,
    vh,
    centreDx: A.r2(b.left + b.width / 2 - vw / 2),
    centreDy: A.r2(b.top + b.height / 2 - vh / 2),
    drawer: dialog.classList.contains('quick-view') || /right|left/.test(dialog.className),
    flushStart: isRtl ? A.r2(vw - b.right) : A.r2(b.left),
    fullHeight: A.r2(b.height - vh),
    header: header ? A.textOf(header, 80) : null,
    text: A.textOf(dialog, 400),
    contentFits: content ? content.scrollHeight <= content.clientHeight + 1 : null,
    contentOverflow: content ? getComputedStyle(content).overflowY : null,
    fitsViewport: b.left >= -0.5 && b.top >= -0.5 && b.right <= vw + 0.5 && b.bottom <= vh + 0.5,
    footerButtons: footerButtons.map((c) => ({ name: nameOf(c), el: desc(c), id: c.getAttribute('data-audit-id') ? Number(c.getAttribute('data-audit-id')) : null, x: A.r2(c.getBoundingClientRect().left), y: A.r2(c.getBoundingClientRect().top), w: A.r2(c.getBoundingClientRect().width), h: A.r2(c.getBoundingClientRect().height), radius: A.radiusOf(getComputedStyle(c)), fs: A.px(getComputedStyle(c).fontSize), filled: (() => { const own = A.ownBg(c); return !!own && own.a > 0.5; })(), disabled: (c as HTMLButtonElement).disabled })),
    close: (() => { const c = dialog.querySelector('.p-dialog-close-button, button[aria-label]'); const all = [...dialog.querySelectorAll('button')].filter((x) => shown(x) && /إغلاق|close/i.test((x.getAttribute('aria-label') ?? '') + (x.className))); return all[0] ? { name: nameOf(all[0]), id: all[0].getAttribute('data-audit-id') ? Number(all[0].getAttribute('data-audit-id')) : null, w: A.r2(all[0].getBoundingClientRect().width), h: A.r2(all[0].getBoundingClientRect().height) } : null; })(),
    focusables: focusables.map((c) => ({ id: c.getAttribute('data-audit-id') ? Number(c.getAttribute('data-audit-id')) : null, name: nameOf(c), kind: A.interOf(c) })),
    active: document.activeElement ? A.desc(document.activeElement) : null,
    scrollY: window.scrollY,
  };
}
