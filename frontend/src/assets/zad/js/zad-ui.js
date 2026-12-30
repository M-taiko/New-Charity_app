/* ============================================================================
   Zad UI Pattern - shell behaviour + dependency-free charts  (FROZEN)
   Vanilla, framework-neutral. Mount once on the `.zad` root:
       ZadUI.mount(document.querySelector('.zad'))
   Everything is event delegation on the root, so it survives any framework's
   re-render. Chart helpers live on window.ZadCharts (SVG, no library needed).
   ============================================================================ */
(function (global) {
  'use strict';
  var reduceMotion = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- number formatting (Zad compact numbers) ---------- */
  function trim(x) { return String(parseFloat(x.toFixed(1))); }
  function compact(n) {
    var a = Math.abs(n), s = n < 0 ? '-' : '';
    if (a >= 1e9) return s + trim(a / 1e9) + 'B';
    if (a >= 1e6) return s + trim(a / 1e6) + 'M';
    if (a >= 1e3) return s + trim(a / 1e3) + 'K';
    return s + (a % 1 ? String(parseFloat(a.toFixed(2))) : String(a));
  }
  function money(n, cur) {
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + (cur ? ' ' + cur : '');
  }
  /* A figure written in full, grouped, for the one place it is read closely: a tooltip. */
  function plain(n) { return n.toLocaleString('en-US', { maximumFractionDigits: 2 }); }

  /* ---------- SVG helpers ---------- */
  var NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, parent) {
    var el = document.createElementNS(NS, tag);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  }
  function el(tag, cls, text, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  var uid = 0;
  function css(name, fallback) {
    var v = getComputedStyle(document.querySelector('.zad') || document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }

  /* ---------- chart tooltip ---------- */
  /* The one box every chart shows what is under the pointer in: a heading naming the item, then a
     line per series. Placed above the pointer, centred on it, and kept inside the window. */
  var chartTip = null;
  function chartTooltip() {
    if (!chartTip) {
      chartTip = el('div', 'z-chart-tooltip', null, document.querySelector('.zad') || document.body);
      chartTip.setAttribute('role', 'tooltip');
    }
    return chartTip;
  }
  function showChartTip(title, lines, x, y) {
    var tip = chartTooltip();
    tip.replaceChildren();
    if (title) el('b', null, title, tip);
    lines.forEach(function (line) {
      var row = el('span', 'z-chart-tooltip-row', null, tip);
      if (line.color) el('i', 'z-chart-tooltip-dot', null, row).style.background = line.color;
      el('span', 'z-chart-tooltip-label', line.label, row);
      el('span', 'z-chart-tooltip-value z-num', line.value, row);
    });
    tip.classList.add('is-open');
    var EDGE = 8, GAP = 14, vw = document.documentElement.clientWidth;
    var left = Math.max(EDGE, Math.min(x - tip.offsetWidth / 2, vw - tip.offsetWidth - EDGE));
    var above = y - tip.offsetHeight - GAP;
    tip.style.left = Math.round(left) + 'px';
    tip.style.top = Math.round(above >= EDGE ? above : y + GAP) + 'px';
  }
  function hideChartTip() { if (chartTip) chartTip.classList.remove('is-open'); }

  var Charts = {
    compact: compact,

    /* KPI sparkline. viewBox 0 0 100 32, stroke 2, gradient .35 -> 0, 9px dot with card ring. */
    spark: function (host, values, color) {
      host.innerHTML = '';
      var w = 100, h = 32, lo = Math.min.apply(null, values), hi = Math.max.apply(null, values), span = (hi - lo) || 1;
      var top = 9, bottom = h - 2.5;   /* dot sits at the top of the band, the line rests on the card's bottom edge */
      var pts = values.map(function (v, i) { return [i * w / (values.length - 1), bottom - (v - lo) / span * (bottom - top)]; });
      var root = svg('svg', { viewBox: '0 0 100 32', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, host);
      var id = 'z-spark-' + (++uid);
      var defs = svg('defs', {}, root);
      var g = svg('linearGradient', { id: id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      svg('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': .35 }, g);
      svg('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': 0 }, g);
      var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(2) + ' ' + p[1].toFixed(2); }).join(' ');
      svg('path', { d: d + ' L100 ' + bottom + ' L0 ' + bottom + ' Z', fill: 'url(#' + id + ')', class: 'z-area-in' }, root);
      var line = svg('path', { d: d, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'z-draw' }, root);
      var len = line.getTotalLength ? line.getTotalLength() : 200;
      line.style.setProperty('--len', Math.ceil(len));
      var last = pts[pts.length - 1];
      var dotWrap = svg('g', { class: 'z-spark-dot' }, root);
      svg('circle', { cx: last[0], cy: last[1], r: 4, fill: color, stroke: 'var(--z-card)', 'stroke-width': 2 }, dotWrap);
      host._zadDot = dotWrap.firstChild;
      return root;
    },

    /* Doughnut. cutout 74%, spacing 3, hover offset 8. items: [{label,value,color}]. Hovering a
       slice names it and gives its figure and share. */
    donut: function (host, items, opts) {
      opts = opts || {};
      host.innerHTML = '';
      var size = 208, c = size / 2, R = c - 8, r = R * .74;
      var total = items.reduce(function (s, i) { return s + i.value; }, 0) || 1;
      var root = svg('svg', { viewBox: '0 0 ' + size + ' ' + size, role: 'img' }, host);
      var gap = 3 * Math.PI / 180, a = -Math.PI / 2;
      var segs = [];
      items.forEach(function (it) {
        var sweep = it.value / total * Math.PI * 2 - gap, a0 = a, a1 = a + sweep; a += sweep + gap;
        var large = sweep > Math.PI ? 1 : 0;
        function p(rad, ang) { return (c + rad * Math.cos(ang)).toFixed(2) + ' ' + (c + rad * Math.sin(ang)).toFixed(2); }
        var d = 'M' + p(R, a0) + ' A' + R + ' ' + R + ' 0 ' + large + ' 1 ' + p(R, a1) + ' L' + p(r, a1) + ' A' + r + ' ' + r + ' 0 ' + large + ' 0 ' + p(r, a0) + ' Z';
        var path = svg('path', { d: d, fill: it.color, class: 'z-bar-in', tabindex: '0', role: 'button' }, root);
        path.style.transformOrigin = c + 'px ' + c + 'px';
        var mid = (a0 + a1) / 2;
        path.addEventListener('mouseenter', function () {
          path.style.transform = 'translate(' + (8 * Math.cos(mid)).toFixed(2) + 'px,' + (8 * Math.sin(mid)).toFixed(2) + 'px)';
          var b = path.getBoundingClientRect();
          showChartTip(it.label, [{ label: plain(it.value), value: Math.round(it.value / total * 100) + '%', color: it.color }], b.left + b.width / 2, b.top + b.height / 2);
        });
        path.addEventListener('mouseleave', function () { path.style.transform = ''; hideChartTip(); });
        path.addEventListener('focus', function () { path.dispatchEvent(new Event('mouseenter')); });
        path.addEventListener('blur', function () { path.dispatchEvent(new Event('mouseleave')); });
        segs.push(path);
      });
      if (opts.center) {
        var box = el('div', 'z-donut-center', null, host);
        box.style.position = 'absolute';
        el('b', null, opts.center.value, box);
        el('span', null, opts.center.label, box);
      }
      return root;
    },

    /* Multi-line chart with gradient fills. series: [{label,color,values,dashed?,fill}].
       Resting the pointer on it names the period and every series' figure there. */
    lines: function (host, series, labels, opts) {
      opts = opts || {};
      host.innerHTML = '';
      var W = 800, H = opts.height || 320, pad = { t: 16, r: 16, b: 28, l: 44 };
      var n = series[0].values.length;
      var max = 0;
      series.forEach(function (s) { s.values.forEach(function (v) { if (v > max) max = v; }); });
      max = max || 1; max = Math.ceil(max / 4) * 4;
      var X = function (i) { return pad.l + i * (W - pad.l - pad.r) / (n - 1); };
      var Y = function (v) { return pad.t + (H - pad.t - pad.b) * (1 - v / max); };
      var root = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'z-svg-chart', role: 'img', preserveAspectRatio: 'none' }, host);
      root.style.height = '100%';
      /* quiet scales: muted ticks 11px, dashed grid, no border */
      for (var t = 0; t <= 4; t++) {
        var y = Y(max * t / 4);
        svg('line', { x1: pad.l, x2: W - pad.r, y1: y, y2: y, stroke: 'var(--z-chart-muted)', 'stroke-opacity': .16, 'stroke-dasharray': '4 4' }, root);
        svg('text', { x: pad.l - 8, y: y + 4, 'text-anchor': 'end', class: 'z-tick' }, root).textContent = compact(max * t / 4);
      }
      labels.forEach(function (lab, i) {
        if (n > 12 && i % 2) return;
        svg('text', { x: X(i), y: H - 8, 'text-anchor': 'middle', class: 'z-tick' }, root).textContent = lab;
      });
      series.forEach(function (s) {
        var id = 'z-line-' + (++uid);
        var defs = svg('defs', {}, root);
        var g = svg('linearGradient', { id: id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
        svg('stop', { offset: '0%', 'stop-color': s.color, 'stop-opacity': s.fill }, g);
        svg('stop', { offset: '100%', 'stop-color': s.color, 'stop-opacity': 0 }, g);
        var d = s.values.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); }).join(' ');
        if (s.fill) svg('path', { d: d + ' L' + X(n - 1) + ' ' + Y(0) + ' L' + X(0) + ' ' + Y(0) + ' Z', fill: 'url(#' + id + ')', class: s.fill > .3 ? 'z-area-in' : 'z-area-out' }, root);
        var attrs = { d: d, fill: 'none', stroke: s.color, 'stroke-width': s.width || 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'z-draw' };
        if (s.dashed) attrs['stroke-dasharray'] = '6 5';
        var line = svg('path', attrs, root);
        line.style.setProperty('--len', line.getTotalLength ? Math.ceil(line.getTotalLength()) : 2000);
      });
      /* The pointer's period: a guide down the chart, a dot on every line, and the tooltip. */
      var guide = svg('line', { y1: pad.t, y2: H - pad.b, stroke: 'var(--z-chart-muted)', 'stroke-opacity': .45, 'stroke-dasharray': '3 3', visibility: 'hidden', 'pointer-events': 'none' }, root);
      var dots = series.map(function (s) { return svg('circle', { r: 4, fill: s.color, stroke: 'var(--z-card)', 'stroke-width': 2, visibility: 'hidden', 'pointer-events': 'none' }, root); });
      root.addEventListener('mousemove', function (e) {
        var rect = root.getBoundingClientRect();
        if (!rect.width || n < 2) return;
        var i = Math.round(((e.clientX - rect.left) / rect.width * W - pad.l) / ((W - pad.l - pad.r) / (n - 1)));
        i = Math.max(0, Math.min(n - 1, i));
        guide.setAttribute('x1', X(i)); guide.setAttribute('x2', X(i)); guide.setAttribute('visibility', 'visible');
        series.forEach(function (s, k) { dots[k].setAttribute('cx', X(i)); dots[k].setAttribute('cy', Y(s.values[i])); dots[k].setAttribute('visibility', 'visible'); });
        showChartTip(labels[i] || '', series.map(function (s) { return { label: s.label || '', value: plain(s.values[i]), color: s.color }; }), e.clientX, e.clientY);
      });
      root.addEventListener('mouseleave', function () {
        guide.setAttribute('visibility', 'hidden');
        dots.forEach(function (d) { d.setAttribute('visibility', 'hidden'); });
        hideChartTip();
      });
      return root;
    },

    /* Bars. data: {labels, values, previous?, color, previousColor?}; radius 6, max thickness 22.
       One see-through column a bar catches the pointer and names the period. */
    bars: function (host, data, opts) {
      opts = opts || {};
      host.innerHTML = '';
      var W = 800, H = opts.height || 256, pad = { t: 16, r: 16, b: 28, l: 44 };
      var n = data.values.length, max = 0;
      data.values.concat(data.previous || []).forEach(function (v) { if (v > max) max = v; });
      max = Math.ceil((max || 1) / 4) * 4;
      var root = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', preserveAspectRatio: 'none' }, host);
      root.style.height = '100%';
      for (var t = 0; t <= 4; t++) {
        var y = pad.t + (H - pad.t - pad.b) * (1 - t / 4);
        svg('line', { x1: pad.l, x2: W - pad.r, y1: y, y2: y, stroke: 'var(--z-chart-muted)', 'stroke-opacity': .16, 'stroke-dasharray': '4 4' }, root);
        svg('text', { x: pad.l - 8, y: y + 4, 'text-anchor': 'end', class: 'z-tick' }, root).textContent = compact(max * t / 4);
      }
      var slot = (W - pad.l - pad.r) / n, bw = Math.min(22 * 800 / (host.clientWidth || 800), slot * .8), groupW = data.previous ? bw * 2 * .9 : bw;
      var hits = svg('g', { class: 'z-chart-hit-area' }, root);
      data.values.forEach(function (v, i) {
        var x0 = pad.l + i * slot + (slot - groupW) / 2, last = i === n - 1, y = pad.t + (H - pad.t - pad.b) * (1 - v / max), hh = pad.t + (H - pad.t - pad.b) - y;
        if (data.previous) {
          var py = pad.t + (H - pad.t - pad.b) * (1 - data.previous[i] / max);
          svg('rect', { x: x0, y: py, width: bw, height: pad.t + (H - pad.t - pad.b) - py, rx: 6, fill: 'var(--z-chart-muted)', 'fill-opacity': .28, class: 'z-bar-in' }, root).style.setProperty('--i', i);
          x0 += bw * .8;
        }
        var r = svg('rect', { x: x0, y: y, width: bw, height: hh, rx: Math.min(6, bw / 2), fill: data.color || 'var(--z-chart-positive)', 'fill-opacity': last ? 1 : (opts.fade === false ? 1 : 1 - (n - 1 - i) * .45 / Math.max(1, n - 1)), class: 'z-bar-in' }, root);
        r.style.setProperty('--i', i);
        var lab = svg('text', { x: pad.l + i * slot + slot / 2, y: H - 8, 'text-anchor': 'middle', class: 'z-tick' }, root);
        lab.textContent = data.labels[i];
        var column = svg('rect', { x: pad.l + i * slot, y: pad.t, width: slot, height: H - pad.t - pad.b, fill: 'transparent', class: 'z-chart-hit-column' }, hits);
        column.addEventListener('mouseenter', function () {
          var lines = [{ label: opts.seriesLabel || '', value: plain(v), color: data.color || 'var(--z-chart-positive)' }];
          if (data.previous) lines.push({ label: opts.previousLabel || '', value: plain(data.previous[i]), color: 'var(--z-chart-muted)' });
          var b = column.getBoundingClientRect();
          showChartTip(data.labels[i], lines, b.left + b.width / 2, b.top);
        });
        column.addEventListener('mouseleave', hideChartTip);
      });
      return root;
    }
  };

  /* ========================================================================
     SHELL BEHAVIOUR
     ======================================================================== */
  function mount(root) {
    if (!root || root._zadMounted) return;
    root._zadMounted = true;
    var doc = document;

    function q(sel, ctx) { return (ctx || root).querySelector(sel); }
    function qa(sel, ctx) { return Array.prototype.slice.call((ctx || root).querySelectorAll(sel)); }
    function on(target, type, fn, opts) { if (target) target.addEventListener(type, fn, opts); }

    /* ---- theme (dark / light) ---- */
    var themeKey = 'zad-theme';
    function setTheme(dark, persist) {
      root.classList.toggle('zad-dark', dark);
      qa('[data-zad-theme-icon]').forEach(function (i) { i.className = 'pi ' + (dark ? 'pi-sun' : 'pi-moon'); });
      qa('[data-zad-toggle="theme"]').forEach(function (b) { b.setAttribute('aria-pressed', String(dark)); });
      try { if (persist !== false) localStorage.setItem(themeKey, dark ? 'dark' : 'light'); } catch (e) {}
      root.dispatchEvent(new CustomEvent('zad:theme', { bubbles: true, detail: { dark: dark } }));
    }
    var stored = null;
    try { stored = localStorage.getItem(themeKey); } catch (e) {}
    if (stored === 'dark' && !root.classList.contains('zad-dark')) setTheme(true, false);
    if (root.classList.contains('zad-dark')) setTheme(true, false); else if (stored !== 'dark') setTheme(false, false);

    /* ---- nav mode: full | slim | slim-plus | overlay ---- */
    var MODES = ['static', 'slim', 'slim-plus', 'overlay'];
    function mode() { var m = root.getAttribute('data-zad-nav'); return MODES.indexOf(m) > -1 ? m : 'static'; }
    function setMode(m, persist) {
      if (m === 'static') root.removeAttribute('data-zad-nav'); else root.setAttribute('data-zad-nav', m);
      qa('.z-logo').forEach(function (l) { l.classList.toggle('z-logo--compact', m === 'slim' || m === 'slim-plus'); });
      var collapsed = m === 'overlay';
      qa('.z-dock-arrow').forEach(function (a) { a.classList.toggle('is-flipped', collapsed); a.setAttribute('aria-pressed', String(collapsed)); });
      qa('.z-dock-option').forEach(function (o) { o.classList.toggle('is-current', (o.getAttribute('data-zad-mode') || 'static') === m); });
      qa('.z-dock-thumb').forEach(function (t) { if (t.getAttribute('data-zad-mode') !== m) t.setAttribute('data-zad-mode', m); });
      hideFlyout();
      if (collapsed) closeSheet(); else closeDrawer();
      try { if (persist !== false) localStorage.setItem('zad-nav', m); } catch (e) {}
      root.dispatchEvent(new CustomEvent('zad:navmode', { bubbles: true, detail: { mode: m } }));
    }
    var navStored = null;
    try { navStored = localStorage.getItem('zad-nav'); } catch (e) {}
    try { if (navStored && MODES.indexOf(navStored) > -1 && navStored !== mode()) setMode(navStored, false); else setMode(mode(), false); } catch (e) { setMode('static', false); }

    function dockToggle() {
      var m = mode();
      if (m === 'overlay') { var back = 'static'; try { back = localStorage.getItem('zad-nav-docked') || 'static'; } catch (e) {} if (MODES.indexOf(back) < 0 || back === 'overlay') back = 'static'; setMode(back); }
      else { try { localStorage.setItem('zad-nav-docked', m); } catch (e) {} setMode('overlay'); }
    }

    /* ---- nav theme (primary coloured sidebar) ---- */
    function setNavTheme(primary) {
      root.classList.toggle('zad-nav-primary', primary);
      qa('.z-dock-swatch').forEach(function (s) { s.setAttribute('data-zad-theme', primary ? 'primaryColor' : 'neutral'); s.setAttribute('aria-pressed', String(primary)); });
      try { localStorage.setItem('zad-nav-theme', primary ? 'primaryColor' : 'neutral'); } catch (e) {}
    }
    try { if (localStorage.getItem('zad-nav-theme') === 'neutral') setNavTheme(false); } catch (e) {}

    /* ---- accordion ----
       A section opened by hand pushes out the one opened before it, so at most two are unfolded:
       that one and the section holding the open page, which its own header cannot fold. Navigating
       gives the page back its place: only its section stays open. Quick access and the headings
       inside a section fold on their own. */
    var handOpened = new WeakMap();
    function moduleHoldsPage(mod) { return !!q('.z-nav-row.is-active, a[aria-current="page"]', mod); }
    function setModule(mod, open, animate) {
      mod.classList.toggle('is-open', open);
      var head = q(':scope > .z-nav-header', mod);
      if (head) head.setAttribute('aria-expanded', String(open));
      var box = q(':scope > .z-nav-header-body > .z-nav-collapsible', mod);
      if (!box) return;
      box.classList.remove('is-unfolding');
      /* Drawn open or just opened, an unfolding plays from closed to open. */
      if (open && animate) { void box.offsetWidth; box.classList.add('is-unfolding'); }
    }
    function syncAccordion(acc) {
      qa(':scope > .z-nav-module', acc).forEach(function (mod) {
        var open = moduleHoldsPage(mod) || handOpened.get(acc) === mod;
        setModule(mod, open, open && !mod.classList.contains('is-open'));
      });
    }
    function toggleModule(mod) {
      var acc = mod.parentElement;
      if (!acc || moduleHoldsPage(mod)) return;
      handOpened.set(acc, handOpened.get(acc) === mod ? null : mod);
      syncAccordion(acc);
    }
    function setOpen(box, open) {
      box.classList.toggle('is-open', open);
      box.classList.remove('is-unfolding');
      if (open) { void box.offsetWidth; box.classList.add('is-unfolding'); }
      qa('[aria-expanded]').forEach(function (t) { if (t.nextElementSibling === box) t.setAttribute('aria-expanded', String(open)); });
    }
    function toggleNear(btn) {
      var box = btn.nextElementSibling && btn.nextElementSibling.classList.contains('z-nav-collapsible')
        ? btn.nextElementSibling : (btn.parentNode.nextElementSibling && btn.parentNode.nextElementSibling.classList.contains('z-nav-collapsible') ? btn.parentNode.nextElementSibling : null);
      if (box) { setOpen(box, !box.classList.contains('is-open')); return true; }
      var mod = btn.closest('.z-nav-module');
      if (mod && btn.closest('.z-nav-header')) { toggleModule(mod); return true; }
      return false;
    }

    /* ---- active item ---- */
    /* Every copy of the menu (sidebar, overlay drawer, mobile sheet) shows the same page as the
       open one, and in each the section holding it is the one left unfolded. */
    function activate(link) {
      var href = link.getAttribute('href');
      qa('.z-nav-row.is-active, .z-nav-root-link.is-active, .z-nav-module-title.is-active', root).forEach(function (r) { r.classList.remove('is-active'); });
      qa('a.z-nav-link[aria-current], a.z-nav-root-link[aria-current]', root).forEach(function (a) { a.removeAttribute('aria-current'); });
      qa('a.z-nav-link, a.z-nav-root-link', root).forEach(function (a) {
        if (!href || a.getAttribute('href') !== href) return;
        a.classList.add('is-active'); a.setAttribute('aria-current', 'page');
        var row = a.closest('.z-nav-row'); if (row) row.classList.add('is-active');
        var mod = a.closest('.z-nav-module');
        var title = mod ? q('.z-nav-module-title', mod) : null; if (title) title.classList.add('is-active');
      });
      qa('.z-nav-accordion', root).forEach(function (acc) { handOpened.set(acc, null); syncAccordion(acc); });
    }

    /* ---- mobile sheet + overlay drawer ---- */
    function closeSheet() { root.removeAttribute('data-zad-sheet'); var s = q('.z-nav-sheet'); if (s) s.classList.remove('is-open'); }
    function openSheet() { root.setAttribute('data-zad-sheet', 'open'); var s = q('.z-nav-sheet'); if (s) s.classList.add('is-open'); }
    function closeDrawer() { root.removeAttribute('data-zad-drawer'); var d = q('.z-nav-drawer'); if (d) d.classList.remove('is-open'); qa('.z-nav-rail-item.is-open', root).forEach(function (i) { i.classList.remove('is-open'); i.setAttribute('aria-expanded', 'false'); }); }
    function openDrawer(item) {
      root.setAttribute('data-zad-drawer', 'open'); var d = q('.z-nav-drawer'); if (d) d.classList.add('is-open');
      qa('.z-nav-rail-item.is-open', root).forEach(function (i) { i.classList.remove('is-open'); });
      if (item) { item.classList.add('is-open'); item.setAttribute('aria-expanded', 'true'); }
    }

    /* ---- popovers ---- */
    function closePopovers(except) {
      qa('.z-popover.is-open', root).forEach(function (p) { if (p !== except) p.classList.remove('is-open'); });
      qa('[data-zad-popover][aria-expanded="true"]', root).forEach(function (b) {
        var t = document.getElementById(b.getAttribute('data-zad-popover'));
        if (t !== except) b.setAttribute('aria-expanded', 'false');
      });
    }
    /* A menu the bar opens stands directly under its button, their end edges lined up and the menu
       kept inside the window. The kit's own rule pins every bar menu to the window's top corner. */
    function anchorBarPopover(btn, target) {
      if (!target.classList.contains('z-popover--bar')) return;
      var isRtl = (root.getAttribute('dir') || doc.documentElement.dir) === 'rtl';
      var r = btn.getBoundingClientRect(), vw = doc.documentElement.clientWidth, margin = 4;
      target.style.top = Math.round(r.bottom + 8) + 'px';
      target.style.insetInlineStart = 'auto';
      target.style.insetInlineEnd = 'auto';
      var start = isRtl ? r.left : r.right - target.offsetWidth;
      target.style.left = Math.round(Math.max(margin, Math.min(start, vw - target.offsetWidth - margin))) + 'px';
      target.style.right = 'auto';
    }
    function reanchorOpenBarPopovers() {
      qa('[data-zad-popover][aria-expanded="true"]', root).forEach(function (b) {
        var t = document.getElementById(b.getAttribute('data-zad-popover'));
        if (t) anchorBarPopover(b, t);
      });
    }
    function togglePopover(btn) {
      var target = document.getElementById(btn.getAttribute('data-zad-popover'));
      if (!target) return;
      var open = !target.classList.contains('is-open');
      closePopovers(open ? target : null);
      target.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));
      if (open && target.classList.contains('z-popover--bar')) {
        anchorBarPopover(btn, target);
      } else if (open) {
        target.style.position = 'fixed'; target.style.margin = '0'; target.style.top = '0px';
        var r = btn.getBoundingClientRect(), w = target.offsetWidth, h = target.offsetHeight;
        var top = r.bottom + h + 8 > innerHeight ? r.top - h - 8 : r.bottom + 8;
        target.style.top = Math.max(4, top) + 'px';
        /* Physical left, right-aligned under the trigger. The old RTL branch
           wrote the trigger's left edge into inset-inline-start, which maps
           to the right offset in RTL — mirroring the popover to the opposite
           side of the screen. clientWidth so the scrollbar doesn't shift it. */
        var vw = document.documentElement.clientWidth;
        target.style.insetInlineStart = '';
        target.style.left = Math.max(4, Math.min(r.right - w, vw - w - 4)) + 'px';
      }
      if (open) { var f = q('input, button, [tabindex]', target); if (f && btn.getAttribute('data-zad-autofocus') !== 'false') setTimeout(function () { f.focus(); }, 30); }
    }
    on(global, 'resize', reanchorOpenBarPopovers);
    new MutationObserver(function () { inheritDirection(); reanchorOpenBarPopovers(); }).observe(doc.documentElement, { attributes: true, attributeFilter: ['dir'] });
    new MutationObserver(reanchorOpenBarPopovers).observe(root, { attributes: true, attributeFilter: ['dir'] });

    /* ---- reading direction ---- */
    /* The kit's right-to-left rules read the direction off the root. An app that sets it on <html>
       alone (as language libraries do) gets it mirrored here, at mount and on every change. A
       direction written on the root itself is the app's own and is never touched. */
    var dirMirrored = null;
    function inheritDirection() {
      var above = root.parentElement ? root.parentElement.closest('[dir]') : null;
      var wanted = above ? above.getAttribute('dir') : null;
      if (root.hasAttribute('dir') && root.getAttribute('dir') !== dirMirrored) return;
      dirMirrored = wanted;
      if (wanted) root.setAttribute('dir', wanted); else root.removeAttribute('dir');
    }
    inheritDirection();

    /* ---- multi-select ---- */
    /* One field open at a time. Its list is in the markup, hidden; opening only shows it. */
    function closeMultis(except) {
      qa('.z-multi.is-open', root).forEach(function (m) {
        if (m === except) return;
        m.classList.remove('is-open');
        var t = q('.z-multi-trigger', m), l = q('.z-multi-list', m);
        if (t) { t.classList.remove('is-open'); t.setAttribute('aria-expanded', 'false'); }
        if (l) l.hidden = true;
      });
    }
    /* ---- tooltip ---- */
    var tip = null;
    /* The kit's tooltip shows a control's `data-zad-tooltip`, and the whole text of a table cell
       that was cut short by its width, so nothing shown with an ellipsis is lost. */
    function tipTarget(node) {
      if (!node || !node.closest) return null;
      var named = node.closest('[data-zad-tooltip]');
      if (named) return named;
      var cell = node.closest('.z-table .z-cell');
      return cell && cell.scrollWidth > cell.clientWidth ? cell : null;
    }
    function showTip(target) {
      if (!tip) tip = el('div', 'z-tooltip', null, root);
      tip.textContent = target.getAttribute('data-zad-tooltip') || target.textContent;
      tip.classList.add('is-open'); tip.classList.remove('is-below');
      var r = target.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight, vw = doc.documentElement.clientWidth;
      var top = r.top - th - 8;
      if (top < 4) { top = r.bottom + 8; tip.classList.add('is-below'); }
      tip.style.left = Math.max(4, Math.min(r.left + r.width / 2 - tw / 2, vw - tw - 4)) + 'px';
      tip.style.top = top + 'px';
    }
    function hideTip() { if (tip) tip.classList.remove('is-open'); }

    /* ---- open-page tabs ---- */
    /* The bar's tabs are the pages a person kept there with Ctrl+click (Cmd+click on a Mac) in the
       sidebar, not a history of visits: visiting a page records nothing. Clicking a tab opens its
       page; closing one only takes it out of the bar. A record page lights the tab of the page it
       belongs to (`/contracts/42` is under `/contracts`). Kept across reloads. */
    var tabsKey = 'zad-tabs', tabs = [];
    try { var savedTabs = JSON.parse(localStorage.getItem(tabsKey) || '[]'); if (Array.isArray(savedTabs)) tabs = savedTabs.filter(function (t) { return t && typeof t.href === 'string' && typeof t.label === 'string'; }); } catch (e) {}
    function tabsList() { return q('.z-topbar .z-tabs'); }
    function pageLocation(href) {
      var u;
      try { u = new URL(href, location.href); } catch (e) { return null; }
      return u.origin === location.origin ? { path: u.pathname.replace(/\/+$/, '') || '/', hash: u.hash } : null;
    }
    function tabIsCurrent(tab) {
      var base = pageLocation(tab.href), here = pageLocation(location.href);
      if (!base || !here) return false;
      if (base.hash) return here.hash === base.hash || here.hash.indexOf(base.hash + '/') === 0;
      return here.path === base.path || here.path.indexOf(base.path + '/') === 0;
    }
    function renderTabs() {
      var list = tabsList();
      if (!list) return;
      while (list.firstChild) list.removeChild(list.firstChild);
      tabs.forEach(function (tab) {
        var li = el('li', null, null, list);
        var a = el('a', null, tab.label, li);
        a.href = tab.href;
        if (tabIsCurrent(tab)) a.setAttribute('aria-current', 'page');
        var x = el('button', 'z-tab-close', null, li);
        x.type = 'button';
        x.setAttribute('data-zad-tab-close', '');
        x.setAttribute('aria-label', 'Close ' + tab.label);
        el('i', 'pi pi-times', null, x).setAttribute('aria-hidden', 'true');
      });
    }
    function markCurrentTab() {
      qa('a', tabsList()).forEach(function (a) {
        var tab = tabs.filter(function (t) { return t.href === a.getAttribute('href'); })[0];
        if (tab && tabIsCurrent(tab)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
    }
    function keepTab(href, label) {
      if (!href || href === '#') return false;
      if (tabs.some(function (t) { return t.href === href; })) return false;
      tabs.push({ href: href, label: label });
      try { localStorage.setItem(tabsKey, JSON.stringify(tabs)); } catch (e) {}
      renderTabs();
      return true;
    }
    function closeTab(href) {
      var list = tabsList();
      tabs = tabs.filter(function (t) { return t.href !== href; });
      try { localStorage.setItem(tabsKey, JSON.stringify(tabs)); } catch (e) {}
      renderTabs();
      /* The keyboard goes on from where the closed tab stood: the next tab, or the bar itself. */
      var rest = list ? qa('a', list) : [];
      if (rest.length) rest[0].focus(); else if (list) { list.setAttribute('tabindex', '-1'); list.focus(); }
    }
    /* Heard before anything else in the page: a component framework that routes the click itself
       has already said so (`defaultPrevented`) and only needs the tab kept. */
    on(root, 'click', function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.button !== 0 || e.shiftKey || e.altKey) return;
      var link = e.target.closest('a.z-nav-link, a.z-nav-root-link, a.z-nav-rail-item:not([data-zad-flyout])');
      if (!link) return;
      var href = link.getAttribute('href');
      if (!href || href === '#') return;
      keepTab(href, (q('.z-nav-label, .z-nav-rail-label', link) || link).textContent.trim());
      if (!e.defaultPrevented) { e.preventDefault(); location.href = href; }
    }, true);
    renderTabs();
    on(global, 'hashchange', markCurrentTab);
    on(global, 'popstate', markCurrentTab);

    /* ---- topbar height below the nav breakpoint ---- */
    /* Everything below the bar is placed with `--z-topbar-h`. Below the nav breakpoint the bar
       wraps its open-page tabs onto a second row and is as tall as its content, so its measured
       height is published there, and removed once the window is wide again (an inline value would
       out-rank the kit's own desktop rule for good). */
    var bar = q('.z-topbar');
    if (bar && global.matchMedia) {
      var wrapped = global.matchMedia('(max-width: 959.98px)');
      var publish = function () {
        if (wrapped.matches) root.style.setProperty('--z-topbar-h', bar.offsetHeight + 'px');
        else root.style.removeProperty('--z-topbar-h');
      };
      if (global.ResizeObserver) new ResizeObserver(publish).observe(bar);
      on(global, 'resize', publish);
      on(wrapped, 'change', publish);
      publish();
    }

    /* ---- breadcrumb "stuck" state ---- */
    /* The workspace and the breadcrumb bar are looked up when they are used, not when the pattern
       mounts: a page that renders its own markup after this script loads has neither of them yet. */
    function syncStuck() {
      var ws = q('.z-workspace'), crumbs = q('.z-crumbs');
      if (!ws || !crumbs) return;
      var w = ws.getBoundingClientRect(), c = crumbs.getBoundingClientRect();
      crumbs.classList.toggle('is-stuck', ws.scrollTop > 4 && c.top <= w.top + 1);
    }
    /* Capture, so a workspace rendered later is heard without binding to it. */
    on(root, 'scroll', syncStuck, { passive: true, capture: true });
    on(root, 'zad:navigate', syncStuck);

    /* ---- rail flyout: hover intent (open 120ms, close grace 250ms) ---- */
    var flyTimer = null, closeTimer = null, flyItem = null;
    function placeFlyout(item) {
      var flyout = q('.z-nav-flyout');
      var src = document.getElementById(item.getAttribute('data-zad-flyout') || '');
      if (!flyout || !src) return;
      var panel = q('.z-nav-panel', flyout);
      flyout.style.setProperty('--z-nav-columns', item.getAttribute('data-zad-cols') || '1');
      /* Copied, not moved: a list that was shown once must still be in its source the next time
         the same module is hovered, or the flyout opens empty. */
      if (panel) panel.replaceChildren.apply(panel, Array.prototype.map.call(src.childNodes, function (node) { return node.cloneNode(true); }));
      var head = q('.z-nav-flyout-header', flyout);
      if (head) { var ic = q('.pi', head), lb = q('span', head); if (ic && q('.z-nav-rail-icon', item)) ic.className = q('.z-nav-rail-icon', item).className; if (lb) lb.textContent = (q('.z-nav-rail-label', item) || item).textContent.trim(); }
      flyout.classList.add('is-open');
      flyout.style.top = '0px';
      var r = item.getBoundingClientRect(), fr = flyout.getBoundingClientRect();
      var barH = parseFloat(getComputedStyle(root).getPropertyValue('--z-topbar-h')) || 80;
      var top = Math.max(barH, Math.min(r.top - 8, innerHeight - fr.height - 8));
      flyout.style.top = top + 'px';
      /* Beside the rail, on the side it is on: after it in the reading direction. A physical
         `right + 8` is the far side of the screen on a right-to-left page. */
      var rtl = (root.getAttribute('dir') || doc.documentElement.dir) === 'rtl';
      flyout.style.insetInlineStart = Math.round(rtl ? innerWidth - r.left + 8 : r.right + 8) + 'px';
      flyout.style.setProperty('--z-arrow-top', Math.round(r.top + r.height / 2 - top) + 'px');
      flyItem = item;
      qa('.z-nav-rail-item.is-open', root).forEach(function (i) { if (i !== item) i.classList.remove('is-open'); });
      item.classList.add('is-open'); item.setAttribute('aria-expanded', 'true');
    }
    function hideFlyout() {
      var flyout = q('.z-nav-flyout');
      if (!flyout) return;
      clearTimeout(flyTimer); clearTimeout(closeTimer);
      flyout.classList.remove('is-open');
      if (flyItem) { flyItem.classList.remove('is-open'); flyItem.setAttribute('aria-expanded', 'false'); flyItem = null; }
    }
    function flyoutActive() { return mode() === 'slim' || mode() === 'slim-plus'; }
    on(root, 'mouseover', function (e) {
      if (!flyoutActive()) return;
      /* Only an item with a flyout of its own opens one: the root links (Dashboard, a one-page
         section) go straight to a page, and must not show the previous module's pages under their name. */
      var item = e.target.closest('.z-nav-rail-item[data-zad-flyout]');
      var inFlyout = !!e.target.closest('.z-nav-flyout');
      /* The rail item and its flyout are one zone. Arriving anywhere in it cancels the closing that
         was started while the pointer crossed the space between the two: before, the flyout shut
         a moment after it opened, or while it was being read. */
      if (item || inFlyout) clearTimeout(closeTimer);
      if (inFlyout) { clearTimeout(flyTimer); return; }
      if (item) {
        clearTimeout(flyTimer);
        if (item !== flyItem) flyTimer = setTimeout(function () { placeFlyout(item); }, 120);
        return;
      }
      /* Anywhere else, the open flyout is given a moment of grace, so a pointer that slips off
         and comes back does not make it flicker. */
      if (q('.z-nav-flyout.is-open')) { clearTimeout(flyTimer); if (!withinReach(e)) closeTimer = setTimeout(hideFlyout, 250); }
    });

    /* ---- the way from an item to its flyout ----
       The item and its flyout are one zone, but the flyout is not always beside its item: a tall one is
       clamped to stay inside the window and can sit lower or higher than the row that opened it. A pointer
       walking straight from the item to the flyout then crosses the page, never the flyout, and the old
       rule (close once the pointer is anywhere else) shut it before the pointer arrived. The zone is the
       whole span between the two; it closes only once the pointer has left that span for a moment. */
    function withinReach(e) {
      var f = q('.z-nav-flyout.is-open');
      if (!f) return false;
      var pad = 16, fr = f.getBoundingClientRect(), it = flyItem ? flyItem.getBoundingClientRect() : fr;
      return e.clientX >= Math.min(fr.left, it.left) - pad && e.clientX <= Math.max(fr.right, it.right) + pad
        && e.clientY >= Math.min(fr.top, it.top) - pad && e.clientY <= Math.max(fr.bottom, it.bottom) + pad;
    }
    on(root, 'mousemove', function (e) {
      if (!flyoutActive() || !q('.z-nav-flyout.is-open')) return;
      clearTimeout(closeTimer);
      if (!withinReach(e)) closeTimer = setTimeout(hideFlyout, 250);
    }, { passive: true });

    /* ---- overlay edge strip: resting on it opens the drawer (hover intent,
       like the rail flyout). The strip is styled but was never wired. ---- */
    var edgeOpen = null, edgeClose = null;
    on(root, 'mouseover', function (e) {
      if (mode() !== 'overlay') { clearTimeout(edgeOpen); clearTimeout(edgeClose); return; }
      clearTimeout(edgeClose);
      if (e.target.closest('.z-nav-edge')) {
        clearTimeout(edgeOpen);
        edgeOpen = setTimeout(function () { openDrawer(null); }, 150);
        return;
      }
      if (!e.target.closest('.z-nav-drawer')) {
        clearTimeout(edgeOpen);
        edgeClose = setTimeout(closeDrawer, 400);
      }
    });

    /* ---- delegated events ---- */
    on(root, 'click', function (e) {
      var t;
      if ((t = e.target.closest('.z-nav-heading-toggle'))) { e.preventDefault(); toggleNear(t); return; }
      if ((t = e.target.closest('.z-nav-module > .z-nav-header'))) { if (!e.target.closest('a')) { e.preventDefault(); toggleNear(t); } return; }
      if ((t = e.target.closest('.z-nav-star'))) { e.preventDefault(); e.stopPropagation(); t.classList.toggle('is-on'); t.setAttribute('aria-pressed', String(t.classList.contains('is-on'))); return; }
      if ((t = e.target.closest('.z-nav-rail-item')) && flyoutActive()) {
        /* An item with a flyout opens it; a root link (Dashboard, a one-page section) is sent on its way. */
        if (t.hasAttribute('data-zad-flyout')) { e.preventDefault(); clearTimeout(flyTimer); placeFlyout(t); return; }
        if ((t.getAttribute('href') || '#') === '#') e.preventDefault();
        activate(t); return;
      }
      if ((t = e.target.closest('.z-nav-rail-item'))) { var a = q('a', t); if (mode() === 'overlay') { e.preventDefault(); openDrawer(t); } else if (a && (a.getAttribute('href') || '#') === '#') { e.preventDefault(); } if (a) activate(a); else if (t.hasAttribute('href') && (t.getAttribute('href') || '#') !== '#') activate(t); qa('.z-nav-rail-item.is-selected', root).forEach(function (i) { i.classList.remove('is-selected'); }); t.classList.add('is-selected'); return; }
      if ((t = e.target.closest('.z-nav-link, .z-nav-root-link'))) {
        if ((t.getAttribute('href') || '#') === '#') e.preventDefault();
        activate(t); closeSheet(); closeDrawer(); closePopovers();
        root.dispatchEvent(new CustomEvent('zad:navigate', { bubbles: true, detail: { href: t.getAttribute('href'), label: (q('.z-nav-label', t) || t).textContent.trim() } }));
        return;
      }
      if ((t = e.target.closest('.z-menu-button'))) { e.preventDefault(); root.hasAttribute('data-zad-sheet') ? closeSheet() : openSheet(); return; }
      if ((t = e.target.closest('.z-sheet-mask'))) { closeSheet(); return; }
      if ((t = e.target.closest('[data-zad-sheet-close]'))) { closeSheet(); return; }
      if ((t = e.target.closest('.z-overlay-mask'))) { closeDrawer(); return; }
      if ((t = e.target.closest('[data-zad-drawer-close]'))) { closeDrawer(); return; }
      /* Dock arrow: docked <-> overlay. The docked mode is remembered. */
      if ((t = e.target.closest('.z-dock-arrow, [data-zad-dock-toggle]'))) { e.preventDefault(); dockToggle(); return; }
      if ((t = e.target.closest('[data-zad-nav-cycle]'))) { e.preventDefault(); var i = MODES.indexOf(mode()); setMode(MODES[(i + 1) % MODES.length]); return; }
      if ((t = e.target.closest('.z-dock-option'))) { e.preventDefault(); setMode(t.getAttribute('data-zad-mode') || 'full'); closePopovers(); return; }
      if ((t = e.target.closest('.z-dock-swatch'))) { e.preventDefault(); setNavTheme(!root.classList.contains('zad-nav-primary')); return; }
      if ((t = e.target.closest('[data-zad-toggle="theme"]'))) { e.preventDefault(); setTheme(!root.classList.contains('zad-dark')); return; }
      if ((t = e.target.closest('[data-zad-toggle="fullscreen"]'))) { e.preventDefault(); document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); return; }
      if ((t = e.target.closest('[data-zad-popover]'))) { e.preventDefault(); e.stopPropagation(); togglePopover(t); return; }
      if ((t = e.target.closest('[data-zad-popover-close]'))) { e.preventDefault(); closePopovers(); return; }
      /* Closing a tab only takes it out of the bar: the page stays as it is. */
      if ((t = e.target.closest('[data-zad-tab-close]'))) { e.preventDefault(); e.stopPropagation(); var closedTab = q('a', t.closest('li')); if (closedTab) closeTab(closedTab.getAttribute('href')); return; }
      /* A tab is a real link to its page; a framework that routes links hears it through the event. */
      if ((t = e.target.closest('.z-topbar .z-tabs > li > a'))) {
        root.dispatchEvent(new CustomEvent('zad:navigate', { bubbles: true, detail: { href: t.getAttribute('href'), label: t.textContent.trim() } }));
        return;
      }
      if ((t = e.target.closest('.z-search'))) { e.preventDefault(); var sb = q('[data-zad-popover="search"]'); if (sb) togglePopover(sb); else if (t.tagName !== 'INPUT') { var inp = q('input', t); if (inp) inp.focus(); } return; }
      if ((t = e.target.closest('[data-zad-tab]'))) { e.preventDefault(); qa('.z-tab', root).forEach(function (x) { x.classList.remove('is-active'); x.removeAttribute('aria-selected'); }); t.classList.add('is-active'); t.setAttribute('aria-selected', 'true');
        qa('.z-panel', root).forEach(function (p) { p.hidden = p.id !== t.getAttribute('data-zad-tab'); }); return; }
      if ((t = e.target.closest('[data-zad-seg]'))) { var grp = t.closest('.z-seg'); qa('.z-seg-item', grp).forEach(function (x) { x.classList.remove('is-checked'); x.setAttribute('aria-pressed', 'false'); }); t.classList.add('is-checked'); t.setAttribute('aria-pressed', 'true');
        grp.dispatchEvent(new CustomEvent('zad:segment', { bubbles: true, detail: { value: t.getAttribute('data-zad-seg') } })); return; }
      if ((t = e.target.closest('.z-multi-trigger'))) {
        e.preventDefault(); e.stopPropagation();
        var multi = t.closest('.z-multi'), willOpen = !multi.classList.contains('is-open');
        closeMultis(willOpen ? multi : null); closePopovers();
        multi.classList.toggle('is-open', willOpen); t.classList.toggle('is-open', willOpen); t.setAttribute('aria-expanded', String(willOpen));
        var multiList = q('.z-multi-list', multi); if (multiList) multiList.hidden = !willOpen;
        return;
      }
      /* Choosing inside the field is not a click outside it. */
      if (e.target.closest('.z-multi')) return;
      if ((t = e.target.closest('[data-zad-dialog-open]'))) { e.preventDefault(); var toOpen = doc.getElementById(t.getAttribute('data-zad-dialog-open')); if (toOpen) openDialog(toOpen); return; }
      if ((t = e.target.closest('[data-zad-dialog-close]'))) { e.preventDefault(); closeDialog(t.closest('.z-dialog-mask')); t.dispatchEvent(new CustomEvent('zad:dialogclose', { bubbles: true })); return; }
      if ((t = e.target.closest('.z-dialog-mask.is-open')) && e.target === t && !t.hasAttribute('data-zad-static')) { closeDialog(t); t.dispatchEvent(new CustomEvent('zad:dialogclose', { bubbles: true })); return; }
      if (!e.target.closest('.z-popover')) closePopovers();
      closeMultis();
    });

    on(root, 'keydown', function (e) {
      if (e.key === 'Escape') { closePopovers(); closeMultis(); closeSheet(); closeDrawer(); hideTip(); hideFlyout(); }
    });
    on(document, 'click', function (e) { if (!root.contains(e.target)) { closePopovers(); hideTip(); } });
    on(root, 'mouseover', function (e) { var t = tipTarget(e.target); if (t) showTip(t); });
    on(root, 'mouseout', function (e) { if (tipTarget(e.target)) hideTip(); });
    on(root, 'focusin', function (e) { var t = tipTarget(e.target); if (t) showTip(t); });
    on(root, 'focusout', hideTip);

    on(document, 'keydown', function (e) {
      var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName) || (document.activeElement && document.activeElement.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); var sb = q('[data-zad-popover="search"]'); if (sb) { togglePopover(sb); var i = q('input', document.getElementById('search')); if (i) i.focus(); } else { var s = q('.z-search input') || q('.z-search'); if (s) s.focus(); } }
      else if (e.key === '/' && !typing) { var s2 = q('.z-search input') || q('.z-search'); if (s2) { e.preventDefault(); s2.focus(); } }
    });

    on(window, 'resize', closeSheet);

    /* ---- count-up ---- */
    function countUp(node) {
      var target = parseFloat(node.getAttribute('data-zad-count')), cur = node.getAttribute('data-zad-currency'), fmt = node.getAttribute('data-zad-format') || 'compact';
      var render = function (v) { node.textContent = fmt === 'money' ? money(v, cur) : fmt === 'int' ? Math.round(v).toLocaleString('en-US') : compact(v); };
      if (reduceMotion || !('animate' in node)) { render(target); return; }
      node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, fill: 'both' });
      var t0 = performance.now(), dur = 900;
      (function step(t) { var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); render(target * e); if (p < 1) requestAnimationFrame(step); })(t0);
    }
    qa('[data-zad-count]').forEach(countUp);

    /* ---- auto-render charts declared in markup -------
       <div class="z-kpi-spark" data-zad-spark="1,2,3" data-zad-color="#00d492"></div>
       <div data-zad-donut='[{"label":"A","value":5,"color":"#00a6f4"}]' data-zad-center="7.3K" data-zad-center-label="Total"></div>
       <div class="z-chart" data-zad-lines='<series json>' data-zad-labels='["Jan",…]' data-zad-height="320"></div>
       <div class="z-chart" data-zad-bars='<data json>'></div> */
    qa('[data-zad-spark]').forEach(function (h) { Charts.spark(h, h.getAttribute('data-zad-spark').split(',').map(Number), h.getAttribute('data-zad-color') || css('--z-primary', '#0ea5e9')); });
    qa('[data-zad-donut]').forEach(function (h) { Charts.donut(h, JSON.parse(h.getAttribute('data-zad-donut')), { center: { value: h.getAttribute('data-zad-center'), label: h.getAttribute('data-zad-center-label') } }); });
    qa('[data-zad-lines]').forEach(function (h) { Charts.lines(h, JSON.parse(h.getAttribute('data-zad-lines')), JSON.parse(h.getAttribute('data-zad-labels') || '[]'), { height: +h.getAttribute('data-zad-height') || 320 }); });
    qa('[data-zad-bars]').forEach(function (h) { Charts.bars(h, JSON.parse(h.getAttribute('data-zad-bars')), { height: +h.getAttribute('data-zad-height') || 256, seriesLabel: h.getAttribute('data-zad-series-label') || '', previousLabel: h.getAttribute('data-zad-previous-label') || '' }); });

    /* ---- dialogs ---- */
    /* The dimmed layer a dialog stands on is a direct child of the root. Rendered inside a sticky,
       animated or scrolling part of a page, it is held under the menu and the top bar instead.
       The keyboard side: focus goes to the first field on open and back where it was on close, Tab
       stays inside, and Escape closes the front dialog only; one opened from another leaves it be.
       Opened with `[data-zad-dialog-open="id"]`, closed with `[data-zad-dialog-close]`, Escape or
       the mask itself (`data-zad-static` on the mask keeps that from closing it). */
    var openDialogs = [];
    function stopsOf(dialog) {
      return qa('input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled):not([tabindex="-1"]), a[href], [tabindex="0"]', dialog)
        .filter(function (node) { return node.checkVisibility ? node.checkVisibility() : true; });
    }
    function openDialog(mask) {
      var dialog = q('.z-dialog', mask);
      if (!dialog) return;
      mask._zadReturnFocus = doc.activeElement;
      mask.classList.add('is-open');
      root.setAttribute('data-zad-dialog', 'open');
      if (!dialog.hasAttribute('tabindex')) dialog.setAttribute('tabindex', '-1');
      qa('.z-dialog-mask.is-open', root).forEach(function (other) { if (other !== mask && openDialogs.indexOf(other) === -1) openDialogs.push(other); });
      if (openDialogs.indexOf(mask) === -1) openDialogs.push(mask); else { openDialogs.splice(openDialogs.indexOf(mask), 1); openDialogs.push(mask); }
      if (q(':scope > form', dialog) || dialog.classList.contains('z-dialog-form')) fitForm(dialog);
      closePopovers(); hideFlyout();
      setTimeout(function () {
        if (openDialogs[openDialogs.length - 1] !== mask || dialog.contains(doc.activeElement)) return;
        var body = q('.z-dialog-body', dialog), stops = body ? stopsOf(body) : [];
        (stops[0] || dialog).focus();
      }, 30);
    }
    function closeDialog(mask) {
      mask.classList.remove('is-open');
      var at = openDialogs.indexOf(mask);
      if (at > -1) openDialogs.splice(at, 1);
      if (!openDialogs.length) root.removeAttribute('data-zad-dialog');
      root.classList.remove('zad-blocked');
      var back = mask._zadReturnFocus;
      if (back && back.focus) back.focus();
    }
    function keepFocusInside(event, dialog) {
      var stops = stopsOf(dialog), first = stops[0], last = stops[stops.length - 1], active = doc.activeElement;
      if (!first || !last) { event.preventDefault(); return; }
      var outside = !dialog.contains(active) || active === dialog;
      if (event.shiftKey ? outside || active === first : !dialog.contains(active) || active === last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
    on(doc, 'keydown', function (e) {
      var mask = openDialogs[openDialogs.length - 1];
      var dialog = mask ? q('.z-dialog', mask) : null;
      if (!dialog || e.defaultPrevented) return;
      if (e.key === 'Tab') keepFocusInside(e, dialog);
      else if (e.key === 'Escape' && !mask.hasAttribute('data-zad-busy')) { e.preventDefault(); closeDialog(mask); mask.dispatchEvent(new CustomEvent('zad:dialogclose', { bubbles: true })); }
    });

    /* ---- a form's dialog: the size follows the number of fields ---- */
    /* Up to five fields: the kit's own dialog. Six to nine get twice the width, ten or more the
       whole screen, with the page behind it held still. Counted from what is rendered, so call it
       after the form is in the dialog and again when it reveals or hides fields. */
    var FULLSCREEN_FROM_FIELDS = 10, DOUBLE_FROM_FIELDS = 6;
    function fitForm(dialog) {
      if (!dialog) return 'regular';
      var body = q('.z-dialog-body', dialog) || dialog;
      var count = qa('input:not([type="hidden"]):not([type="submit"]), select, textarea, [data-zad-field-placeholder]', body).length;
      var size = count >= FULLSCREEN_FROM_FIELDS ? 'fullscreen' : count >= DOUBLE_FROM_FIELDS ? 'double' : 'regular';
      dialog.classList.toggle('z-dialog--double', size === 'double');
      dialog.classList.toggle('z-dialog--fullscreen', size === 'fullscreen');
      root.classList.toggle('zad-blocked', size === 'fullscreen');
      return size;
    }

    /* ---- public API ---- */
    root.ZadUI = {
      setTheme: setTheme, setMode: setMode, setNavTheme: setNavTheme,
      activate: activate, closePopovers: closePopovers,
      popover: function (id, open) { var p = document.getElementById(id), b = q('[data-zad-popover="' + id + '"]'); if (p) { closePopovers(open ? p : null); p.classList.toggle('is-open', open !== false); if (b) { b.setAttribute('aria-expanded', String(open !== false)); if (open !== false) anchorBarPopover(b, p); } } },
      /* The open-page tabs: `keep(href, label)` adds one (a plain Ctrl+click on a sidebar link does this by itself), `close(href)` removes one, `list()` reads them. */
      tabs: { list: function () { return tabs.slice(); }, keep: keepTab, close: closeTab },
      /* The tooltip the kit's charts use, for a chart drawn by another library. `lines`: [{label, value, color?}]. */
      chartTip: { show: showChartTip, hide: hideChartTip },
      fitForm: fitForm,
      /* `dialog.open(mask)` / `dialog.close(mask)` for a dialog a framework opens itself; `zad:dialogclose` fires on the mask when one is closed from the page. */
      dialog: { open: openDialog, close: closeDialog },
      toast: function (msg, opts) {
        opts = opts || {};
        var host = q('.z-toasts') || el('div', 'z-toasts', null, root);
        var t = el('div', 'z-toast z-toast-' + (opts.severity || 'info'));
        el('i', 'pi ' + ({ info: 'pi-info-circle', success: 'pi-check-circle', warn: 'pi-exclamation-triangle', danger: 'pi-times-circle' }[opts.severity || 'info'] || 'pi-info-circle'), null, t);
        var body = el('div', 'z-toast-body', null, t); if (opts.summary) el('b', null, opts.summary, body); el('span', null, msg, body);
        var x = el('button', 'z-toast-close pi pi-times', null, t); x.type = 'button'; x.setAttribute('aria-label', 'Dismiss');
        on(x, 'click', function () { t.remove(); });
        host.appendChild(t);
        setTimeout(function () { t.remove(); }, opts.life || 4000);
      },
      charts: Charts
    };
    syncStuck();
    return root.ZadUI;
  }

  global.ZadCharts = Charts;
  global.ZadUI = { mount: mount, compact: compact, money: money, version: '1.1.0' };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { mount(document.querySelector('.zad')); });
    else mount(document.querySelector('.zad'));
  }
})(typeof window !== 'undefined' ? window : this);
