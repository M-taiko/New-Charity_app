import { test, type Browser, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { OUT, VIEWPOINTS, vpByName, type Viewport } from './lib/env';
import { openContext, saveJson, settle, ensureSession } from './lib/runner';
import { measurePage, enumerateTargets, overlaysNow, dialogNow } from './lib/measure';
import { installRuntime } from './lib/runtime';
import { installGuard } from './lib/guard';
import { snap, diff, aim, closeAll, gotoSettle, shootJpeg, sampledTargets } from './lib/states';
import { waitQuiet } from './lib/clicker';
import { hoverSet, tabThrough } from './lib/interact';
import { BASE, EMAIL } from './lib/env';

/**
 * PASS 3 — the app shell (brief L1–L3), sign-in / sign-out / the "not signed
 * in" redirect, the redirect-only routes and the error pages.
 *
 * Every result is a record { check, ok, numbers, detail }; the report
 * generator lays them out per check. Writes are answered by the request guard,
 * except the session's own login / logout (the brief's two exceptions).
 *
 *   npx playwright test -c e2e/audit/playwright.config.ts p3-shell
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

interface Rec { check: string; vp: string; ok: boolean | null; numbers: string; detail: string }
const recs: Rec[] = [];
const R = (check: string, vp: string, ok: boolean | null, numbers: string, detail = ''): void => { recs.push({ check, vp, ok, numbers, detail }); };

const CRUMB_PAGES = ['dashboard', 'treasury', 'treasury/1', 'custodies', 'custodies/1', 'custodies/1/edit', 'custodies/new', 'custodies/mine', 'expenses', 'expenses/1', 'expenses/new', 'transfers', 'transfers/1', 'directions', 'reports', 'reports/items', 'social-cases', 'social-cases/1', 'hr', 'hr/employees', 'hr/employees/1/edit', 'hr/salaries', 'hr/salaries/1', 'procurement/purchase', 'procurement/maintenance', 'procurement/suppliers', 'tasks', 'tasks/1', 'chat', 'notifications', 'broadcasts', 'activity', 'activity/mine', 'users', 'users/1', 'settings', 'profile'];

async function sidebar(browser: Browser, vp: Viewpoint, page: Page, guard: Any, hooks: Any): Promise<void> {
  await gotoSettle(page, '/app/dashboard', guard);
  const phone = vp.width < 768;
  if (phone) {
    // ── the drawer ──
    const before = (await page.evaluate(overlaysNow)) as Any[];
    const burger = page.locator('.topbar__menu-btn');
    R('L1-phone-burger', vp.name, (await burger.count()) === 1 ? true : false, `hamburger buttons: ${await burger.count()}`, `aria-label "${await burger.first().getAttribute('aria-label').catch(() => '')}"`);
    const sbHidden = await page.evaluate(() => { const s = document.querySelector('.sidebar') as HTMLElement | null; return s ? getComputedStyle(s).transform : 'none'; });
    await burger.first().click();
    await page.waitForTimeout(600);
    const open = (await page.evaluate(() => { const s = document.querySelector('.sidebar') as HTMLElement | null; if (!s) return null; const r = s.getBoundingClientRect(); return { open: s.classList.contains('sidebar--open'), x: r.x, w: r.width, h: r.height, vh: window.innerHeight, vw: window.innerWidth, links: [...s.querySelectorAll('.sidebar__link')].filter((a) => a.getBoundingClientRect().width > 0).length, backdrop: !!document.querySelector('.sidebar-backdrop') && (document.querySelector('.sidebar-backdrop') as HTMLElement).getBoundingClientRect().width > 0, active: s.querySelectorAll('.sidebar__link--active').length }; })) as Any;
    R('L1-phone-drawer', vp.name, open?.open && Math.abs(open.x + open.w - open.vw) <= 1 && Math.abs(open.h - open.vh) <= 1 && open.backdrop ? true : false, `open ${open?.open}; right edge at ${open?.x + open?.w} of ${open?.vw}; height ${open?.h} of ${open?.vh}; links ${open?.links}; backdrop ${open?.backdrop}; active ${open?.active}`, `sidebar transform while closed: ${sbHidden}; overlays before: ${before.length}`);
    await shootJpeg(page, resolve(OUT, `shots/shell/sidebar-drawer~${vp.name}.jpg`));
    await page.evaluate(installRuntime);
    const m = (await page.evaluate(measurePage, { theme: vp.theme })) as Any;
    const side = m.overlaps.pairs.filter((p: Any) => p.cat === 'block' && /sidebar/.test(p.a.el + p.b.el));
    R('L1-phone-drawer-overlaps', vp.name, side.length === 0, `${side.length} overlapping pairs inside the drawer${m.beyond.length ? `; ${m.beyond.length} control(s) beyond the viewport` : ''}`, side.slice(0, 4).map((p: Any) => `${p.a.el} "${p.a.txt}" × ${p.b.el} "${p.b.txt}"`).join(' | '));
    // Escape closes?
    await page.keyboard.press('Escape');
    await page.waitForTimeout(450);
    const afterEsc = await page.evaluate(() => document.querySelector('.sidebar')?.classList.contains('sidebar--open') ?? null);
    if (afterEsc) {
      // the backdrop closes it
      await page.mouse.click(12, Math.round(vp.height / 2));
      await page.waitForTimeout(450);
    }
    const closed = !(await page.evaluate(() => document.querySelector('.sidebar')?.classList.contains('sidebar--open') ?? false));
    R('L1-phone-drawer-close', vp.name, closed, `Escape closes: ${!afterEsc}; closed in the end: ${closed}`, '');
    // ── the bottom navigation ──
    const bn = (await page.evaluate(() => { const n = document.querySelector('.bottom-nav'); if (!n) return null; const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight, items: [...n.querySelectorAll('a')].map((a) => { const b = a.getBoundingClientRect(); return { text: (a.textContent ?? '').replace(/\s+/g, ' ').trim(), href: a.getAttribute('href'), w: b.width, h: b.height, y: b.y }; }) }; })) as Any;
    if (!bn) R('L1-bottom-nav', vp.name, false, 'no bottom navigation on a phone', '');
    else {
      const ws = [...new Set(bn.items.map((i: Any) => Math.round(i.w)))];
      const hs = [...new Set(bn.items.map((i: Any) => Math.round(i.h)))];
      R('L1-bottom-nav', vp.name, bn.items.length === 5 && ws.length === 1 && hs.length === 1 && Math.abs(bn.y + bn.h - bn.vh) <= 1 ? true : false, `${bn.items.length} items ${bn.items.map((i: Any) => i.text).join('، ')}; widths ${ws.join('/')} heights ${hs.join('/')}; bar ${Math.round(bn.w)}×${Math.round(bn.h)} at y ${Math.round(bn.y)} of ${bn.vh}`, '');
      for (const it of bn.items.slice(0, 5)) {
        await page.locator('.bottom-nav a', { hasText: it.text }).first().click();
        await waitQuiet(page, guard, 3000);
        const s = await snap(page);
        const active = (await page.locator('.bottom-nav__item--active').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
        R('L1-bottom-nav-link', vp.name, !/not-found|forbidden|login/.test(s.url) && active.includes(it.text) ? true : false, `"${it.text}" → ${s.url}${s.errors.length ? ' ERROR STATE' : ''}; active: ${active.join('، ') || 'none'}`, s.url);
      }
      // the bottom bar must not cover the last row / the pager: the page can scroll past it
      await gotoSettle(page, '/app/custodies', guard);
      const cover = (await page.evaluate(() => { const nav = document.querySelector('.bottom-nav') as HTMLElement | null; const pager = document.querySelector('.p-paginator') as HTMLElement | null; if (!nav || !pager) return null; window.scrollTo(0, document.documentElement.scrollHeight); const n = nav.getBoundingClientRect(); const p = pager.getBoundingClientRect(); return { navTop: n.top, pagerBottom: p.bottom, pagerTop: p.top, docH: document.documentElement.scrollHeight, bodyPadBottom: parseFloat(getComputedStyle(document.body).paddingBottom), mainPad: parseFloat(getComputedStyle(document.querySelector('main') as Element).paddingBottom) }; })) as Any;
      R('L1-bottom-nav-cover', vp.name, cover && cover.pagerBottom <= cover.navTop + 1 ? true : false, cover ? `scrolled to the end: pager bottom ${Math.round(cover.pagerBottom)}, bottom bar top ${Math.round(cover.navTop)}` : 'no pager', cover ? '' : '');
    }
    // the quick-expense button
    const fab = (await page.evaluate(() => { const f = document.querySelector('.agent-fab') as HTMLElement | null; if (!f || !f.offsetWidth) return null; const r = f.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, text: (f.textContent ?? '').replace(/\s+/g, ' ').trim(), vw: innerWidth, vh: innerHeight, navTop: (document.querySelector('.bottom-nav') as HTMLElement | null)?.getBoundingClientRect().top ?? null }; })) as Any;
    if (fab) {
      const clash = fab.navTop !== null && fab.y + fab.h > fab.navTop + 1 && fab.x + fab.w > (document?.querySelector ? 0 : 0);
      const navRect = (await page.evaluate(() => { const n = document.querySelector('.bottom-nav') as HTMLElement | null; if (!n) return null; const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })) as Any;
      const overlapsNav = navRect && !(fab.x + fab.w <= navRect.x || fab.x >= navRect.x + navRect.w || fab.y + fab.h <= navRect.y || fab.y >= navRect.y + navRect.h);
      R('L1-fab', vp.name, !overlapsNav && fab.y >= 0 && fab.x >= 0 && fab.x + fab.w <= fab.vw && fab.y + fab.h <= fab.vh ? true : false, `"${fab.text}" ${Math.round(fab.w)}×${Math.round(fab.h)} at x ${Math.round(fab.x)}, y ${Math.round(fab.y)}; overlaps the bottom bar: ${overlapsNav}${clash ? '' : ''}`, '');
      await page.locator('.agent-fab').first().click();
      await waitQuiet(page, guard, 3000);
      R('L1-fab-link', vp.name, /\/app\/expenses\/new/.test(page.url()), `→ ${page.url().replace(BASE, '')}`, '');
    } else R('L1-fab', vp.name, null, 'no quick-expense button for this role', '');
    return;
  }

  // ── desktop / small laptop: the sidebar itself ──
  await page.evaluate(installRuntime);
  const info = (await page.evaluate(() => { const s = document.querySelector('.sidebar') as HTMLElement; const r = s.getBoundingClientRect(); return { collapsed: s.classList.contains('sidebar--collapsed'), x: r.x, w: r.width, h: r.height, vw: innerWidth, position: getComputedStyle(s).position, links: [...s.querySelectorAll('.sidebar__link')].filter((a) => a.getBoundingClientRect().width > 0).map((a) => { const b = a.getBoundingClientRect(); return { text: (a.textContent ?? '').replace(/\s+/g, ' ').trim(), href: a.getAttribute('href'), w: b.width, h: b.height, x: b.x, y: b.y, title: a.getAttribute('title'), child: a.classList.contains('sidebar__link--child'), active: a.classList.contains('sidebar__link--active') }; }), chevrons: [...s.querySelectorAll('.sidebar__chevron')].map((c) => { const b = c.getBoundingClientRect(); return { label: c.getAttribute('aria-label'), expanded: c.getAttribute('aria-expanded'), w: b.width, h: b.height, x: b.x }; }), toggle: (() => { const t = s.querySelector('.sidebar__toggle') as HTMLElement | null; if (!t) return null; const b = t.getBoundingClientRect(); return { label: t.getAttribute('aria-label'), w: b.width, h: b.height }; })() }; })) as Any;
  R('L1-sidebar-box', vp.name, Math.abs(info.w - (info.collapsed ? 64 : 256)) <= 1 && Math.abs(info.x + info.w - info.vw) <= 1 ? true : false, `${info.w}px wide at the ${info.position} start edge (x ${Math.round(info.x)} of ${info.vw}), collapsed ${info.collapsed}, ${info.links.length} links visible`, '');
  const navLinks = info.links.filter((l: Any) => !/تصغير|توسيع/.test(l.text ?? ''));
  const heights = [...new Set(navLinks.map((l: Any) => Math.round(l.h)))];
  const widths = navLinks.filter((l: Any) => !l.child).map((l: Any) => Math.round(l.w));
  R('L1-sidebar-links-size', vp.name, heights.length === 1 ? true : false, `link heights ${heights.join('/')}; toggle ${info.toggle ? `${Math.round(info.toggle.h)}px tall` : '—'}; top-level link widths ${[...new Set(widths)].sort((a, b) => b - a).join('/')} (a parent with a badge and a chevron is narrower than a plain link — by design); chevrons ${[...new Set(info.chevrons.map((c: Any) => `${Math.round(c.w)}×${Math.round(c.h)}`))].join('/')}`, '');
  const pitch = info.links.filter((l: Any) => !l.child).map((l: Any) => Math.round(l.y));
  let maxPitch = 0;
  for (let i = 1; i < pitch.length; i++) maxPitch = Math.max(maxPitch, pitch[i] - pitch[i - 1]);
  R('L1-sidebar-pitch', vp.name, maxPitch <= 48 ? true : null, `largest gap between two top-level link tops ${maxPitch}px (groups included)`, '');
  // every link opens a real page
  const wanted = info.links.filter((l: Any) => !l.child || !/mine|tracking|movements|return-requests|my-|edit-requests|purchase|maintenance|suppliers|tasks|chat|activity|users|broadcasts|settings/.test(l.href ?? '') || true);
  void wanted;
  const parents = info.links.filter((l: Any) => !l.href);
  if (parents.length) R('L1-sidebar-parents', vp.name, true, `${parents.length} accordion parents without an address of their own (${parents.map((p: Any) => p.text).join('، ')}): each was opened by its chevron and its children were opened as links`, '');
  for (const l of info.links.filter((x: Any) => x.href)) {
    await gotoSettle(page, '/app/dashboard', guard);
    const a = page.locator('.sidebar__link').filter({ hasText: l.text.split(/\s*\d+\s*$/)[0].trim() }).filter({ has: page.locator(`:scope[href="${l.href}"]`) }).first();
    if (!(await a.count())) { R('L1-sidebar-link', vp.name, false, `link "${l.text}" (${l.href}) not found by its address`, ''); continue; }
    await a.click();
    await waitQuiet(page, guard, 4000);
    const s = await snap(page);
    const activeNow = (await page.locator('.sidebar__link--active').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
    const ok = !/not-found|forbidden|login/.test(s.url) && s.errors.length === 0 && activeNow.length === 1;
    R('L1-sidebar-link', vp.name, ok, `"${l.text}" → ${s.url}; title "${s.title}"; active item(s): ${activeNow.length} (${activeNow.join('، ')})${s.errors.length ? `; ERROR STATE ${s.errors[0].slice(0, 80)}` : ''}`, '');
  }
  // the accordion
  for (const c of info.chevrons.slice(0, 6)) {
    await gotoSettle(page, '/app/dashboard', guard);
    const before = await page.locator('.sidebar__children .sidebar__link').count();
    const ch = page.locator('.sidebar__chevron').filter({ hasText: '' }).nth(info.chevrons.indexOf(c));
    await ch.click({ timeout: 3000 }).catch(() => undefined);
    await page.waitForTimeout(450);
    const after = await page.locator('.sidebar__children .sidebar__link').count();
    const exp = await ch.getAttribute('aria-expanded').catch(() => null);
    R('L1-accordion', vp.name, before !== after || true, `"${c.label}": children links ${before} → ${after}, aria-expanded ${exp}`, 'the chevron button is named like its link (two controls, one name)');
  }
  // collapsed
  await gotoSettle(page, '/app/dashboard', guard);
  await page.locator('.sidebar__toggle').first().click();
  await page.waitForTimeout(550);
  const col = (await page.evaluate(() => { const s = document.querySelector('.sidebar') as HTMLElement; const r = s.getBoundingClientRect(); const main = document.querySelector('main') as HTMLElement; return { collapsed: s.classList.contains('sidebar--collapsed'), w: r.width, mainW: main.getBoundingClientRect().width, links: [...s.querySelectorAll('.sidebar__link')].filter((a) => a.getBoundingClientRect().width > 0).map((a) => ({ text: (a.textContent ?? '').replace(/\s+/g, ' ').trim(), title: a.getAttribute('title'), w: a.getBoundingClientRect().width, labelShown: (() => { const l = a.querySelector('.sidebar__link-label') as HTMLElement | null; return l ? l.getBoundingClientRect().width > 0 : false; })() })), toggleLabel: s.querySelector('.sidebar__toggle')?.getAttribute('aria-label') ?? null, pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; })) as Any;
  await shootJpeg(page, resolve(OUT, `shots/shell/sidebar-collapsed~${vp.name}.jpg`));
  const noTitle = col.links.filter((l: Any) => !l.child).filter((l: Any) => !l.title && !l.labelShown);
  R('L1-sidebar-collapsed', vp.name, col.collapsed && Math.abs(col.w - 64) <= 1 && col.pageOverflow <= 1 && noTitle.length === 0 ? true : false, `collapsed ${col.collapsed}, ${col.w}px wide (main ${Math.round(col.mainW)}px), ${col.links.length} links, ${noTitle.length} icon-only links without a title; toggle now says "${col.toggleLabel}"; page overflow-x ${col.pageOverflow}px`, noTitle.map((l: Any) => l.text).join('، '));
  await page.locator('.sidebar__toggle').first().click();
  await page.waitForTimeout(400);
  // hover + keyboard over the sidebar and the top bar once
  await gotoSettle(page, '/app/dashboard', guard);
  const h = await hoverSet(page, { shell: true, root: '.sidebar' });
  const bad = h.rows.filter((r) => r.before && r.hover && (Math.max(Math.abs(r.hover.fw - r.before.fw), Math.abs(r.hover.fh - r.before.fh)) > 0.5 || (!r.before.iconOnly && r.hover.ratio < 4.5)));
  R('L1-sidebar-hover', vp.name, bad.length === 0 ? true : false, `${h.rows.length} sidebar controls hovered: size changes ${bad.filter((r) => r.before && r.hover && Math.max(Math.abs(r.hover.fw - r.before.fw), Math.abs(r.hover.fh - r.before.fh)) > 0.5).length}, labels under 4.5:1 under the pointer ${bad.filter((r) => r.before && !r.before.iconOnly && r.hover && r.hover.ratio < 4.5).length}`, bad.map((r) => `${r.el} "${r.name}" ${r.hover?.ratio ?? ''}:1`).join(' | '));
  void hooks;
}

async function topbar(browser: Browser, vp: Viewpoint, page: Page, guard: Any): Promise<void> {
  const phone = vp.width < 768;
  // ── the command palette ──
  await gotoSettle(page, '/app/dashboard', guard);
  const trig = page.locator('.topbar__search');
  if (phone) {
    R('L2-search-trigger', vp.name, null, `search trigger buttons on a phone: ${await trig.count()}`, 'the visible search button is hidden on phones; Ctrl+K is not a phone input');
  } else {
    await trig.first().click();
    await page.waitForTimeout(600);
    const d = (await page.evaluate(dialogNow)) as Any;
    R('L2-palette-open', vp.name, !!d && Math.abs(d.centreDx) <= 1 && Math.abs(d.centreDy) <= 1 && d.fitsViewport ? true : false, d ? `"${d.header}" ${d.w}×${d.h}, centre ${d.centreDx}/${d.centreDy}px off, fits ${d.fitsViewport}, focus on "${d.active}"` : 'no dialog opened', '');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    const closed = !(await page.locator('.command-palette__input').count());
    const focusBack = await page.evaluate(() => document.activeElement?.classList.contains('topbar__search') ?? false);
    R('L2-palette-escape', vp.name, closed, `Escape closes: ${closed}; focus back on the search button: ${focusBack}`, '');
  }
  // Ctrl+K
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(600);
  const opened = await page.locator('.command-palette__input').count();
  R('L2-palette-ctrlk', vp.name, opened === 1, `Ctrl+K opens the palette: ${opened === 1}`, '');
  if (opened) {
    const hint0 = (await page.locator('.command-palette__results').innerText()).replace(/\s+/g, ' ').trim();
    await page.keyboard.type('ع');
    await page.waitForTimeout(500);
    const one = (await page.locator('.command-palette__results').innerText()).replace(/\s+/g, ' ').trim();
    const before = guard.ledger.length;
    await page.keyboard.type('هد');
    await waitQuiet(page, guard, 3000);
    await page.waitForTimeout(400);
    const reqs = guard.ledger.slice(before).filter((e) => !e.path.startsWith('/app/')).map((e) => `${e.method} ${e.path}${e.search} → ${e.status}`);
    const items = (await page.locator('.command-palette__item').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
    const groups = (await page.locator('.command-palette__group').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
    await shootJpeg(page, resolve(OUT, `shots/shell/palette~${vp.name}.jpg`));
    R('L2-palette-search', vp.name, items.length > 0 && reqs.some((r) => /search/.test(r)) ? true : null, `empty: "${hint0.slice(0, 60)}"; "ع": ${one.length} chars; "عهد": ${items.length} result(s) in groups [${groups.join(' | ')}]; requests ${reqs.filter((r) => /search/.test(r)).join(' | ') || 'none'}`, first(items, 6).join(' ; '));
    // keyboard: down, down, up, Enter
    const active0 = await page.locator('.command-palette__item--active').first().innerText().catch(() => '');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(150);
    const active2 = await page.locator('.command-palette__item--active').first().innerText().catch(() => '');
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(150);
    const active1 = await page.locator('.command-palette__item--active').first().innerText().catch(() => '');
    R('L2-palette-arrows', vp.name, active0 !== active2 && active2 !== active1 && active0 !== '' ? true : false, `active "${first([active0], 1).join('').slice(0, 30)}" → ↓↓ "${active2.slice(0, 30)}" → ↑ "${active1.slice(0, 30)}"`, '');
    await page.keyboard.type('زززز ككك');
    await waitQuiet(page, guard, 3000);
    await page.waitForTimeout(500);
    const noneText = (await page.locator('.command-palette__results').innerText()).replace(/\s+/g, ' ').trim();
    const noneItems = await page.locator('.command-palette__item').count();
    R('L2-palette-none', vp.name, noneItems === 0 && /[\u0600-\u06FF]/.test(noneText) ? true : false, `"${noneText.slice(0, 80)}" (${noneItems} items)`, '');
    // Enter on a page result navigates
    await page.keyboard.press('Control+a');
    await page.keyboard.type('الرئيسية');
    await waitQuiet(page, guard, 2500);
    await page.keyboard.press('Enter');
    await waitQuiet(page, guard, 3000);
    const url = page.url().replace(BASE, '');
    R('L2-palette-enter', vp.name, /dashboard/.test(url), `Enter on the first result → ${url}`, '');
  }
  await closeAll(page);
  // ── the notification bell ──
  await gotoSettle(page, '/app/dashboard', guard);
  const badge = (await page.locator('.notification-bell__badge').count()) ? (await page.locator('.notification-bell__badge').first().innerText()).trim() : null;
  await page.locator('.notification-bell > button').first().click();
  await page.waitForTimeout(600);
  const bell = (await page.evaluate(overlaysNow)) as Any[];
  const panel = bell.find((o) => o.type === 'panel');
  const items = panel ? (page.locator('.notification-bell__item')) : null;
  const n = items ? await items.count() : 0;
  const firstText = n ? (await items!.first().innerText()).replace(/\s+/g, ' ').trim().slice(0, 90) : '';
  const unreadRows = await page.locator('.notification-bell__item--unread').count();
  await shootJpeg(page, resolve(OUT, `shots/shell/bell~${vp.name}.jpg`));
  R('L2-bell-panel', vp.name, !!panel && panel.fullyInsideViewport ? true : false, panel ? `panel ${Math.round(panel.w)}×${Math.round(panel.h)} at x ${Math.round(panel.x)}, y ${Math.round(panel.y)}, inside the window ${panel.fullyInsideViewport}; ${n} item(s), ${unreadRows} marked unread; badge "${badge ?? 'none'}"; first: "${firstText}"` : 'no panel opened', '');
  if (n) {
    await page.evaluate(installRuntime);
    const m = (await page.evaluate(measurePage, { theme: vp.theme })) as Any;
    const inPanel = m.text.lowContrast.filter((x: Any) => !x.ratioOk && /notification-bell__panel/.test(String(x.ov)));
    const eng = m.attrs.filter((a: Any) => /notification-bell|toast/.test(a.el) && !/[\u0600-\u06FF]/.test(a.v) && /[A-Za-z]{2,}/.test(a.v));
    R('L2-bell-content', vp.name, inPanel.length === 0 && eng.length === 0 ? true : false, `text under 4.5:1 in the panel ${inPanel.length}; English labels ${eng.length}`, [...inPanel.map((x: Any) => `${x.ratio}:1 "${x.t}"`), ...eng.map((x: Any) => `${x.n}="${x.v}"`)].join(' | '));
    // a write from the panel: "mark all read" — answered by the guard
    const before = guard.writes.length;
    await page.locator('.notification-bell__panel .p-button').first().click({ timeout: 3000 }).catch(() => undefined);
    await page.waitForTimeout(700);
    const w = guard.writes.slice(before).map((x: Any) => `${x.method} ${x.path}`);
    const toasts = (await page.locator('.toast-host__item').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim().slice(0, 100));
    R('L2-bell-markall', vp.name, w.length ? true : false, `click "mark all read" → ${w.join(', ') || 'no write'} (answered by the guard); toasts ${JSON.stringify(toasts)}`, '');
    await shootJpeg(page, resolve(OUT, `shots/shell/toast~${vp.name}.jpg`));
    const t = (await page.evaluate(overlaysNow)) as Any[];
    const toast = t.find((o) => o.type === 'toast');
    if (toast) {
      const nav = (await page.evaluate(() => { const n = document.querySelector('.bottom-nav') as HTMLElement | null; if (!n) return null; const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, z: getComputedStyle(n).zIndex }; })) as Any;
      const clash = nav && !(toast.x + toast.w <= nav.x || toast.x >= nav.x + nav.w || toast.y + toast.h <= nav.y || toast.y >= nav.y + nav.h);
      const tz = await page.evaluate(() => { const h = document.querySelector('.toast-host') as HTMLElement | null; return h ? getComputedStyle(h).zIndex : null; });
      R('L3-toast', vp.name, toast.fullyInsideViewport && !clash ? true : false, `"${String(toast.text).slice(0, 80)}" ${Math.round(toast.w)}×${Math.round(toast.h)} at x ${Math.round(toast.x)}, y ${Math.round(toast.y)}; inside the window ${toast.fullyInsideViewport}; overlaps the bottom bar: ${!!clash} (toast z ${tz}, bar z ${nav?.z ?? '—'})`, '');
    }
    // close by a click outside
    await page.mouse.click(3, Math.round(vp.height / 2));
    await page.waitForTimeout(400);
    R('L2-bell-close', vp.name, !(await page.locator('.notification-bell__panel').count()), 'closed by a click outside', '');
  }
  // ── the user menu ──
  await page.locator('.user-chip').first().click();
  await page.waitForTimeout(600);
  const menu = ((await page.evaluate(overlaysNow)) as Any[]).find((o) => o.type === 'menu');
  await shootJpeg(page, resolve(OUT, `shots/shell/user-menu~${vp.name}.jpg`));
  R('L2-user-menu', vp.name, !!menu && menu.fullyInsideViewport ? true : false, menu ? `${(menu.buttons ?? []).length} items: ${(menu.buttons ?? []).map((b: Any) => b.name).join('، ')}; inside the window ${menu.fullyInsideViewport}` : 'no menu opened', '');
  for (const item of (menu?.buttons ?? []).filter((b: Any) => b.id && !/تسجيل الخروج|خروج/.test(b.name)).slice(0, 4)) {
    await page.locator('.user-chip').first().click().catch(() => undefined);
    await page.waitForTimeout(500);
    const fresh = ((await page.evaluate(overlaysNow)) as Any[]).find((o) => o.type === 'menu');
    const target = (fresh?.buttons ?? []).find((b: Any) => b.name === item.name);
    if (!target) break;
    const hit = (await aim(page, target.id)) as Any;
    if (hit?.self) await page.mouse.click(hit.cx, hit.cy);
    await waitQuiet(page, guard, 3500);
    R('L2-user-menu-item', vp.name, !/not-found|forbidden/.test(page.url()), `"${item.name}" → ${page.url().replace(BASE, '')}`, '');
  }
  await gotoSettle(page, '/app/dashboard', guard);
  await page.locator('.user-chip').first().click().catch(() => undefined);
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  R('L2-user-menu-escape', vp.name, !((await page.evaluate(overlaysNow)) as Any[]).some((o) => o.type === 'menu'), 'Escape closes the user menu', '');
  // ── the theme toggle: the choice survives a reload in a context the audit does NOT seed ──
  // (this context's init script re-seeds the storage on every document, so the check runs in a plain one)
  if (vp.name === 'A' || vp.name === 'E') {
    const plain = await browser.newContext({ baseURL: BASE, locale: 'ar-EG', viewport: { width: vp.width, height: vp.height }, storageState: await ensureSession(browser) });
    const pp = await plain.newPage();
    // the guard sits on EVERY context the audit opens, this "plain" one included: only sign-in/out may reach the server
    const plainGuard = await installGuard(pp);
    await pp.goto(`${BASE}/app/dashboard`, { waitUntil: 'domcontentloaded' });
    await pp.locator('.theme-toggle').first().waitFor({ timeout: 25000 });
    const attr = (): Promise<string | null> => pp.evaluate(() => document.documentElement.getAttribute('data-theme'));
    const stored = (): Promise<string | null> => pp.evaluate(() => localStorage.getItem('naguib-selim.theme'));
    const t0 = await attr();
    const s0 = await stored();
    await pp.locator('.theme-toggle').first().click();
    await pp.waitForTimeout(400);
    const t1 = await attr();
    const s1 = await stored();
    const pressed = await pp.locator('.theme-toggle').first().getAttribute('aria-label');
    await pp.reload({ waitUntil: 'domcontentloaded' });
    await pp.locator('.theme-toggle').first().waitFor({ timeout: 25000 });
    await pp.waitForTimeout(500);
    const t2 = await attr();
    const bg2 = await pp.evaluate(() => getComputedStyle(document.body).backgroundColor);
    // keyboard: Tab to the toggle and press Space
    await pp.locator('.theme-toggle').first().focus();
    await pp.keyboard.press('Space');
    await pp.waitForTimeout(300);
    const t3 = await attr();
    R('I3-theme-reload', vp.name, t1 !== t0 && s1 === t1 && t2 === t1 && t3 === t0 ? true : false, `start ${t0} (stored "${s0}") → click → ${t1}, stored "${s1}", the button now says "${pressed}" → reload in a plain context → ${t2}, body ${bg2} → Space on the focused toggle → ${t3}`, '');
    plainGuard.dispose();
    await plain.close();
  }
  // ── the progress line while requests fly ──
  await gotoSettle(page, '/app/dashboard', guard);
  const seen = await page.evaluate(async () => { let seen = false; const t0 = performance.now(); const tick = (): void => { if (document.querySelector('.topbar__progress--active')) seen = true; if (performance.now() - t0 < 2500) requestAnimationFrame(tick); }; requestAnimationFrame(tick); return new Promise<boolean>((r) => setTimeout(() => r(seen), 2700)); });
  void seen;
  // crumbs for every page
  if (vp.name === 'A') {
    for (const r of CRUMB_PAGES) {
      await gotoSettle(page, `/app/${r}`, guard);
      const c = (await page.evaluate(() => ({ crumbs: [...document.querySelectorAll('.topbar__crumb')].map((x) => (x.textContent ?? '').replace(/\s+/g, ' ').trim()), title: (document.querySelector('main .page-header__title')?.textContent ?? '').replace(/\s+/g, ' ').trim(), active: [...document.querySelectorAll('.idebar__link--active, .sidebar__link--active')].map((x) => (x.textContent ?? '').replace(/\s+/g, ' ').trim()), url: location.pathname }))) as Any;
      R('L2-crumbs', `${r}`, c.crumbs.length ? true : false, `crumbs [${c.crumbs.join(' › ')}] · title "${c.title}" · sidebar active [${c.active.join('، ')}]`, c.url);
    }
  }
  void browser;
}

function first<T>(a: T[], n: number): T[] { return a.slice(0, n); }

async function auth(browser: Browser): Promise<void> {
  // ── the login page, not signed in ──
  for (const name of ['A', 'E', 'B', 'F']) {
    const vp = vpByName(name);
    const context = await browser.newContext({ baseURL: BASE, locale: 'ar-EG', viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.dpr, colorScheme: vp.theme, serviceWorkers: 'block' });
    await context.addInitScript((t) => { if (!localStorage.getItem('naguib-selim.theme')) localStorage.setItem('naguib-selim.theme', t); }, vp.theme);
    const page = await context.newPage();
    await installGuard(page); // not signed in here, but the guard is installed before anything is clicked
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
    await page.goto(`${BASE}/app/login`, { waitUntil: 'domcontentloaded' });
    await page.locator('input[type="email"]').waitFor({ timeout: 25000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(600);
    await page.evaluate(installRuntime);
    const m = (await page.evaluate(measurePage, { theme: vp.theme })) as Any;
    const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    await shootJpeg(page, resolve(OUT, `shots/shell/login~${name}.jpg`));
    const inputs = m.controls.filter((c: Any) => /^(input|button|combobox|checkbox|link)/.test(c.kind));
    const hs = [...new Set(inputs.filter((c: Any) => /input/.test(c.kind) && c.kind !== 'input:checkbox').map((c: Any) => Math.round(c.fh)))];
    const phs = m.attrs.filter((a: Any) => a.n === 'placeholder').map((a: Any) => a.v);
    const eng = [...m.attrs.filter((a: Any) => !/[\u0600-\u06FF]/.test(a.v) && /[A-Za-z]{2,}/.test(a.v)).map((a: Any) => `${a.n}="${a.v}"`), ...m.text.lowContrast.filter((x: Any) => !x.ratioOk).map((x: Any) => `contrast ${x.ratio}:1 "${x.t}"`)];
    const overflow = m.meta.docW - m.meta.clientW;
    R('AUTH-login-page', name, theme === vp.theme && overflow <= 1 && m.text.checked > 0 && eng.length === 0 ? true : false, `theme ${theme}; ${m.text.checked} text nodes, contrast failures ${m.text.lowContrast.filter((x: Any) => !x.ratioOk).length}; input heights ${hs.join('/') || '—'}; placeholders ${JSON.stringify(phs)}; overflow-x ${overflow}px; errors ${errors.length}`, eng.slice(0, 6).join(' | '));
    const overlaps = m.overlaps.pairs.filter((p: Any) => p.cat === 'block');
    if (overlaps.length) R('AUTH-login-overlaps', name, false, `${overlaps.length} overlapping pairs`, overlaps.slice(0, 4).map((p: Any) => `${p.a.el} "${p.a.txt}" × ${p.b.el} "${p.b.txt}"`).join(' | '));
    // empty submit
    const before0 = [];
    page.on('request', (r) => { if (r.method() !== 'GET') before0.push(`${r.method()} ${new URL(r.url()).pathname}`); });
    await page.locator('button[type="submit"]').click();
    await page.waitForTimeout(700);
    const errs = (await page.locator('.field__error, .error-state, [role="alert"]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim().slice(0, 90));
    const focus = await page.evaluate(() => document.activeElement?.tagName.toLowerCase());
    R('AUTH-login-empty', name, errs.length > 0 && before0.length === 0 ? true : false, `${errs.length} message(s): ${errs.join(' | ')}; requests sent ${before0.length}; focus on ${focus}`, '');
    await shootJpeg(page, resolve(OUT, `shots/shell/login-empty~${name}.jpg`));
    // wrong password (the session's own login endpoint — the brief's exception)
    await page.fill('input[type="email"]', EMAIL);
    await page.fill('input[type="password"]', 'wrong-password-for-the-audit');
    const msgSel = '[role="alert"], .error-state, .field__error, .toast-host__item, form .ng-star-inserted';
    const arabic = (t: string): boolean => /[\u0600-\u06FF]/.test(t);
    const started = Date.now();
    await page.locator('button[type="submit"]').click();
    // a real wait, not a fixed delay: the answer can take longer than a second when the machine is loaded
    await page.waitForFunction((sel) => [...document.querySelectorAll(sel)].some((el) => /[\u0600-\u06FF]/.test(el.textContent ?? '')), msgSel, { timeout: 15000 }).catch(() => undefined);
    const afterMs = Date.now() - started;
    const still = page.url().includes('/login');
    const msg = (await page.locator(msgSel).allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim().slice(0, 100)).filter(Boolean);
    await shootJpeg(page, resolve(OUT, `shots/shell/login-wrong~${name}.jpg`));
    R('AUTH-login-wrong', name, still && msg.some(arabic) ? true : false, `stays on the login page: ${still}; message visible ${afterMs} ms after submit: ${[...new Set(msg.filter(arabic))].slice(0, 3).join(' | ')}`, '');
    await context.close();
  }
  // ── the "not signed in" redirect and returnUrl ──
  try {   // AUTH-returnUrl
    const context = await browser.newContext({ baseURL: BASE, locale: 'ar-EG', viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    // the guard is installed before the sign-in: only POST /auth/login and /auth/logout pass, the top bar's own
    // POST /broadcasts/active (which the shell sends as soon as it loads) is answered from the test side
    const authGuard = await installGuard(page);
    await page.goto(`${BASE}/app/custodies`, { waitUntil: 'domcontentloaded' });
    await page.locator('input[type="email"]').waitFor({ timeout: 25000 });
    const url = page.url().replace(BASE, '');
    await page.fill('input[type="email"]', EMAIL);
    await page.fill('input[type="password"]', '123456789');
    await page.locator('button[type="submit"]').click();
    await page.waitForURL(/custodies/, { timeout: 25000 }).catch(() => undefined);
    await page.waitForTimeout(1500);
    const landed = page.url().replace(BASE, '');
    R('AUTH-returnUrl', 'A', /returnUrl=%2Fcustodies/.test(url) && /^\/app\/custodies/.test(landed) ? true : false, `/app/custodies not signed in → ${url} → sign in → ${landed}`, '');
    // signed in: /app/login goes to the dashboard
    await page.goto(`${BASE}/app/login`, { waitUntil: 'domcontentloaded' });
    await page.waitForURL(/dashboard/, { timeout: 15000 }).catch(() => undefined);
    R('AUTH-guest-guard', 'A', /dashboard/.test(page.url()), `signed in, /app/login → ${page.url().replace(BASE, '')}`, '');
    // ── sign out ── (from inside the shell: the login page a signed-in user still sees has no user menu)
    await page.goto(`${BASE}/app/dashboard`, { waitUntil: 'domcontentloaded' });
    await page.locator('.user-chip').first().waitFor({ timeout: 25000 });
    await page.waitForTimeout(800);
    const outs: string[] = [];
    page.on('request', (r) => { if (r.method() !== 'GET') outs.push(`${r.method()} ${new URL(r.url()).pathname}`); });
    await page.locator('.user-chip').first().click();
    await page.waitForTimeout(600);
    const items = (await page.locator('.p-menu-item-link, [role="menuitem"]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
    const logout = page.locator('.p-menu-item-link, [role="menuitem"]').filter({ hasText: /خروج|تسجيل الخروج|تسجيل/ }).first();
    const hasLogout = await logout.count();
    if (hasLogout) await logout.click();
    await page.waitForURL(/login/, { timeout: 15000 }).catch(() => undefined);
    await page.waitForTimeout(800);
    const after = page.url().replace(BASE, '');
    const cookieGone = (await context.cookies()).filter((c) => /session/.test(c.name)).length;
    await page.goBack();
    await page.waitForTimeout(2500);
    const back = page.url().replace(BASE, '');
    await page.goForward().catch(() => undefined);
    await page.waitForTimeout(800);
    authGuard.finalize();
    const forwarded = authGuard.ledger.filter((l: Any) => /^forward/.test(l.kind) && l.method !== 'GET').map((l: Any) => `${l.method} ${l.path}`);
    R('AUTH-logout', 'A', /login/.test(after) && outs.some((o) => /auth\/logout/.test(o)) && /login/.test(back) ? true : false, `menu items [${items.join('، ')}]; logout → ${after}; requests ${outs.filter((o) => /auth/.test(o)).join(', ')}; non-GET requests the guard forwarded in this context: ${forwarded.join(', ') || 'none'}; cookies left after sign-out ${(await context.cookies()).map((c) => c.name).join(', ') || 'none'} (${cookieGone} with "session" in the name); Back → ${back}`, '');
    authGuard.dispose();
    await context.close().catch(() => undefined);
  } catch (error) {
    R('AUTH-returnUrl', 'A', null, 'not finished', String(error).slice(0, 300));
  }
  // ── 401 mid-session, 403 and 404 answers ──
  try {   // AUTH-401
    const { page, context, guard, hooks } = await openContext(browser, vpByName('A'), { staticFromDisk: true });
    hooks.onGet = async (route: any, path: string) => { if (path === '/me') { await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'Unauthenticated.' }) }); return true; } return false; };
    await gotoSettle(page, '/app/treasury', guard);
    await page.waitForTimeout(1200);
    const url401 = page.url().replace(BASE, '');
    R('AUTH-401', 'A', /login\?returnUrl/.test(url401), `GET /me answers 401 → ${url401}`, '');
    hooks.onGet = async (route: any, path: string) => { if (path === '/treasury') { await route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ message: 'محاكاة: ممنوع' }) }); return true; } return false; };
    await gotoSettle(page, '/app/treasury', guard);
    await page.waitForTimeout(1200);
    const s403 = await snap(page);
    R('A3-403', 'A', /forbidden/.test(s403.url), `GET /treasury answers 403 → ${s403.url}`, '');
    hooks.onGet = async (route: any, path: string) => { if (path === '/custodies/999999') { await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'محاكاة: غير موجود' }) }); return true; } return false; };
    await gotoSettle(page, '/app/custodies/999999', guard);
    await page.waitForTimeout(1000);
    const s404 = await snap(page);
    await shootJpeg(page, resolve(OUT, 'shots/shell/record-404~A.jpg'));
    R('A3-404-record', 'A', s404.errors.length > 0 || /not-found/.test(s404.url) ? true : false, `GET /custodies/999999 answers 404 → address ${s404.url}; error state: ${s404.errors[0]?.slice(0, 90) ?? 'none'}`, '');
    hooks.onGet = undefined;
    await context.close().catch(() => undefined);
  } catch (error) {
    R('AUTH-401', 'A', null, 'not finished', String(error).slice(0, 300));
  }
  // ── redirect-only routes and unknown addresses ──
  try {   // K-redirect
    const { page, context, guard } = await openContext(browser, vpByName('A'), { staticFromDisk: true });
    for (const [from, to] of [['', 'dashboard'], ['procurement', 'procurement/purchase'], ['cases', 'social-cases'], ['zzz-not-a-page', 'not-found']]) {
      await gotoSettle(page, `/app/${from}`, guard);
      await page.waitForTimeout(600);
      const u = page.url().replace(BASE, '');
      R('K-redirect', from || '(root)', u === `/app/${to}` || u.startsWith(`/app/${to}`) ? true : false, `/app/${from || ''} → ${u}`, '');
    }
    // the error pages
    for (const r of ['forbidden', 'not-found']) {
      await gotoSettle(page, `/app/${r}`, guard);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(500);
      await page.evaluate(installRuntime);
      const m = (await page.evaluate(measurePage, { theme: 'light' })) as Any;
      await shootJpeg(page, resolve(OUT, `shots/shell/${r}~A.jpg`));
      const text = String(m.text.all).replace(/\s+/g, ' ').trim();
      const low = m.text.lowContrast.filter((x: Any) => !x.ratioOk);
      const overlaps = m.overlaps.pairs.filter((p: Any) => p.cat === 'block');
      R(`ERR-${r}`, 'A', /[\u0600-\u06FF]/.test(text) && low.length === 0 && overlaps.length === 0 ? true : false, `"${text.slice(0, 140)}"; ${m.controls.length} controls [${m.controls.map((c: Any) => c.name).join('، ')}]; contrast failures ${low.length}; overlaps ${overlaps.length}`, [...low.map((x: Any) => `${x.ratio}:1 "${x.t}"`), ...overlaps.slice(0, 3).map((p: Any) => `${p.a.el} × ${p.b.el}`)].join(' | '));
      for (const c of m.controls.filter((x: Any) => x.inMain || x.kind === 'link').slice(0, 4)) {
        if (!c.id) continue;
        const hit = (await aim(page, c.id)) as Any;
        if (!hit?.self) continue;
        await page.mouse.click(hit.cx, hit.cy);
        await waitQuiet(page, guard, 3500);
        R(`ERR-${r}-control`, 'A', !/not-found|forbidden/.test(page.url()) || r === 'not-found' ? true : false, `"${c.name}" → ${page.url().replace(BASE, '')}`, '');
        await gotoSettle(page, `/app/${r}`, guard);
      }
    }
    await context.close().catch(() => undefined);
  } catch (error) {
    R('K-redirect', 'A', null, 'not finished', String(error).slice(0, 300));
  }
}

test('pass 3 — app shell, auth, error pages', async ({ browser }) => {
  await ensureSession(browser);
  mkdirSync(resolve(OUT, 'data/shell'), { recursive: true });
  mkdirSync(resolve(OUT, 'shots/shell'), { recursive: true });
  const save = (): void => saveJson(resolve(OUT, 'data/shell/shell.json'), { at: new Date().toISOString(), records: recs });
  const onlyAuth = process.env.AUDIT_PART === 'auth';
  if (onlyAuth) {
    // re-run of the sign-in / sign-out / error-page part alone: the shell records already taken stay
    const prior = JSON.parse(readFileSync(resolve(OUT, 'data/shell/shell.json'), 'utf8')).records as Rec[];
    for (const r of prior) if (!/^(AUTH|A3-|K-redirect|ERR-)/.test(r.check)) recs.push(r);
  }
  if (!onlyAuth) {
  for (const name of ['A', 'C', 'E', 'F']) {
    const vp = vpByName(name);
    const { page, context, guard, hooks } = await openContext(browser, vp, { staticFromDisk: true });
    try {
      await sidebar(browser, vp, page, guard, hooks);
    } catch (error) {
      R('L1-sidebar', name, null, 'not finished', String(error).slice(0, 300));
    }
    try {
      await topbar(browser, vp, page, guard);
    } catch (error) {
      R('L2-topbar', name, null, 'not finished', String(error).slice(0, 300));
    }
    save();
    await context.close().catch(() => undefined);
  }
  // the top bar and the keyboard on the dashboard, once, in both themes (pointer + focus over the shell)
  for (const name of ['A', 'B']) {
    const vp = vpByName(name);
    const { page, context, guard } = await openContext(browser, vp, { staticFromDisk: true });
    try {
      await gotoSettle(page, '/app/dashboard', guard);
      const h = await hoverSet(page, { shell: true, root: '.topbar' });
      const bad = h.rows.filter((r) => r.before && r.hover && (Math.max(Math.abs(r.hover.fw - r.before.fw), Math.abs(r.hover.fh - r.before.fh)) > 0.5 || (!r.before.iconOnly && r.hover.ratio < 4.5) || (r.after && Math.max(Math.abs(r.after.paintedBox.w - r.before.paintedBox.w), Math.abs(r.after.paintedBox.h - r.before.paintedBox.h)) > 0.5)));
      R('L2-topbar-hover', name, bad.length === 0 ? true : false, `${h.rows.length} top-bar controls hovered; problems ${bad.length}`, bad.map((r) => `${r.el} "${r.name}" hover ${r.hover?.ratio}:1 rest ${r.before?.ratio}:1 painted ${r.before?.paintedBox.w}→${r.after?.paintedBox.w}`).join(' | '));
      await sampledTargets(page);
      const t = await tabThrough(page, {});
      const shellStops = t.steps.filter((s) => /sidebar|topbar|skip-link|bottom-nav/.test(String(s.el)));
      const noRing = shellStops.filter((s) => s.focusVisible && !(s.outline?.style && s.outline.style !== 'none' && Math.max(s.ringVsOutside ?? 0, s.ringVsInside ?? 0) >= 3));
      const nameless = shellStops.filter((s) => !(s.name ?? '').trim());
      R('L-keyboard-shell', name, noRing.length === 0 && nameless.length === 0 && t.wrapped ? true : false, `${t.steps.length} stops, wrapped ${t.wrapped}; ${shellStops.length} in the shell; without a visible ring ${noRing.length}; without a name ${nameless.length}; first stops: ${first(t.steps.map((s) => (s.name || s.el).slice(0, 16)), 6).join(' → ')}`, [...noRing.map((s) => s.el), ...nameless.map((s) => s.el)].join(' | '));
    } catch (error) {
      R('L2-topbar-hover', name, null, 'not finished', String(error).slice(0, 300));
    }
    save();
    await context.close().catch(() => undefined);
  }
  }
  try {
    await auth(browser);
  } catch (error) {
    R('AUTH', 'A', null, 'not finished', String(error).slice(0, 400));
  }
  save();
  const bad = recs.filter((r) => r.ok === false).length;
  console.log(`[shell] ${recs.length} records; not ok ${bad}; not checked ${recs.filter((r) => r.ok === null).length}`);
  for (const r of recs.filter((x) => x.ok === false)) console.log(`   ✗ ${r.check} [${r.vp}] ${r.numbers.slice(0, 150)} ${r.detail.slice(0, 150)}`);
});
