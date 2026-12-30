/* ============================================================================
   Zad UI Pattern - reference renderer  (OPTIONAL helper)
   Builds the navigation markup from a plain JSON model. This is the single
   source of truth for the nav markup: plain-HTML / server-rendered apps can use
   it as-is; component frameworks port the exact same structure (see shell.md).

   Model:
   {
     labels: { star: 'Keep {label} in Quick access', unstar: 'Remove {label} from Quick access' },
     roots: [{ label: 'Home', icon: 'pi-home', href: '/', active: false },
             { label: 'Reports', icon: 'pi-chart-bar', href: '/reports' }],   // Home, then each section of ONE page
     quick: { label: 'Quick access', items: [{ label, icon, href, fav }], empty: 'Star a page to keep it here.' },
     modules: [{                                                                // each section of SEVERAL pages
       label: 'Accounting', icon: 'pi-book', open: true, active: true,
       loose: [{ label: 'Dashboard', icon: 'pi-chart-pie', href: '/accounting', active: true }],
       sections: [{ label: 'Transactions', open: true, count: 4, items: [{ label, icon, href, fav }] }]
     }]
   }

   Order of the full sidebar: Home, Quick access, the one-page sections, then the
   sections that unfold. In the slim rails Quick access is an item of its own
   right after Home, with the starred pages in its flyout.
   ============================================================================ */
