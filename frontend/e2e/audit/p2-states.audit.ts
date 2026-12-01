import { test, type Browser } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BASE, OUT, fileSafe, routesFromEnv, vpByName, type PageSpec, type Viewpoint } from './lib/env';
import { openContext, saveJson, relogin, ensureSession } from './lib/runner';
import { PROFILES, meOverride, listOverride, emptyJson, failApi, snap, diff, aim, shootJpeg, closeAll, gotoSettle, sampledTargets, measureAll, dialogInfo, type Snap } from './lib/states';
import { clickAll, keyboardSample, fillRequired, waitQuiet, readOptions, type ClickRecord } from './lib/clicker';
import { overlaysNow } from './lib/measure';
import { installRuntime } from './lib/runtime';

/**
 * PASS 2 — every state of every page but "ready" (brief §4):
 *   role-limited views · the server failing once + Retry · no record at all ·
 *   no results for a filter · some results · page 2 / last page / page size /
 *   every sort · the filters panel · every control clicked (every dialog closed
 *   by its button, by Escape and by a click outside; its confirm answered by the
 *   guard) · Enter / Space · forms (empty submit, unsaved-changes warning, a
 *   guarded save) · deep links · back / forward / reload.
 * Viewpoints: A (light 1280) carries the functional states; B (dark 1280) and
 * F (dark 360) repeat the visual ones (error, empty, no results, dialog,
 * filters panel, toast).
 *
 *   AUDIT_ROUTES=custodies AUDIT_VPS=A npx playwright test -c e2e/audit/playwright.config.ts p2-states
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const toEn = (s: string): string => [...String(s)].map((c) => { const i = '٠١٢٣٤٥٦٧٨٩'.indexOf(c); return i >= 0 ? String(i) : c; }).join('');
const nums = (s: string): number[] => (toEn(s ?? '').match(/\d+/g) ?? []).map(Number);

const wholeJpeg = async (page: Any, vp: Viewport, path: string): Promise<void> => {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: vp.width, height: Math.min(Math.max(vp.height, height), 9000) });
  await page.waitForTimeout(380);
  await page.screenshot({ path, type: 'jpeg', quality: 62 }).catch(() => undefined);
  await page.setViewportSize({ width: vp.width, height: vp.height });
  await page.waitForTimeout(160);
};

const LIST_API: Record<string, string> = {
  treasury: 'treasury', custodies: 'custodies', transfers: 'custody-transfers', expenses: 'expenses', 'expenses/edit-requests': 'expenses/edit-requests',
  'social-cases': 'social-cases', 'hr/employees': 'hr/employees', 'hr/salaries': 'hr/salaries', 'procurement/purchase': 'purchase-requests', 'procurement/maintenance': 'maintenance-requests', tasks: 'tasks', users: 'users',
};
const firstId = async (page: Any, route: string): Promise<string | null> => {
  const api = Object.keys(LIST_API).sort((a, b) => b.length - a.length).find((k) => route === k || route.startsWith(k + '/'));
  if (!api) return null;
  const response = await page.request.get(`/api/v1/${LIST_API[api]}?per_page=3&sort=id&sort_dir=asc`);
  if (!response.ok()) return null;
  const json = await response.json();
  return json.data?.[0]?.id ? String(json.data[0].id) : null;
};

async function capture(browser: Browser, spec: PageSpec, vps: Viewpoint[]): Promise<void> {
  const dataPath = resolve(OUT, 'data/states', `${fileSafe(spec.route)}.json`);
  if (process.env.AUDIT_SKIP_EXISTING === '1' && existsSync(dataPath)) {
    // a file left half-written by an interruption is not "existing": that page is taken again from the start
    try {
      if (JSON.parse(readFileSync(dataPath, 'utf8')).finished === true) return;
    } catch {
      // unreadable: take it again
    }
  }
  const safe = fileSafe(spec.route);
  mkdirSync(resolve(OUT, 'shots/state'), { recursive: true });
  const started = Date.now();
  const ctxA = await openContext(browser, vps[0], { staticFromDisk: true });
  const page = ctxA.page as Any;
  const guard = ctxA.guard;
  const hooks = ctxA.hooks;
  const data: Any = { route: spec.route, kind: spec.kind, record: spec.record, startedAt: new Date().toISOString(), steps: {}, log: [] };
  const save = (): void => {
    saveJson(dataPath, {
      ...data,
      ledger: guard.ledger.filter((e) => !e.path.startsWith('/app/') && e.kind !== 'forward').map((e) => ({ m: e.method, p: e.path + e.search, k: e.kind, s: e.status })),
      ledgerAll: guard.ledger.filter((e) => !e.path.startsWith('/app/')).map((e) => ({ m: e.method, p: e.path + e.search, k: e.kind, s: e.status })),
      writes: guard.writes.map((w) => ({ m: w.method, p: w.path, body: w.body.slice(0, 200) })),
      events: ctxA.events,
      total: Date.now() - started,
    });
  };
  const step = async (name: string, fn: () => Promise<Any>): Promise<void> => {
    const t = Date.now();
    try {
      data.steps[name] = (await fn()) ?? {};
    } catch (error) {
      data.steps[name] = { error: String((error as Error)?.stack ?? error).slice(0, 500) };
    }
    data.steps[name]._ms = Date.now() - t;
    save();
  };
  const open = async (url: string): Promise<Snap> => {
    await gotoSettle(page, url, guard);
    if (page.url().includes('/login')) {
      await relogin(browser);
      await gotoSettle(page, url, guard);
    }
    return snap(page);
  };

  // ── ready: the address this page really has ────────────────────────────────
  let used = `/app/${spec.route}`;
  await step('ready', async () => {
    const readyFile = resolve(OUT, 'data/ready', `${safe}__A.json`);
    if (existsSync(readyFile)) {
      const prior = JSON.parse(readFileSync(readyFile, 'utf8'));
      if (prior.routeUsed) used = `/app/${prior.routeUsed}`;
    }
    await open(used);
    let fallback: Any = null;
    const err = page.locator('main .error-state');
    if (spec.record && (await err.count()) && !existsSync(readyFile)) {
      const alt = await firstId(page, spec.route);
      if (alt) {
        used = `/app/${spec.route.replace(/\/1(?=\/|$)/, `/${alt}`)}`;
        await open(used);
        fallback = { tried: spec.route, used, error: (await err.first().innerText().catch(() => '')).slice(0, 160) };
      }
    }
    await page.evaluate(installRuntime);
    const m = await measureAll(page, vps[0].theme);
    const targets = await sampledTargets(page);
    const s = await snap(page);
    return { url: used, finalUrl: page.url(), fallback, rows: s.rows, report: s.report, pager: s.pager, targets: targets.map((t: Any) => ({ id: t.id, path: t.path, name: t.name, el: t.el, kind: t.kind, href: t.href })), firstRow: m.tables?.[0]?.rows?.[0]?.cells?.map((c: Any) => c.text) ?? [], sortable: m.tables?.[0]?.header?.map((h: Any, i: number) => ({ i, field: h.field, text: h.text, sortable: h.sortable })).filter((h: Any) => h.sortable && h.arrow !== 'none') ?? [], tables: m.tables?.length ?? 0, hasForm: (m.forms ?? []).length, hasFilters: !!(await page.locator('app-table-filters').count()), hasViews: !!(await page.locator('app-table-views').count()), tabs: m.tabs?.flatMap((t: Any) => t.tabs.map((x: Any) => x.text)) ?? [], reportNums: nums(s.report ?? '') };
  });
  const ready = data.steps.ready;
  const baseRows: number = ready.rows ?? 0;

  // ── role-limited: which buttons disappear ─────────────────────────────────
  await step('roles', async () => {
    // compared by what a control IS (its kind of element and its name), not by the audit's own id: fewer header buttons move every id
    const strip = (el: string): string => String(el).replace(/\[\d+\]/g, '').replace(/#[\w-]+/g, '');
    const keyOf = (t: Any): string => `${strip(t.el)}|${t.name}`;
    const count = (list: Any[]): Map<string, number> => list.reduce((m, t) => m.set(keyOf(t), (m.get(keyOf(t)) ?? 0) + 1), new Map<string, number>());
    const baseline = count(ready.targets ?? []);
    const out: Any = {};
    for (const [name, profile] of Object.entries(PROFILES)) {
      hooks.onGet = meOverride(profile);
      try {
        await open(used);
        const s = await snap(page);
        const now = await sampledTargets(page);
        const nowCount = count(now);
        out[name] = {
          url: s.url,
          errorStates: s.errors,
          sidebarLinks: await page.locator('.sidebar__link').count(),
          gone: [...baseline].filter(([k]) => !nowCount.has(k)).map(([k]) => k.split('|').slice(1).join('|')),
          fewer: [...baseline].filter(([k, n]) => (nowCount.get(k) ?? 0) > 0 && nowCount.get(k) < n).map(([k, n]) => `${k.split('|').slice(1).join('|')} ×${n} → ×${nowCount.get(k)}`),
          appeared: [...nowCount].filter(([k]) => !baseline.has(k)).map(([k]) => k.split('|').slice(1).join('|')),
          keptActions: now.filter((t: Any) => t.kind === 'button' || t.kind === 'link').map((t: Any) => t.name).filter((n: string) => n && !/^(بحث|عوامل التصفية|العروض|إجراءات إضافية|المزيد|First|Previous|Next|Last|Rows)/.test(n)),
        };
      } finally {
        hooks.onGet = undefined;
      }
    }
    return out;
  });

  // ── the server failing once, and its Retry ────────────────────────────────
  const errorState = async (p: Any, g: Any, h: Any, vp: Viewport, tag: string): Promise<Any> => {
    const fail = failApi();
    h.onGet = fail.handler;
    try {
      await gotoSettle(p, used, g);
      await p.waitForTimeout(500);
      const s1 = await snap(p);
      const m1 = await measureAll(p, vp.theme);
      await shootJpeg(p, resolve(OUT, `shots/state/${tag}__error.jpg`));
      fail.disarm();
      const retry = p.locator('main .error-state button').first();
      const retryName = (await retry.count()) ? ((await retry.innerText()) || '').trim() : null;
      let after: Any = null;
      if (retryName) {
        await retry.click({ timeout: 4000 }).catch(() => undefined);
        await waitQuiet(p, g, 5000);
        await p.waitForTimeout(400);
        const s2 = await snap(p);
        after = { errors: s2.errors.length, rows: s2.rows, mainChars: s2.len, recovered: s2.errors.length === 0 };
      }
      h.onGet = undefined;
      const e = m1.errorStates?.[0];
      return { failedRequests: fail.hits, errorShown: s1.errors, retryButton: retryName, buttons: e?.buttons ?? [], title: e?.title ?? null, text: e?.text ?? null, rect: e?.rect ?? null, centred: e ? Math.abs(e.rect.x + e.rect.w / 2 - vp.width / 2) <= 2 : null, toasts: s1.toasts, rawServerText: /(Whoops|Stack trace|SQLSTATE|Exception)/.test(JSON.stringify(s1.errors)), after };
    } finally {
      h.onGet = undefined;
    }
  };
  await step('error500', async () => {
    hooks.onGet = undefined;
    await gotoSettle(page, used, guard);
    const r = await errorState(page, guard, hooks, vps[0], `${safe}~A`);
    return r;
  });

  // ── no record at all ──────────────────────────────────────────────────────
  const emptyState = async (p: Any, g: Any, h: Any, vp: Viewport, tag: string): Promise<Any> => {
    h.onGet = listOverride((json) => { emptyJson(json); });
    try {
      await gotoSettle(p, used, g);
      await p.waitForTimeout(400);
      const s = await snap(p);
      const m = await measureAll(p, vp.theme);
      await wholeJpeg(p, vp, resolve(OUT, `shots/state/${tag}__empty.jpg`));
      return { emptyStates: m.emptyStates, tables: (m.tables ?? []).map((t: Any) => ({ title: t.title, rows: t.rowCount, empty: t.empty, toolbar: !!t.toolbar, pager: !!t.pager })), mainChars: s.len, url: s.url, errorStates: s.errors };
    } finally {
      h.onGet = undefined;
    }
  };
  await step('empty', async () => {
    hooks.onGet = undefined;
    await gotoSettle(page, used, guard);
    const plain = await emptyState(page, guard, hooks, vps[0], `${safe}~A`);
    // the same state for a role that may do nothing: a call to action must not be offered (H4)
    const profile = PROFILES.allFalse;
    hooks.onGet = async (route: Any, path: string) => (await meOverride(profile)(route, path)) || (await listOverride((json) => { emptyJson(json); })(route, path));
    await gotoSettle(page, used, guard);
    const limited = await measureAll(page, vps[0].theme);
    hooks.onGet = undefined;
    return { ...plain, limitedActions: limited.emptyStates?.map((e: Any) => e.action) ?? [] };
  });

  // ── no results for a filter, then some results ────────────────────────────
  await step('search', async () => {
    if (!baseRows) return { skipped: 'no rows on this page' };
    hooks.onGet = undefined;
    const none = await open(`${used}${used.includes('?') ? '&' : '?'}q=${encodeURIComponent('زززز كككك')}`);
    const mNone = await measureAll(page, vps[0].theme);
    await shootJpeg(page, resolve(OUT, `shots/state/${safe}~A__noresults.jpg`));
    const searchBox = await page.locator('.ledger-table__filter').count();
    const clearButtons = mNone.emptyStates?.flatMap((e: Any) => [e.action].filter(Boolean)) ?? [];
    let cleared: Any = null;
    if (clearButtons.length) {
      await page.locator('main .empty-state .p-button, main .empty-state a').first().click({ timeout: 3000 }).catch(() => undefined);
      await waitQuiet(page, guard, 3000);
      cleared = { rows: (await snap(page)).rows, url: page.url() };
    }
    // some results: a word of the first row
    const words = (ready.firstRow ?? []).flatMap((c: string) => String(c).split(/[\s<>:/()،-]+/)).filter((w: string) => /^[\u0600-\u06FF]{3,}$/.test(w));
    let some: Any = null;
    for (const w of [...new Set(words)].slice(0, 6)) {
      const s = await open(`${used}?q=${encodeURIComponent(w)}`);
      if (s.rows > 0 && s.rows < baseRows) { some = { term: w, rows: s.rows, report: s.report, pageOne: nums(s.report ?? '')[0] === 1 }; break; }
      if (s.rows === 0 && !some) some = { term: w, rows: 0, note: 'no rows for this word' };
    }
    return { none: { rows: none.rows, emptyStates: mNone.emptyStates, toolbarKept: searchBox > 0, clearButtons, url: none.url, pagerText: none.pager }, cleared, some };
  });

  // ── pager: page 2, the last page, the page size, every sort ───────────────
  await step('pager', async () => {
    if (!baseRows || !(await page.locator('.p-paginator').count())) return { skipped: 'no pager / no rows' };
    await open(used);
    const [x0, y0, z0] = ready.reportNums?.length >= 3 ? [ready.reportNums[0], ready.reportNums[1], ready.reportNums[ready.reportNums.length - 1]] : [];
    const perPage = y0 - x0 + 1;
    const lastPage = Math.ceil(z0 / perPage);
    const out: Any = { perPage, total: z0, lastPage, page2: null, last: null, sizes: [], sorts: [], options: null };
    const state = async (): Promise<Any> => { const s = await snap(page); const first = await page.locator('.p-datatable-tbody tr').first().locator('td').first().innerText({ timeout: 1500 }).catch(() => '');
      const row = await page.locator('.p-datatable-tbody tr').first().innerText({ timeout: 1500 }).then((t: string) => t.replace(/\s+/g, ' ').trim().slice(0, 200)).catch(() => ''); const cur = await page.locator('.p-paginator-page[aria-current="page"], .p-paginator-page-selected, .p-paginator-page-active').first().innerText({ timeout: 800 }).catch(() => ''); return { rows: s.rows, report: s.report, first: first.replace(/\s+/g, ' ').trim().slice(0, 40), row, currentPage: toEn(cur.trim()), nums: nums(s.report ?? '') }; };
    out.page1 = await state();
    if (lastPage > 2) {
      await page.locator('.p-paginator-last').first().click({ timeout: 4000 }).catch(() => undefined);
      await waitQuiet(page, guard, 4000);
      const st = await state();
      out.last = { ...st, rowsShould: z0 - perPage * (lastPage - 1) };
      await open(used);
    }
    const pageButtons = page.locator('.p-paginator-page');
    if ((await pageButtons.count()) >= 2) {
      await pageButtons.nth(1).click();
      await waitQuiet(page, guard, 4000);
      out.page2 = { ...(await state()), rowsShould: Math.min(perPage, z0 - perPage) };
      await shootJpeg(page, resolve(OUT, `shots/state/${safe}~A__page2.jpg`));
    }
    if (lastPage === 2 && out.page2) out.last = { ...(out.page2 as Any), rowsShould: z0 - perPage, note: 'page 2 is the last page' };
    // page size
    await open(used);
    const sel = page.locator('.p-paginator .p-select-dropdown, .p-paginator .p-select-label').first();
    if (await sel.count()) {
      await sel.click();
      await page.waitForTimeout(350);
      out.options = await readOptions(page);
      const labels: string[] = out.options?.items ?? [];
      for (const want of [10, 50, 100]) {
        const idx = labels.findIndex((l) => toEn(l.trim()) === String(want));
        if (idx < 0) { out.sizes.push({ size: want, offered: false }); continue; }
        if (await sel.count() === 0 || !(await page.locator('.p-select-option').count())) { await sel.click(); await page.waitForTimeout(300); }
        try {
          await page.locator('.p-select-option').nth(idx).click({ timeout: 3000 });
          await waitQuiet(page, guard, 4000);
          out.sizes.push({ size: want, offered: true, ...(await state()) });
        } catch (error) {
          out.sizes.push({ size: want, offered: true, error: String(error).slice(0, 160) });
          break;
        }
      }
      await page.keyboard.press('Escape').catch(() => undefined);
    }
    // sorts — the first row's whole text and the sorted column's first cell tell whether the order really changed
    await open(used);
    const rowText = async (index: number): Promise<string> => page.locator('.p-datatable-tbody tr').first().locator('td').nth(index).innerText({ timeout: 1500 }).catch(() => '');
    for (const h of (ready.sortable ?? []).slice(0, 12)) {
      const th = page.locator('.p-datatable-thead th').nth(h.i);
      const before = guard.ledger.length;
      await th.click({ timeout: 4000 }).catch(() => undefined);
      await waitQuiet(page, guard, 4000);
      const asc = { ariaSort: await th.getAttribute('aria-sort'), ...(await state()), row: await rowText(h.i), request: guard.ledger.slice(before).filter((e) => !e.path.startsWith('/app/')).map((e) => `${e.path}${e.search}`.slice(0, 160)).pop() ?? null };
      const before2 = guard.ledger.length;
      await th.click({ timeout: 4000 }).catch(() => undefined);
      await waitQuiet(page, guard, 4000);
      const desc = { ariaSort: await th.getAttribute('aria-sort'), ...(await state()), row: await rowText(h.i), request: guard.ledger.slice(before2).filter((e) => !e.path.startsWith('/app/')).map((e) => `${e.path}${e.search}`.slice(0, 160)).pop() ?? null };
      out.sorts.push({ column: h.text, field: h.field, asc, desc, orderChanged: asc.row !== desc.row });
    }
    return out;
  });

  // ── the status chips: the number in the chip against the rows it brings ────
  await step('chips', async () => {
    let n = await page.locator('.filter-chips__chip').count();
    // a page without rows comes to this step still showing its empty / failed state, where the chips are not drawn:
    // count on the page as it opens before saying there are none
    if (!n) { await open(used); n = await page.locator('.filter-chips__chip').count(); }
    if (!n) return { skipped: 'no status chips on this page' };
    await open(used);
    const out: Any[] = [];
    for (let i = 0; i < Math.min(n, 8); i++) {
      const c = page.locator('.filter-chips__chip').nth(i);
      const label = (await c.innerText()).replace(/\s+/g, ' ').trim();
      await c.click({ timeout: 4000 }).catch(() => undefined);
      await waitQuiet(page, guard, 3500);
      await page.waitForTimeout(500);
      const s = await snap(page);
      const count = nums(label.match(/\(([^)]*)\)\s*$/)?.[1] ?? '')[0] ?? null;
      const dataRows = [...(s.report ?? '').matchAll(/\d+/g)].length;
      const stamps = (await page.evaluate((): Record<string, number> => {
        const counts: Record<string, number> = {};
        document.querySelectorAll('.p-datatable-tbody .stamp').forEach((e) => { const t = (e.textContent ?? '').replace(/\s+/g, ' ').trim(); counts[t] = (counts[t] ?? 0) + 1; });
        return counts;
      })) as Record<string, number>;
      out.push({ chip: label, says: count, stamps, rows: s.rows, pager: s.report, pagerNums: nums(s.report ?? ''), url: page.url().replace(/^https?:\/\/[^/]+/, '') });
      void dataRows;
    }
    return out;
  });

  // ── the filters panel ─────────────────────────────────────────────────────
  let filterUrl: string | null = null;
  await step('filters', async () => {
    if (!ready.hasFilters) return { skipped: 'no filters on this page' };
    await open(used);
    const btn = page.locator('app-table-filters button.p-button').first();
    await btn.click();
    await page.waitForTimeout(350);
    const ov = (await page.evaluate(overlaysNow)) as Any[];
    const panel = ov.find((o) => o.type === 'panel');
    const m = await measureAll(page, vps[0].theme);
    await shootJpeg(page, resolve(OUT, `shots/state/${safe}~A__filters.jpg`));
    const selects = page.locator('.table-filters__field .p-select, .table-filters__field p-datepicker, .table-filters__field .p-inputwrapper');
    const optionSets: Any[] = [];
    const count = Math.min(await selects.count(), 6);
    for (let i = 0; i < count; i++) {
      await selects.nth(i).click({ timeout: 2000 }).catch(() => undefined);
      await page.waitForTimeout(320);
      optionSets.push(await readOptions(page));
      await page.keyboard.press('Escape').catch(() => undefined);
      await page.waitForTimeout(180);
    }
    // apply the second option of the first select
    let applied: Any = null;
    if (count) {
      const before = guard.ledger.length;
      await page.locator('.table-filters__field .p-select').first().click({ timeout: 2000 }).catch(() => undefined);
      await page.waitForTimeout(320);
      const opts = page.locator('.p-select-option');
      if ((await opts.count()) >= 2) {
        await opts.nth(1).click();
        await page.locator('.table-filters__actions .p-button').last().click();
        await waitQuiet(page, guard, 4000);
        const s = await snap(page);
        const badge = (await btn.innerText()).replace(/\s+/g, ' ').trim();
        applied = { rows: s.rows, report: s.report, chips: s.chips, badge, url: page.url(), request: guard.ledger.slice(before).filter((e) => !e.path.startsWith('/app/')).map((e) => `${e.path}${e.search}`.slice(0, 220)).pop() ?? null };
        filterUrl = page.url();
        await shootJpeg(page, resolve(OUT, `shots/state/${safe}~A__filtered.jpg`));
        await page.locator('.table-filters__chip--clear').first().click({ timeout: 2500 }).catch(() => undefined);
        await waitQuiet(page, guard, 3000);
        const s2 = await snap(page);
        applied.afterClear = { rows: s2.rows, chips: s2.chips, url: page.url() };
      }
    }
    await closeAll(page);
    return { panel: panel ? { fullyInsideViewport: panel.fullyInsideViewport, rect: { x: panel.x, y: panel.y, w: panel.w, h: panel.h }, fields: (m.gaps ?? []).filter((g: Any) => /table-filters__panel/.test(g.p)).length } : null, optionSets, overlaps: m.overlaps.pairs.filter((p: Any) => p.cat === 'block' && /table-filters/.test(p.a.el + p.b.el)).slice(0, 10), clipped: m.clipped.filter((c: Any) => /table-filters/.test(String(c.clipper))).slice(0, 8), applied };
  });

  // ── the saved-views panel ─────────────────────────────────────────────────
  await step('views', async () => {
    if (!ready.hasViews) return { skipped: 'no saved views on this page' };
    await open(used);
    const btn = page.locator('app-table-views .p-button').first();
    await btn.click();
    await page.waitForTimeout(350);
    const ov = (await page.evaluate(overlaysNow)) as Any[];
    const panel = ov.find((o) => o.type !== 'tooltip');
    await shootJpeg(page, resolve(OUT, `shots/state/${safe}~A__views.jpg`));
    const text = panel ? String(panel.text).slice(0, 400) : null;
    await page.keyboard.press('Escape');
    return { opened: !!panel, type: panel?.type, insideViewport: panel?.fullyInsideViewport, text, closedByEscape: ((await page.evaluate(overlaysNow)) as Any[]).every((o) => o.type === 'tooltip') };
  });

  // ── every control clicked ─────────────────────────────────────────────────
  await step('clicks', async () => {
    hooks.onGet = undefined;
    await open(used);
    const res = await clickAll(page, guard, used.replace(/^\/app\//, ''), `${safe}~A`, vps[0].theme);
    return { total: res.records.length, dialogs: res.dialogs, dead: res.dead, covered: res.covered, records: res.records };
  });

  // ── Enter and Space ───────────────────────────────────────────────────────
  await step('keyboard', async () => {
    const ts = (ready.targets ?? []).filter((t: Any) => (t.kind === 'button' || t.kind === 'link') && t.href !== '#main-content' && !/sidebar|topbar|skip-link/.test(t.el)).slice(0, 2);
    const row = (ready.targets ?? []).find((t: Any) => /^tr/.test(t.el));
    const sample = [...ts, ...(row ? [row] : [])];
    if (!sample.length) return { skipped: 'nothing to activate' };
    return keyboardSample(page, guard, used.replace(/^\/app\//, ''), `${safe}~A`, sample);
  });

  // ── forms ─────────────────────────────────────────────────────────────────
  await step('form', async () => {
    if (!ready.hasForm) return { skipped: 'no form on this page' };
    const isEdit = /\/(edit|edit-request)$/.test(used.split('?')[0]);
    const form = page.locator('main form').first();
    const submitOf = (): Any => {
      const s = form.locator('button[type="submit"]');
      return s;
    };
    // (a) submitted empty
    await open(used);
    let submit = submitOf().last();
    if (!(await submit.count())) submit = form.locator('button.p-button:not(.p-button-text):not(.p-button-outlined)').last();
    const empty: Any = { submit: ((await submit.count()) ? (await submit.innerText()) : '(none)').trim(), enabled: (await submit.count()) ? await submit.isEnabled() : null };
    if (await submit.count() && empty.enabled) {
      const before = guard.writes.length;
      const beforeLedger = guard.ledger.length;
      await submit.click({ timeout: 3000 }).catch(() => undefined);
      await page.waitForTimeout(1600);
      empty.toasts = (await page.locator('.toast-host__item').allInnerTexts()).map((t: string) => t.replace(/\s+/g, ' ').trim().slice(0, 120));
      empty.requests = guard.ledger.slice(beforeLedger).filter((e) => !e.path.startsWith('/app/')).map((e) => `${e.method} ${e.path}${e.search}`);
      empty.formClass = await form.getAttribute('class').catch(() => null);
      empty.pristineControls = await page.locator('main form .ng-pristine').count();
      empty.invalidControls = await page.locator('main form .ng-invalid').count();
      const errors = await page.locator('main .field__error').allInnerTexts();
      empty.errors = errors.map((e) => e.replace(/\s+/g, ' ').trim().slice(0, 80));
      empty.invalidFields = await page.locator('main .field--invalid, main .ng-invalid:not(.ng-pristine)').count();
      empty.focusAfter = await page.evaluate(() => { const a = document.activeElement as HTMLElement | null; return a ? `${a.tagName.toLowerCase()}#${a.id || ''}.${String(a.className).slice(0, 30)}` : 'body'; });
      empty.writesSent = guard.writes.length - before;
      empty.focusOnInvalid = await page.evaluate(() => !!document.activeElement?.closest('.field--invalid, .ng-invalid'));
      await shootJpeg(page, resolve(OUT, `shots/state/${safe}~A__form-errors.jpg`));
    }
    // (b) a change, then leaving: the unsaved-changes warning
    const unsaved: Any = {};
    await open(used);
    // type into the first editable text control — addressed by its box, the page has just been reloaded
    const editable = page.locator('main form input[type="text"], main form input:not([type]), main form input[type="number"], main form input[type="search"], main form textarea');
    let typed = false;
    const typeInto = async (index: number): Promise<boolean> => {
      const el = editable.nth(index);
      if (!(await el.count()) || !(await el.isVisible()) || (await el.isDisabled()) || (await el.getAttribute('readonly'))) return false;
      const box = await el.boundingBox();
      if (!box) return false;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.keyboard.press('End');
      await page.keyboard.type(' تدقيق');
      return true;
    };
    for (let i = 0; i < Math.min(await editable.count(), 10) && !typed; i++) typed = await typeInto(i);
    unsaved.typed = typed;
    if (typed) {
      const path = used.split('?')[0];
      const links = (ready.targets ?? []).filter((t: Any) => t.kind === 'link' && t.href && t.href.startsWith('/app/') && t.href.split('?')[0] !== path);
      const buttons = (ready.targets ?? []).filter((t: Any) => t.kind === 'button' && /عودة|إلغاء|رجوع/.test(t.name ?? '') && t.href);
      const leave = [...buttons, ...links][0];
      unsaved.leaveControl = leave ? `${leave.name} → ${leave.href}` : null;
      if (leave) {
        const leftTo = (): boolean => { try { return new URL(page.url()).pathname === new URL(String(leave.href), BASE).pathname; } catch { return false; } };
        const leaveTarget = page.locator(`main a[href="${leave.href}"]`).first();
        if (!(await leaveTarget.count())) unsaved.leaveNote = 'the control is not an anchor with that address';
        const seen: Any[] = [];
        page.on('dialog', async (d) => { seen.push({ type: d.type(), message: d.message().slice(0, 200) }); await d.dismiss().catch(() => undefined); });
        if (await leaveTarget.count()) await leaveTarget.first().click({ timeout: 3000 }).catch(() => undefined);
        await page.waitForTimeout(900);
        unsaved.warning = seen[0] ?? null;
        unsaved.stayedAfterDismiss = !leftTo();
        page.removeAllListeners('dialog');
        page.on('dialog', async (d) => { await d.accept().catch(() => undefined); });
        if (unsaved.warning && unsaved.stayedAfterDismiss) {
          // still on the page with the change: accept this time
          if (await leaveTarget.count()) await leaveTarget.first().click({ timeout: 3000 }).catch(() => undefined);
          await page.waitForTimeout(1100);
          unsaved.leftAfterAccept = leftTo();
        } else if (!unsaved.warning) {
          // no warning at all: type again and leave
          await open(used);
          for (let i = 0; i < Math.min(await editable.count(), 10) && !typed; i++) typed = await typeInto(i);
          if (await leaveTarget.count()) await leaveTarget.first().click({ timeout: 3000 }).catch(() => undefined);
          await page.waitForTimeout(1100);
          unsaved.leftWithoutWarning = leftTo();
        }
        page.removeAllListeners('dialog');
      }
    }
    // (c) a save, answered by the guard
    const save: Any = {};
    await open(used);
    submit = submitOf().last();
    if (!(await submit.count())) submit = form.locator('button.p-button:not(.p-button-text):not(.p-button-outlined)').last();
    if (await submit.count()) {
      const before = guard.writes.length;
      save.filled = await fillRequired(page, 'main form', guard);
      if (await submit.isEnabled()) {
        await submit.click({ timeout: 3000 }).catch(() => undefined);
        await waitQuiet(page, guard, 4000);
        await page.waitForTimeout(400);
        const s = await snap(page);
        save.writes = guard.writes.slice(before).map((w) => `${w.method} ${w.path}`);
        save.toasts = s.toasts;
        save.urlAfter = s.url;
        save.errorsAfter = (await page.locator('main .field__error').allInnerTexts()).map((e) => e.replace(/\s+/g, ' ').trim().slice(0, 80)).slice(0, 6);
        await shootJpeg(page, resolve(OUT, `shots/state/${safe}~A__form-save.jpg`));
      } else save.note = 'the save button is disabled even after filling';
    }
    return { empty, unsaved, save, isEdit };
  });

  // ── deep links, back / forward, reload ────────────────────────────────────
  await step('links', async () => {
    const out: Any = { tabs: [], filter: null, back: null, reload: null };
    // tabs by address
    const tabs = page.locator('main [role="tab"]');
    const n = await tabs.count();
    for (let i = 0; i < Math.min(n, 8); i++) {
      await open(used);
      const t = page.locator('main [role="tab"]').nth(i);
      const label = (await t.innerText()).replace(/\s+/g, ' ').trim();
      await t.click();
      await waitQuiet(page, guard, 3000);
      const url = page.url();
      const idx = i;
      await open(url.replace(/^https?:\/\/[^/]+\/app\//, ''));
      const selected = await page.locator('main [role="tab"][aria-selected="true"]').allInnerTexts();
      out.tabs.push({ tab: label, address: url.replace(/^https?:\/\/[^/]+/, ''), opensIt: selected.map((s: string) => s.replace(/\s+/g, ' ').trim()).includes(label), selectedInstead: selected.map((s: string) => s.replace(/\s+/g, ' ').trim()).join(' | '), idx });
    }
    if (filterUrl) {
      const s = await open(filterUrl.replace(/^https?:\/\/[^/]+\/app\//, ''));
      out.filter = { address: filterUrl.replace(/^https?:\/\/[^/]+/, ''), chips: s.chips, rows: s.rows };
    }
    // back / forward through a detail page
    await open(used);
    const beforeLeaving = await snap(page);
    const detailLink = (ready.targets ?? []).find((t: Any) => t.kind === 'link' && t.href && /^\/app\/.+\/\d+/.test(t.href) && t.href !== used);
    if (detailLink) {
      const hit = (await aim(page, detailLink.id)) as Any;
      if (hit?.self) await page.mouse.click(hit.cx, hit.cy);
      await waitQuiet(page, guard, 4000);
      const detailUrl = page.url();
      await page.goBack();
      await waitQuiet(page, guard, 4000);
      const back = await snap(page);
      out.back = { detail: detailUrl.replace(/^https?:\/\/[^/]+/, ''), returnedTo: back.url, rowsKept: back.rows === beforeLeaving.rows, pagerKept: back.pager === beforeLeaving.pager, scrollY: await page.evaluate(() => window.scrollY) };
      await page.goForward();
      await waitQuiet(page, guard, 4000);
      out.back.forwardAgain = page.url() === detailUrl;
    } else out.back = { skipped: 'no link to a detail page' };
    // reload keeps the table's page size
    const sizes = data.steps.pager?.sizes?.filter((s: Any) => s.offered).map((s: Any) => s.size) ?? [];
    if (sizes.length) {
      await open(used);
      const sel = page.locator('.p-paginator .p-select-dropdown, .p-paginator .p-select-label').first();
      await sel.click();
      await page.waitForTimeout(300);
      const labels = (await readOptions(page))?.items ?? [];
      const idx = labels.findIndex((l: string) => toEn(l.trim()) === String(sizes[sizes.length - 1]));
      if (idx >= 0) {
        await page.locator('.p-select-option').nth(idx).click();
        await waitQuiet(page, guard, 3000);
        const rowsBefore = (await snap(page)).rows;
        await page.reload({ waitUntil: 'commit' });
        await waitQuiet(page, guard, 5000);
        const s = await snap(page);
        out.reload = { pageSize: sizes[sizes.length - 1], rowsBefore, rowsAfterReload: s.rows, kept: s.rows === rowsBefore, theme: await page.evaluate(() => document.documentElement.getAttribute('data-theme')) };
      }
    }
    return out;
  });

  data.log.push(`A done in ${Date.now() - started}ms`);
  await ctxA.context.close().catch(() => undefined);

  // ── the visual states in dark and on a phone ──────────────────────────────
  for (const vp of vps.slice(1)) {
    const ctx = await openContext(browser, vp, { staticFromDisk: true });
    const p = ctx.page as Any;
    const g = ctx.guard;
    const h = ctx.hooks;
    const tag = `${safe}~${vp.name}`;
    try {
      await gotoSettle(p, used, g);
      if (p.url().includes('/login')) { await relogin(browser); await gotoSettle(p, used, g); }
      const res: Any = {};
      // one visual state that cannot be taken must not cost the others
      const attempt = async (key: string, fn: () => Promise<Any>): Promise<void> => {
        try {
          res[key] = await fn();
        } catch (error) {
          res[key] = { harnessError: String((error as Error)?.message ?? error).slice(0, 220) };
        }
      };
      h.onGet = undefined;
      await gotoSettle(p, used, g);
      await attempt('error', () => errorState(p, g, h, vp, tag));
      h.onGet = undefined;
      await attempt('empty', () => emptyState(p, g, h, vp, tag));
      h.onGet = undefined;
      if (baseRows) {
        await attempt('noResults', async () => {
          await gotoSettle(p, `${used}${used.includes('?') ? '&' : '?'}q=${encodeURIComponent('زززز كككك')}`, g);
          await p.waitForTimeout(300);
          const empty = (await snap(p)).empty;
          await wholeJpeg(p, vp, resolve(OUT, `shots/state/${tag}__noresults.jpg`));
          return empty;
        });
      }
      h.onGet = undefined;
      if (ready.hasFilters) {
        await attempt('filters', async () => {
          await gotoSettle(p, used, g);
          await p.locator('app-table-filters button.p-button').first().click();
          await p.waitForTimeout(350);
          const ov = (await p.evaluate(overlaysNow)) as Any[];
          const panel = ov.find((o) => o.type === 'panel');
          await shootJpeg(p, resolve(OUT, `shots/state/${tag}__filters.jpg`));
          await closeAll(p);
          return panel ? { insideViewport: panel.fullyInsideViewport, rect: { x: panel.x, y: panel.y, w: panel.w, h: panel.h } } : null;
        });
      }
      const dialogOpener = (data.steps.clicks?.records ?? []).find((r: ClickRecord) => r.effect === 'dialog' && r.dialog);
      if (dialogOpener) {
        await attempt('dialog', async () => {
          await gotoSettle(p, used, g);
          const hit = (await aim(p, { id: dialogOpener.id, path: dialogOpener.path, el: dialogOpener.el })) as Any;
          if (!hit?.self) return { note: 'the control could not be pointed at in this viewpoint', opener: dialogOpener.name };
          await p.mouse.click(hit.cx, hit.cy);
          for (let i = 0; i < 20 && !(await p.locator('.p-dialog').first().isVisible().catch(() => false)); i++) await p.waitForTimeout(120);
          await p.waitForTimeout(350);
          const info = await dialogInfo(p);
          const m = await measureAll(p, vp.theme);
          await shootJpeg(p, resolve(OUT, `shots/state/${tag}__dialog.jpg`));
          return { opener: dialogOpener.name, header: info?.header, x: info?.x, y: info?.y, w: info?.w, h: info?.h, vw: vp.width, vh: vp.height, centreDx: info?.centreDx, centreDy: info?.centreDy, fitsViewport: info?.fitsViewport, drawer: info?.drawer, flushStart: info?.flushStart, fullHeight: info?.fullHeight, footerButtons: info?.footerButtons?.map((b: Any) => ({ name: b.name, h: b.h, disabled: b.disabled })), measure: { lowContrast: m.text.lowContrast.filter((x: Any) => !x.ratioOk && x.ov).slice(0, 12), overlaps: m.overlaps.pairs.filter((q: Any) => q.cat === 'block' && (q.a.el.includes('dialog') || q.b.el.includes('dialog'))).slice(0, 10), stray: m.surfaces.filter((s: Any) => s.ov && (vp.theme === 'dark' ? s.lum > 0.3 : s.lum < 0.02) && !/p-button\b/.test(s.el) && Math.max(s.w, s.h) > 14).slice(0, 12), clipped: m.clipped.filter((c: Any) => /dialog/.test(c.clipper ?? '')).slice(0, 8) } };
        });
        await attempt('toast', async () => {
          // the confirm, answered by the guard, and the toast it raises
          const open = (await p.locator('.p-dialog').count()) > 0;
          if (!open) return { note: 'no dialog is open to confirm' };
          await fillRequired(p, '.p-dialog', g);
          const info = await dialogInfo(p);
          const confirmBtn = [...(info?.footerButtons ?? [])].reverse().find((b: Any) => !b.disabled && !/فتح الصفحة|إغلاق|إلغاء/.test(b.name ?? ''));
          if (!confirmBtn) return { note: 'no confirm button in this dialog' };
          const ch = (await aim(p, confirmBtn.id)) as Any;
          if (!ch?.self) return { note: 'the confirm button could not be pointed at' };
          await p.mouse.click(ch.cx, ch.cy);
          await waitQuiet(p, g, 3000);
          await p.waitForTimeout(450);
          const toasts = (await p.evaluate(overlaysNow)) as Any[];
          const out = toasts.filter((o) => o.type === 'toast').map((o) => ({ text: String(o.text).slice(0, 160), rect: { x: o.x, y: o.y, w: o.w, h: o.h }, insideViewport: o.fullyInsideViewport }));
          await shootJpeg(p, resolve(OUT, `shots/state/${tag}__toast.jpg`));
          await closeAll(p);
          return out;
        });
      }
      data.steps[`visual_${vp.name}`] = res;
    } catch (error) {
      data.steps[`visual_${vp.name}`] = { error: String((error as Error)?.stack ?? error).slice(0, 400) };
    } finally {
      h.onGet = undefined;
      save();
      await ctx.context.close().catch(() => undefined);
    }
  }
  data.finished = true;
  save();
  const counts = Object.fromEntries(Object.entries(data.steps).map(([k, v]: [string, Any]) => [k, v?._ms]));
  console.log(`[states] ${(spec.route || '/').padEnd(30)} clicks ${(data.steps.clicks?.records ?? []).length} (dialogs ${data.steps.clicks?.dialogs ?? 0}, dead ${data.steps.clicks?.dead ?? 0}, covered ${data.steps.clicks?.covered ?? 0}) writes ${guard.writes.length} total ${Date.now() - started}ms`);
  void counts;
}

test.describe('pass 2 — every state', () => {
  for (const spec of routesFromEnv()) {
    test(`P2 ${spec.route || '/'}`, async ({ browser }) => {
      const vps = (process.env.AUDIT_VPS ?? 'A,B,F').split(',').map((v) => vpByName(v.trim()));
      await capture(browser, spec, vps);
    });
  }
});
