import { test, type Browser } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { BASE, OUT, fileSafe, vpByName } from './lib/env';
import { openContext, saveJson, ensureSession } from './lib/runner';
import { gotoSettle } from './lib/states';
import { installGuard } from './lib/guard';

/**
 * PASS 2b — direct re-measurement of the findings Pass 2 raised, one page at a time,
 * each with its numbers and a screenshot, so that nothing is reported on the strength
 * of an analyzer rule alone:
 *
 *   pager   — /app/treasury/1 and /app/custodies: page 1 → 2 → 3 → last → first; after every click the
 *             pager's own report, the page it marks as current, the number of rows, the first and the
 *             last row, and every request the browser sent (from the guard's ledger).
 *   save    — new forms and one edit form: Save on a form that is not valid yet — which controls are
 *             invalid (with their labels), what is said afterwards (field errors, alerts, toasts), where
 *             the focus is, whether any request left the browser (the guard answers it in any case).
 *
 * Writes data/verify/<name>.json and shots/verify/<page>~<step>.png.
 * The guard is on every context (openContext installs it): nothing but reads reaches the server.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const AR = /[\u0600-\u06FF]/;

async function pagerState(page: Any): Promise<Any> {
  return page.evaluate(() => {
    const t = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const rows = [...document.querySelectorAll('main .p-datatable-tbody > tr')].filter((tr) => tr.querySelectorAll('td').length >= 4);
    const pager = document.querySelector('main .p-paginator');
    return {
      report: t(pager?.querySelector('.p-paginator-current') ?? null) || null,
      currentPage: t(document.querySelector('main .p-paginator-page[aria-current="page"]')) || null,
      markedPages: [...document.querySelectorAll('main .p-paginator-page')].map((p) => t(p)),
      rows: rows.length,
      firstRow: t(rows[0] ?? null).slice(0, 110),
      lastRow: t(rows[rows.length - 1] ?? null).slice(0, 110),
    };
  });
}

async function whatIsSaid(page: Any): Promise<Any> {
  return page.evaluate(() => {
    const shown = (el: Element): boolean => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const t = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    const sel = '.field__error, .p-error, .error-state, [role="alert"], .toast-host__item, .p-toast-detail, .p-toast-summary, .p-message, .p-inline-message, .invalid-feedback, .form-error, .p-fieldset .error, [class*="error"]:not(p-inputtext):not(input):not(textarea):not(select)';
    const all = [...document.querySelectorAll(sel)].filter((el) => shown(el) && t(el));
    const a = document.activeElement;
    const labelOf = (el: Element | null): string => {
      if (!el) return '';
      const id = (el as HTMLElement).id;
      const lab = id ? document.querySelector(`label[for="${id}"]`) : null;
      return ((lab?.textContent ?? el.closest('label')?.textContent ?? el.getAttribute('aria-label') ?? el.getAttribute('placeholder') ?? el.className ?? '') as string).replace(/\s+/g, ' ').trim().slice(0, 70);
    };
    return {
      messages: [...new Set(all.map((el) => `${el.className.toString().split(' ').slice(0, 2).join('.')}: ${t(el).slice(0, 100)}`))].slice(0, 12),
      count: all.length,
      focus: a ? `${a.tagName.toLowerCase()}.${[...a.classList].filter((c) => !c.startsWith('p-') && !c.startsWith('ng-')).join('.')} "${labelOf(a)}"` : null,
      formClass: document.querySelector('main form')?.className ?? null,
    };
  });
}

const shot = async (page: Any, name: string): Promise<string> => {
  const dir = resolve(OUT, 'shots/verify');
  mkdirSync(dir, { recursive: true });
  mkdirSync(resolve(OUT, 'data/verify'), { recursive: true });
  mkdirSync(dir, { recursive: true });
  const file = resolve(dir, `${name}.png`);
  await page.screenshot({ path: file }).catch(() => undefined);
  return `e2e/screenshots/ui-audit/shots/verify/${name}.png`;
};

// ── the pager ────────────────────────────────────────────────────────────────
for (const route of (process.env.AUDIT_PAGER_ROUTES ?? 'treasury/1,custodies').split(',').filter(Boolean)) {
  test(`pager on /app/${route}`, async ({ browser }: { browser: Browser }) => {
    const { page, context, guard } = await openContext(browser, vpByName('A'), { staticFromDisk: true });
    mkdirSync(resolve(OUT, 'data/verify'), { recursive: true });
    const out: Any = { route, at: new Date().toISOString(), startMs: Date.now(), steps: [] };
    try {
      await gotoSettle(page, `/app/${route}`, guard);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(600);
      out.start = { ...(await pagerState(page)), openedAfterMs: Date.now() - out.startMs };
      out.shotPage1 = await shot(page, `${fileSafe(route)}~pager~page1`);
      out.pager = { present: await page.locator('main .p-paginator').count(), lastButton: await page.locator('main .p-paginator-last').count(), firstButton: await page.locator('main .p-paginator-first').count(), pageButtons: await page.locator('main .p-paginator-page').count() };
      const clicks: [string, () => Promise<void>][] = [
        ['page 2 button', () => page.locator('main .p-paginator-page').nth(1).click({ timeout: 8000 })],
        ['page 3 button', () => page.locator('main .p-paginator-page').nth(2).click({ timeout: 8000 })],
        ['last-page button', () => page.locator('main .p-paginator-last').first().click({ timeout: 8000 })],
        ['first-page button', () => page.locator('main .p-paginator-first').first().click({ timeout: 8000 })],
      ];
      for (const [name, click] of clicks) {
        const before = guard.ledger.length;
        const t0 = Date.now();
        const error: string | null = await click().then(() => null).catch((e) => String(e).slice(0, 120));
        for (let i = 0; i < 80 && guard.inFlight() > 0; i++) await page.waitForTimeout(250);
        await page.waitForTimeout(3000);
        const requests = guard.ledger.slice(before).filter((e) => String(e.kind).startsWith('forward') && !String(e.path).startsWith('/app/')).map((e) => `${e.method} ${e.path}${e.search} → ${e.status ?? '—'}`);
        const st = await pagerState(page);
        const previous = (out.steps.at(-1) as Any)?.firstRow ?? out.start.firstRow;
        out.steps.push({ name, error, afterMs: Date.now() - t0, ...st, firstRowChanged: st.firstRow !== previous, requests, shot: await shot(page, `${fileSafe(route)}~pager~${name.replace(/[^a-z0-9]+/gi, '-')}`) });
      }
    } catch (error) {
      out.error = String(error).slice(0, 300);
    } finally {
      guard.finalize();
      saveJson(resolve(OUT, `data/verify/pager~${fileSafe(route)}.json`), out);
      await context.close().catch(() => undefined);
    }
  });
}

// ── the pager again: the same click repeated, to tell "always" from "sometimes" ─────────────────────
// /app/treasury/1 loaded the last page correctly in one run and kept the old rows under the new label in another;
// here page 1 ↔ page 2 is clicked ten times and every click is judged on its own request and its own first row
for (const route of ['treasury/1', 'custodies']) {
  test(`pager repeated on /app/${route}`, async ({ browser }: { browser: Browser }) => {
    const { page, context, guard } = await openContext(browser, vpByName('A'), { staticFromDisk: true });
    mkdirSync(resolve(OUT, 'data/verify'), { recursive: true });
    const out: Any = { route, at: new Date().toISOString(), steps: [] };
    try {
      await gotoSettle(page, `/app/${route}`, guard);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(600);
      out.start = await pagerState(page);
      const known: Record<string, string> = {};
      for (let i = 0; i < 10; i++) {
        const target = i % 2 === 0 ? 1 : 0; // the page button's index: 0 = page 1, 1 = page 2
        const before = guard.ledger.length;
        const t0 = Date.now();
        const error: string | null = await page.locator('main .p-paginator-page').nth(target).click({ timeout: 8000 }).then(() => null).catch((e) => String(e).slice(0, 120));
        for (let k = 0; k < 120 && guard.inFlight() > 0; k++) await page.waitForTimeout(250);
        await page.waitForTimeout(4000);
        const st = await pagerState(page);
        const pageRequests = guard.ledger.slice(before).filter((e) => String(e.kind).startsWith('forward') && /[?&]page=/.test(String(e.search))).map((e) => `${e.method} ${e.path}${e.search} → ${e.status ?? '—'}`);
        const want = `page=${target + 1}`;
        const asked = pageRequests.some((q) => q.includes(want));
        const key = String(target + 1);
        if (asked && !(key in known)) known[key] = st.firstRow;
        out.steps.push({ click: i + 1, wantedPage: target + 1, error, afterMs: Date.now() - t0, report: st.report, currentPage: st.currentPage, rows: st.rows, firstRow: st.firstRow.slice(0, 70), askedFor: pageRequests, askedForTheWantedPage: asked, firstRowMatchesThatPage: key in known ? known[key] === st.firstRow : null });
      }
      out.knownFirstRows = Object.fromEntries(Object.entries(known).map(([k, v]) => [k, String(v).slice(0, 70)]));
      // what the server itself holds as the first row of page 1 and of page 2 (a GET through the page, so through the guard)
      const apiPath = route === 'custodies' ? '/api/v1/custodies' : '/api/v1/treasury/1?id=1';
      out.server = {};
      const stringsOf = (v: unknown, depth = 0): string[] => {
        if (v === null || v === undefined || depth > 4) return [];
        if (typeof v === 'string' || typeof v === 'number') return [String(v)];
        if (Array.isArray(v)) return v.slice(0, 3).flatMap((x) => stringsOf(x, depth + 1));
        if (typeof v === 'object') return Object.values(v as Record<string, unknown>).flatMap((x) => stringsOf(x, depth + 1));
        return [];
      };
      for (const p of [1, 2]) {
        const first = (await page.evaluate(async (url: string) => {
          const response = await fetch(url, { credentials: 'include' });
          const json = await response.json();
          const list = Array.isArray(json.data) ? json.data : Array.isArray(json.data?.data) ? json.data.data : Array.isArray(json.data?.movements) ? json.data.movements : [];
          return { status: response.status, total: json.meta?.total ?? json.data?.total ?? null, first: list[0] ?? null, listLength: list.length, keys: list[0] && typeof list[0] === 'object' ? Object.keys(list[0]).slice(0, 30) : [] };
        }, `${apiPath}${apiPath.includes('?') ? '&' : '?'}page=${p}&per_page=25`)) as Any;
        const row = out.steps.filter((s) => s.wantedPage === p).map((s) => s.firstRow).pop() ?? '';
        const words = new Set(row.split(/[^\p{L}\p{N}.]+/u).filter((w) => w.length >= 3));
        const server = stringsOf(first.first).join(' | ');
        out.server[p] = { status: first.status, total: first.total, listLength: first.listLength, keys: first.keys, firstRecord: JSON.stringify(first.first).slice(0, 500), tableRowForThatPage: row, wordsOfTheRowFoundInTheRecord: [...words].filter((w) => server.includes(w)).length, wordsInTheRow: words.size };
      }
      out.summary = { clicks: out.steps.length, askedForTheWantedPage: out.steps.filter((s) => s.askedForTheWantedPage).length, rowsOfThatPage: out.steps.filter((s) => s.firstRowMatchesThatPage === true).length, judged: out.steps.filter((s) => s.firstRowMatchesThatPage !== null).length };
      // the same with the first / last buttons, six times: the last-page click did not reload the table once in Pass 2
      out.lastFirst = [];
      for (let i = 0; i < 6; i++) {
        const last = i % 2 === 0;
        const from = guard.ledger.length;
        const t0 = Date.now();
        const error: string | null = await page.locator(last ? 'main .p-paginator-last' : 'main .p-paginator-first').first().click({ timeout: 8000 }).then(() => null).catch((e) => String(e).slice(0, 120));
        for (let k = 0; k < 80 && guard.inFlight() > 0; k++) await page.waitForTimeout(250);
        await page.waitForTimeout(2500);
        const st = await pagerState(page);
        out.lastFirst.push({ click: i + 1, wanted: last ? 'last' : 'first', error, afterMs: Date.now() - t0, report: st.report, currentPage: st.currentPage, rows: st.rows, firstRow: st.firstRow.slice(0, 60), asked: guard.ledger.slice(from).filter((e) => String(e.kind).startsWith('forward') && /[?&]page=/.test(String(e.search))).map((e) => `${e.path}${e.search}`) });
      }
      out.lastFirstSummary = { clicks: out.lastFirst.length, withRowsOfThatPage: out.lastFirst.filter((s) => (s.wanted === 'last' ? s.rows < 25 : s.rows === 25 && !/page=1[3-9]|page=[2-9]/.test(s.asked.join(' ')))).length, askedForThatPage: out.lastFirst.filter((s) => s.asked.some((q) => s.wanted === 'last' ? /page=(1[0-9]|[2-9]\d)/.test(q) : /page=1&/.test(q))).length };
    } catch (error) {
      out.error = String(error).slice(0, 300);
    } finally {
      guard.finalize();
      saveJson(resolve(OUT, `data/verify/pager-repeat~${fileSafe(route)}.json`), out);
      await context.close().catch(() => undefined);
    }
  });
}

// ── the primary action's label: garbled at 100% scale on the whole-page screenshots, clean at 4× ──────────
// What is different: the font that label uses (against a label that renders correctly next to it), the fonts the
// page has loaded, the layers above it, the same button captured again after 1 / 4 / 9 seconds, and at 1×, 2× and 4×.
const LABEL_PAGES = ['custodies', 'custodies/mine', 'expenses'];
for (const route of LABEL_PAGES) {
  test(`primary action label on /app/${route}`, async ({ browser }: { browser: Browser }) => {
    mkdirSync(resolve(OUT, 'data/verify'), { recursive: true });
    mkdirSync(resolve(OUT, 'shots/verify'), { recursive: true });
    const out: Any = { route, at: new Date().toISOString(), captures: [] };
    const fontDump = (page: Any): Promise<Any> => page.evaluate(() => {
      const r = (x: Element) => { const b = x.getBoundingClientRect(); return { x: Math.round(b.x * 100) / 100, y: Math.round(b.y * 100) / 100, w: Math.round(b.width * 100) / 100, h: Math.round(b.height * 100) / 100 }; };
      const shown = (el: Element): boolean => { const b = el.getBoundingClientRect(); return b.width > 1 && b.height > 1; };
      const filled = (el: Element): boolean => { const c = getComputedStyle(el).backgroundColor; return c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent'; };
      const buttons = [...document.querySelectorAll('main .page-header__actions .p-button, main app-page-header .p-button')].filter((el) => shown(el) && !(el.parentElement && el.parentElement.closest('.p-button')));
      const describe = (el: Element): Any => {
        const label = el.querySelector('.p-button-label') ?? el;
        const s = getComputedStyle(label);
        // the layers between the label and the page: anything that would paint it on its own
        const layers: string[] = [];
        for (let a = el; a && a !== document.body; a = a.parentElement) {
          const c = getComputedStyle(a);
          const why = [c.transform !== 'none' ? `transform ${c.transform}` : '', c.willChange !== 'auto' ? `will-change ${c.willChange}` : '', c.contain !== 'none' ? `contain ${c.contain}` : '', c.filter !== 'none' ? `filter ${c.filter}` : '', c.backdropFilter && c.backdropFilter !== 'none' ? `backdrop-filter ${c.backdropFilter}` : '', c.opacity !== '1' ? `opacity ${c.opacity}` : '', c.zoom !== '1' && c.zoom !== 'normal' ? `zoom ${c.zoom}` : '', c.perspective !== 'none' ? `perspective ${c.perspective}` : '', c.animationName !== 'none' ? `animation ${c.animationName}` : '', c.mixBlendMode !== 'normal' ? `blend ${c.mixBlendMode}` : '', c.isolation === 'isolate' ? 'isolation isolate' : '', c.contentVisibility === 'hidden' ? 'content-visibility hidden' : ''].filter(Boolean).join('; ');
          if (why) layers.push(`${a.tagName.toLowerCase()}.${[...a.classList].slice(0, 3).join('.')}: ${why}`);
        }
        const canvas = document.createElement('canvas').getContext('2d');
        const widths: Record<string, number> = {};
        for (const f of [`${s.fontWeight} ${s.fontSize} ${s.fontFamily}`, `${s.fontWeight} ${s.fontSize} Cairo`, `${s.fontWeight} ${s.fontSize} "Segoe UI"`, `${s.fontWeight} ${s.fontSize} Tahoma`, `${s.fontWeight} ${s.fontSize} Arial`]) { canvas.font = f; widths[f] = Math.round(canvas.measureText(label.textContent ?? '').width * 100) / 100; }
        return {
          text: (label.textContent ?? '').replace(/\s+/g, ' ').trim(), el: el.tagName.toLowerCase() + '.' + [...el.classList].join('.'), button: r(el), label: r(label),
          font: { family: s.fontFamily, size: s.fontSize, weight: s.fontWeight, style: s.fontStyle, stretch: s.fontStretch, variant: s.fontVariant, featureSettings: s.fontFeatureSettings, variationSettings: s.fontVariationSettings, opticalSizing: s.fontOpticalSizing, synthesis: s.fontSynthesis, kerning: s.fontKerning, textRendering: s.textRendering, smoothing: (s as Any).webkitFontSmoothing, letterSpacing: s.letterSpacing, wordSpacing: s.wordSpacing, lineHeight: s.lineHeight, direction: s.direction, unicodeBidi: s.unicodeBidi, color: s.color, background: getComputedStyle(el).backgroundColor, textShadow: s.textShadow, webkitTextStroke: (s as Any).webkitTextStrokeWidth, whiteSpace: s.whiteSpace, loaded: document.fonts.check(`${s.fontWeight} ${s.fontSize} ${s.fontFamily.split(',')[0]}`) },
          measuredWidths: widths, layers, animations: el.getAnimations({ subtree: true }).map((a) => `${(a as CSSAnimation).animationName ?? a.id} ${a.playState}`),
        };
      };
      return {
        vw: innerWidth, dpr: devicePixelRatio,
        buttons: buttons.map(describe),
        fonts: [...document.fonts].map((f) => `${(f as FontFace).family} ${(f as FontFace).weight} ${(f as FontFace).style} ${(f as FontFace).status} ${String((f as FontFace).src).slice(-34)}`),
        bodyFont: getComputedStyle(document.body).fontFamily,
      };
    });
    const capture = async (page: Any, dpr: number, tag: string): Promise<void> => {
      const png = `e2e/screenshots/ui-audit/shots/verify/${fileSafe(route)}~label~${tag}~${dpr}x.png`;
      const box = await page.evaluate(() => { const el = document.querySelector('main .page-header__actions .p-button, main app-page-header .p-button'); if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.max(0, b.x - 12), y: Math.max(0, b.y - 12), width: Math.min(innerWidth, b.right + 12) , height: b.height + 24 }; });
      if (!box) return;
      await page.screenshot({ path: resolve(OUT, `shots/verify/${fileSafe(route)}~label~${tag}~${dpr}x.png`), clip: { x: box.x, y: box.y, width: Math.max(8, box.width - box.x), height: box.height } }).catch(() => undefined);
      out.captures.push({ dpr, tag, afterMs: null, png });
    };
    // 1×: the audit's own context
    {
      const { page, context, guard } = await openContext(browser, vpByName('A'), { staticFromDisk: true });
      const t0 = Date.now();
      try {
        await gotoSettle(page, `/app/${route}`, guard);
        await page.evaluate(() => document.fonts.ready);
        out.at1x = await fontDump(page);
        for (const wait of [1000, 3000, 5000]) { await page.waitForTimeout(wait); await capture(page, 1, `t+${Math.round((Date.now() - t0) / 1000)}s`); }
        out.at1xAgain = await fontDump(page);
      } catch (error) { out.error1x = String(error).slice(0, 300); } finally { guard.finalize(); await context.close().catch(() => undefined); }
    }
    // 2× and 4×: fresh contexts that differ only in the device scale
    for (const dpr of [2, 4]) {
      const state = await ensureSession(browser);
      const context = await browser.newContext({ baseURL: BASE, locale: 'ar-EG', timezoneId: 'Africa/Cairo', storageState: state, viewport: { width: 1280, height: 800 }, deviceScaleFactor: dpr, colorScheme: 'light', reducedMotion: 'no-preference', serviceWorkers: 'block' });
      const page = await context.newPage();
      const guard = await installGuard(page);
      try {
        await gotoSettle(page, `/app/${route}`, guard);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(1500);
        out[`at${dpr}x`] = await fontDump(page);
        await capture(page, dpr, 't+1s');
      } catch (error) { out[`error${dpr}x`] = String(error).slice(0, 300); } finally { guard.finalize(); await context.close().catch(() => undefined); }
    }
    saveJson(resolve(OUT, `data/verify/label~${fileSafe(route)}.json`), out);
  });
}

// ── sorting on /app/treasury in the table view: the application's own log holds "Unknown column transactions_count" ──
test('sorting the treasury table', async ({ browser }: { browser: Browser }) => {
  const { page, context, guard } = await openContext(browser, vpByName('A'), { staticFromDisk: true });
  mkdirSync(resolve(OUT, 'data/verify'), { recursive: true });
  const out: Any = { route: 'treasury', at: new Date().toISOString(), steps: [] };
  const state = (): Promise<any> => page.evaluate(() => ({ rows: [...document.querySelectorAll('main .p-datatable-tbody > tr')].filter((tr) => tr.querySelectorAll('td').length >= 2).length, toasts: [...document.querySelectorAll('.toast-host__item')].map((t) => (t.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 120)), errorStates: [...document.querySelectorAll('main .error-state')].map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 100)), empty: [...document.querySelectorAll('main .empty-state')].map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 100)) }));
  try {
    await gotoSettle(page, '/app/treasury', guard);
    await page.evaluate(() => document.fonts.ready);
    const toggle = page.locator('main button, main a').filter({ hasText: /^\s*عرض كجدول\s*$/ }).first();
    out.tableViewButton = await toggle.count();
    let from = guard.ledger.length;
    if (out.tableViewButton) await toggle.click({ timeout: 8000 }).catch((e) => { out.toggleError = String(e).slice(0, 160); });
    for (let k = 0; k < 60 && guard.inFlight() > 0; k++) await page.waitForTimeout(250);
    await page.waitForTimeout(2000);
    out.afterToggle = { ...(await state()), requests: guard.ledger.slice(from).filter((e) => !String(e.path).startsWith('/app/')).map((e) => `${e.method} ${e.path}${e.search ?? ''} → ${e.status ?? '—'}`) };
    out.headers = await page.evaluate(() => [...document.querySelectorAll('main thead th')].map((th) => ({ text: (th.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 30), sortable: th.classList.contains('p-sortable-column') || th.getAttribute('aria-sort') !== null, sort: th.getAttribute('aria-sort') })));
    for (const [i, h] of out.headers.filter((x: any) => x.sortable).slice(0, 6).entries()) {
      const th = page.locator('main thead th[aria-sort]').nth(i);
      from = guard.ledger.length;
      const error = await th.click({ timeout: 8000 }).then(() => null).catch((e) => String(e).slice(0, 140));
      for (let k = 0; k < 80 && guard.inFlight() > 0; k++) await page.waitForTimeout(250);
      await page.waitForTimeout(2000);
      out.steps.push({ column: h.text, error, ariaSort: await th.getAttribute('aria-sort').catch(() => null), ...(await state()), requests: guard.ledger.slice(from).filter((e) => !String(e.path).startsWith('/app/') && !/notifications/.test(String(e.path))).map((e) => `${e.method} ${e.path}${e.search ?? ''} → ${e.status ?? '—'}`) });
    }
  } catch (error) {
    out.error = String(error).slice(0, 300);
  } finally {
    guard.finalize();
    saveJson(resolve(OUT, 'data/verify/sort~treasury.json'), out);
    await context.close().catch(() => undefined);
  }
});

// ── "expand all" / "collapse all" on /app/directions: the click pass saw no change ───────────────────────
test('expand all and collapse all on /app/directions', async ({ browser }: { browser: Browser }) => {
  const { page, context, guard } = await openContext(browser, vpByName('A'), { staticFromDisk: true });
  mkdirSync(resolve(OUT, 'data/verify'), { recursive: true });
  const out: Any = { route: 'directions', at: new Date().toISOString(), steps: [] };
  const count = (): Promise<Any> => page.evaluate(() => {
    const rows = [...document.querySelectorAll('main .p-datatable-tbody > tr')];
    return {
      rows: rows.length,
      drawnRows: rows.filter((tr) => tr.getBoundingClientRect().height > 0).length,
      levels: [...document.querySelectorAll('main .p-datatable-tbody > tr')].map((tr) => (tr.getAttribute('aria-level') ?? tr.className.match(/level[- ]?(\d+)/)?.[1] ?? '')).filter(Boolean).reduce((m: Record<string, number>, l) => { m[l] = (m[l] ?? 0) + 1; return m; }, {}),
      expanded: document.querySelectorAll('main [aria-expanded="true"]').length,
      collapsed: document.querySelectorAll('main [aria-expanded="false"]').length,
      height: document.documentElement.scrollHeight,
      firstRows: rows.slice(0, 4).map((tr) => (tr.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)),
    };
  });
  try {
    await gotoSettle(page, '/app/directions', guard);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);
    out.before = await count();
    for (const name of ['توسيع الكل', 'طي الكل', 'توسيع الكل']) {
      const from = guard.ledger.length;
      const button = page.locator('main button').filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) }).first();
      const found = await button.count();
      const error: string | null = found ? await button.click({ timeout: 8000 }).then(() => null).catch((e) => String(e).slice(0, 140)) : 'button not found';
      for (let k = 0; k < 60 && guard.inFlight() > 0; k++) await page.waitForTimeout(250);
      await page.waitForTimeout(2000);
      out.steps.push({ click: name, found, error, ...(await count()), requests: guard.ledger.slice(from).filter((e) => String(e.kind).startsWith('forward') && !String(e.path).startsWith('/app/') && !/notifications|lookups|broadcasts/.test(String(e.path))).map((e) => `${e.method} ${e.path}${e.search}`) });
    }
  } catch (error) {
    out.error = String(error).slice(0, 300);
  } finally {
    guard.finalize();
    saveJson(resolve(OUT, 'data/verify/expand-all~directions.json'), out);
    await context.close().catch(() => undefined);
  }
});

// ── page size 50 / 100, then a reload: Pass 2 saw "rows 25 → 0" after the reload ────────────────────────
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const toAr = (n: number): string => String(n).split('').map((d) => AR_DIGITS[Number(d)]).join('');
for (const route of ['custodies', 'custodies/movements', 'treasury/1']) {
  test(`page size then reload on /app/${route}`, async ({ browser }: { browser: Browser }) => {
    const { page, context, guard } = await openContext(browser, vpByName('A'), { staticFromDisk: true });
    mkdirSync(resolve(OUT, 'data/verify'), { recursive: true });
    const out: Any = { route, at: new Date().toISOString(), steps: [] };
    const quiet = async (): Promise<void> => { for (let k = 0; k < 80 && guard.inFlight() > 0; k++) await page.waitForTimeout(250); await page.waitForTimeout(2500); };
    const reqs = (from: number): string[] => guard.ledger.slice(from).filter((e) => String(e.kind).startsWith('forward') && !String(e.path).startsWith('/app/') && !/notifications|lookups|broadcasts/.test(String(e.path))).map((e) => `${e.method} ${e.path}${e.search} → ${e.status ?? '—'}`);
    try {
      await gotoSettle(page, `/app/${route}`, guard);
      await page.evaluate(() => document.fonts.ready);
      out.start = await pagerState(page);
      for (const size of [50, 100]) {
        let from = guard.ledger.length;
        const t0 = Date.now();
        const error: string | null = await page.locator('main .p-paginator .p-select').first().click({ timeout: 8000 }).then(() => null).catch((e) => String(e).slice(0, 140));
        await page.waitForTimeout(400);
        const options = await page.locator('.p-select-option').allInnerTexts().catch(() => [] as string[]);
        if (!error) await page.locator('.p-select-option').filter({ hasText: new RegExp(`^\\s*${toAr(size)}\\s*$`) }).first().click({ timeout: 8000 }).then(() => null).catch((e) => { out.steps.push({ size, error: `option not clickable: ${String(e).slice(0, 140)}`, options }); });
        await quiet();
        out.steps.push({ size, error, options, afterMs: Date.now() - t0, ...(await pagerState(page)), requests: reqs(from) });
        from = guard.ledger.length;
        await page.reload({ waitUntil: 'domcontentloaded' });
        await quiet();
        await page.waitForTimeout(2500);
        out.steps.push({ size, afterReload: true, ...(await pagerState(page)), address: page.url().replace(/^https?:\/\/[^/]+/, ''), requests: reqs(from), bodyWords: await page.evaluate(() => (document.querySelector('main')?.innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 260)) });
        await shot(page, `${fileSafe(route)}~size${size}~after-reload`);
        await gotoSettle(page, `/app/${route}`, guard);
      }
    } catch (error) {
      out.error = String(error).slice(0, 300);
    } finally {
      guard.finalize();
      saveJson(resolve(OUT, `data/verify/size-reload~${fileSafe(route)}.json`), out);
      await context.close().catch(() => undefined);
    }
  });
}

// ── Save on a form that is not valid yet ─────────────────────────────────────
const FORMS: { route: string; type: string }[] = [
  { route: 'custodies/new', type: 'new' },
  { route: 'treasury/new', type: 'new' },
  { route: 'treasury/transfer', type: 'new' },
  { route: 'expenses/new', type: 'new' },
  { route: 'hr/employees/new', type: 'new' },
  { route: 'social-cases/1/edit', type: 'edit' },
];
for (const { route, type } of FORMS) {
  test(`Save on /app/${route}`, async ({ browser }: { browser: Browser }) => {
    const { page, context, guard } = await openContext(browser, vpByName('A'), { staticFromDisk: true });
    mkdirSync(resolve(OUT, 'data/verify'), { recursive: true });
    const out: Any = { route, type, at: new Date().toISOString() };
    try {
      await gotoSettle(page, `/app/${route}`, guard);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(600);
      out.before = await page.evaluate(() => {
        const form = document.querySelector('main form');
        const labelOf = (el: Element): string => {
          const id = (el as HTMLElement).id;
          const lab = id ? document.querySelector(`label[for="${id}"]`) : null;
          return ((lab?.textContent ?? el.closest('label')?.textContent ?? el.getAttribute('aria-label') ?? el.getAttribute('placeholder') ?? el.className) as string).replace(/\s+/g, ' ').trim().slice(0, 60);
        };
        const invalid = form ? ([...form.querySelectorAll('.ng-invalid')] as HTMLElement[]).filter((el) => el !== form) : [];
        const typed = form ? [...form.querySelectorAll('input:not([type=hidden]), textarea, p-select, p-datepicker, p-inputnumber')] : [];
        return {
          hasForm: !!form,
          formClass: form?.className ?? null,
          typedControls: typed.length,
          filled: typed.filter((el) => ((el as HTMLInputElement).value ?? '').length > 0 || (el.textContent ?? '').trim().length > 0 && el.tagName.toLowerCase().startsWith('p-')).length,
          invalid: invalid.map((el) => `${el.tagName.toLowerCase()}:${[...el.classList].filter((c) => c.startsWith('ng-invalid')).join('.')} — ${labelOf(el)}`),
          invalidCount: invalid.length,
        };
      });
      out.shotBefore = await shot(page, `${fileSafe(route)}~save~before`);
      const submit = page.locator('main form button[type="submit"]').first();
      const fallback = page.locator('main form button').filter({ hasText: /^(حفظ|إرسال|تحديث|تحويل|إضافة|تسجيل|اعتماد|نشر)/ }).first();
      const button = (await submit.count()) ? submit : fallback;
      out.button = { text: ((await button.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim().slice(0, 40), enabled: await button.isEnabled().catch(() => null), type: await button.getAttribute('type').catch(() => null) };
      const ledgerBefore = guard.ledger.length;
      const writesBefore = guard.writes.length;
      await button.click({ timeout: 8000 }).catch((e) => { out.clickError = String(e).slice(0, 160); });
      // what is said in the 4 seconds after the click
      let said: Any = null;
      for (let i = 0; i < 16; i++) { await page.waitForTimeout(250); said = await whatIsSaid(page); if (said.count) break; }
      out.after = { ...said, saidAfterMs: null, url: page.url().replace(/^https?:\/\/[^/]+/, ''), requestsSinceClick: guard.ledger.slice(ledgerBefore).filter((e) => !String(e.path).startsWith('/app/')).map((e) => `${e.method} ${e.path}${e.search}`), writesSinceClick: guard.writes.slice(writesBefore).map((w) => `${w.method} ${w.path} (answered by the guard)`), arabicMessage: (said?.messages ?? []).some((m: string) => AR.test(m)) };
      out.shotAfter = await shot(page, `${fileSafe(route)}~save~after`);
    } catch (error) {
      out.error = String(error).slice(0, 300);
    } finally {
      guard.finalize();
      saveJson(resolve(OUT, `data/verify/save~${fileSafe(route)}.json`), out);
      await context.close().catch(() => undefined);
    }
  });
}