(function (global) {
  'use strict';

  function h(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function icon(name, cls) { var i = h('i', 'pi pi-' + String(name).replace(/^pi-/, '') + (cls ? ' ' + cls : '')); i.setAttribute('aria-hidden', 'true'); return i; }
  function named(pattern, label) { return String(pattern || 'Favourite {label}').replace('{label}', label); }

  function starLabel(model, item) {
    var labels = model.labels || {};
    return item.fav ? named(labels.unstar, item.label) : named(labels.star, item.label);
  }

  /* A page kept in Quick access is marked there alone: lit twice, it reads as two pages. */
  function row(item, model, inModule) {
    var active = !!item.active && !(inModule && item.fav);
    var row = h('div', 'z-nav-row' + (active ? ' is-active' : ''));
    var a = h('a', 'z-nav-link' + (active ? ' is-active' : ''));
    a.href = item.href || '#';
    if (active) a.setAttribute('aria-current', 'page');
    a.appendChild(icon(item.icon || 'pi-bookmark', 'z-nav-icon'));
    a.appendChild(h('span', 'z-nav-label', item.label));
    row.appendChild(a);
    if (item.fav != null || item.fav !== false) {
      var star = h('button', 'z-nav-star' + (item.fav ? ' is-on' : ' is-quiet'));
      star.type = 'button';
      star.setAttribute('aria-label', starLabel(model, item));
      star.setAttribute('aria-pressed', String(!!item.fav));
      star.appendChild(icon(item.fav ? 'pi-star-fill' : 'pi-star'));
      row.appendChild(star);
    }
    return row;
  }
  function list(items, model, inModule) {
    var l = h('div', 'z-nav-list');
    (items || []).forEach(function (it) {
      if (it.items) { // one nested level
        l.appendChild(row(it, model, inModule));
        var wrap = h('div', 'z-nav-indent');
        var sub = list(it.items, model, inModule);
        wrap.appendChild(sub);
        l.appendChild(wrap);
      } else l.appendChild(row(it, model, inModule));
    });
    return l;
  }
  function section(sec, model, after) {
    var s = h('div', 'z-nav-section' + (after ? ' z-nav-section--after-section' : ''));
    var btn = h('button', 'z-nav-heading-toggle');
    btn.type = 'button';
    btn.setAttribute('aria-expanded', String(!!sec.open));
    btn.appendChild(h('span', 'z-nav-heading-text', sec.label));
    if (sec.count != null) btn.appendChild(h('span', 'z-nav-count', String(sec.count)));
    btn.appendChild(icon('pi-angle-down', 'z-nav-chevron'));
    var box = h('div', 'z-nav-collapsible' + (sec.open ? ' is-open' : ''));
    var inner = h('div', 'z-nav-collapsible-inner');
    inner.appendChild(list(sec.items, model, true));
    box.appendChild(inner);
    s.appendChild(btn); s.appendChild(box);
    return s;
  }
  function modulePanel(mod, model) {
    var m = h('div', 'z-nav-module' + (mod.open ? ' is-open' : ''));
    var head = h('button', 'z-nav-header');
    head.type = 'button';
    head.setAttribute('aria-expanded', String(!!mod.open));
    var title = h('span', 'z-nav-module-title' + (mod.active ? ' is-active' : ''));
    title.appendChild(icon(mod.icon || 'pi-folder', 'z-nav-icon'));
    title.appendChild(h('span', 'z-nav-label', mod.label));
    head.appendChild(title);
    head.appendChild(icon('pi-angle-down'));
    var body = h('div', 'z-nav-header-body');
    var box = h('div', 'z-nav-collapsible' + (mod.open ? ' is-open' : ''));
    var inner = h('div', 'z-nav-collapsible-inner');
    if (mod.loose && mod.loose.length) {
      var loose = h('div', 'z-nav-section z-nav-section--loose');
      loose.appendChild(list(mod.loose, model, true));
      inner.appendChild(loose);
    }
    (mod.sections || []).forEach(function (sec, i) { inner.appendChild(section(sec, model, i > 0 || !!(mod.loose && mod.loose.length))); });
    box.appendChild(inner);
    body.appendChild(box);
    m.appendChild(head); m.appendChild(body);
    return m;
  }

  /* Sections-only panel, used by the rail flyout (no module row above it). */
  function flyoutPanel(mod, model) {
    var p = h('div', 'z-nav-panel');
    var loose = mod.loose || [];
    if (loose.length) {
      var l = h('div', 'z-nav-section z-nav-section--loose');
      l.appendChild(list(loose, model, true));
      p.appendChild(l);
    }
    (mod.sections || []).forEach(function (sec, i) { p.appendChild(section(sec, model, i > 0 || loose.length > 0)); });
    return p;
  }

  /* The starred pages, as a list of their own: in the full sidebar and in the rail's flyout. */
  function quickList(q, model) {
    var l = list(q.items || [], model, false);
    l.classList.add('z-nav-quick-list');
    if (!(q.items || []).length && q.empty) {
      var note = h('p', 'z-nav-quick-empty', q.empty);
      l.appendChild(note);
    }
    return l;
  }

  function vertical(model, extraClass) {
    var v = h('div', 'z-nav-menu z-nav-vertical' + (extraClass ? ' ' + extraClass : ''));
    var nav = h('nav');
    nav.setAttribute('aria-label', 'Main');
    var roots = h('div', 'z-nav-root-links');
    var top = (model.roots || []);
    /* Home first, Quick access directly under it, then the one-page sections: the place Quick
       access has always had, and apart from Home. */
    top.forEach(function (r, index) {
      var a = h('a', 'z-nav-root-link' + (r.active ? ' is-active' : ''));
      a.href = r.href || '#';
      if (r.active) a.setAttribute('aria-current', 'page');
      a.appendChild(icon(r.icon || 'pi-home', 'z-nav-icon'));
      a.appendChild(h('span', 'z-nav-label', r.label));
      roots.appendChild(a);
      if (index === 0 && model.quick) roots.appendChild(quickBlock(model.quick, model));
    });
    if (!top.length && model.quick) roots.appendChild(quickBlock(model.quick, model));
    nav.appendChild(roots);
    var mods = h('div', 'z-nav-accordion');
    (model.modules || []).forEach(function (mod) { mods.appendChild(modulePanel(mod, model)); });
    nav.appendChild(mods);
    v.appendChild(nav);
    return v;
  }
  function quickBlock(q, model) {
    /* A fragment: the header and its box sit directly under the root links, as the kit's CSS expects. */
    var part = document.createDocumentFragment();
    var head = h('button', 'z-nav-quick-header');
    head.type = 'button';
    head.setAttribute('aria-expanded', String(!!q.open));
    head.appendChild(icon(q.icon || 'pi-star-fill', 'z-nav-icon'));
    head.appendChild(h('span', 'z-nav-label', q.label));
    if (q.items && q.items.length) head.appendChild(h('span', 'z-nav-count', String(q.items.length)));
    head.appendChild(icon('pi-angle-down', 'z-nav-chevron'));
    part.appendChild(head);
    var box = h('div', 'z-nav-collapsible' + (q.open ? ' is-open' : ''));
    var inner = h('div', 'z-nav-collapsible-inner');
    inner.appendChild(quickList(q, model));
    box.appendChild(inner);
    part.appendChild(box);
    return part;
  }

  function rail(model) {
    var r = h('div', 'z-nav-rail');
    var scroll = h('div', 'z-nav-scroll');
    var listEl = h('div', 'z-nav-rail-list');
    var panels = h('div');
    var quick = model.quick;
    var quickSelected = !!quick && (quick.items || []).some(function (it) { return it.active; });
    var quickItem = null;
    if (quick) {
      var qid = 'z-fly-quick';
      quickItem = railItem({ label: quick.label, icon: quick.icon || 'pi-star-fill', selected: quickSelected, panel: qid });
      quickItem.setAttribute('aria-haspopup', 'true');
      var qSrc = h('div', 'z-nav-panel');
      qSrc.id = qid; qSrc.setAttribute('hidden', '');
      qSrc.appendChild(quickList(quick, model));
      panels.appendChild(qSrc);
    }
    var roots = (model.roots || []).slice();
    for (var i = 0; i < roots.length; i++) {
      // The one-page links come after Quick access, as they do in the full sidebar.
      if (i === 1 && quickItem) listEl.appendChild(quickItem);
      listEl.appendChild(railItem({ label: roots[i].label, icon: roots[i].icon, href: roots[i].href || '#', selected: !!roots[i].active && !quickSelected, noPanel: true }));
    }
    if (quickItem && roots.length < 2) listEl.appendChild(quickItem);
    (model.modules || []).forEach(function (mod, index) {
      var id = 'z-fly-' + index;
      // A page kept in Quick access lights that item, not the section it also hangs under.
      var item = railItem({ label: mod.label, icon: mod.icon, selected: !!mod.active && !quickSelected, panel: id, cols: mod.cols });
      item.setAttribute('aria-haspopup', 'true');
      listEl.appendChild(item);
      var src = flyoutPanel(mod, model);
      src.id = id; src.setAttribute('hidden', '');
      panels.appendChild(src);
    });
    scroll.appendChild(listEl);
    r.appendChild(scroll); r.appendChild(panels);
    return r;
  }
  /* An item with a flyout is a button; a one-page link (Home, a section of one page) is a real
     link, so in the slim sidebars it goes to its page like any other link. */
  function railItem(mod) {
    var cls = 'z-nav-rail-item' + (mod.selected ? ' is-selected' : '');
    var b = mod.panel ? h('button', cls) : h('a', cls);
    if (mod.panel) {
      b.type = 'button';
      b.setAttribute('data-zad-flyout', mod.panel);
      b.setAttribute('aria-expanded', 'false');
    } else {
      b.href = mod.href || '#';
      if (mod.selected) b.setAttribute('aria-current', 'page');
    }
    if (mod.cols) b.setAttribute('data-zad-cols', String(mod.cols));
    b.appendChild(icon(mod.icon || 'pi-folder', 'z-nav-rail-icon'));
    b.appendChild(h('span', 'z-nav-rail-label', mod.label));
    return b;
  }

  function render(root, model) {
    model = model || {};
    ['z-nav-static', 'z-nav-drawer-body', 'z-nav-sheet-body'].forEach(function (slot) {
      var host = root.querySelector('[data-zad-nav-slot="' + slot + '"]');
      if (!host) return;
      while (host.firstChild) host.removeChild(host.firstChild);
      host.appendChild(vertical(model));
    });
    var railHost = root.querySelector('[data-zad-nav-slot="rail"]');
    if (railHost) { while (railHost.firstChild) railHost.removeChild(railHost.firstChild); railHost.appendChild(rail(model)); }
  }

  global.ZadRender = { nav: render };
})(typeof window !== 'undefined' ? window : this);
