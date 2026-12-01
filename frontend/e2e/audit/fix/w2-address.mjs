// FIX ROUND / W2 — the list state and the address bar (F-156, F-057, F-058, F-074, F-157). Plain Node, the audit's guard.
//   node e2e/audit/fix/w2-address.mjs
// Done when (the plan): the audit's steps for F-156, F-057 (a value that exists in the data) and F-058 —
// the address equals what the table shows, a shared link brings its rows, a reload keeps page and page size.
import { launch, withPage, quiet, reqs, pagerState, chooseRowsPerPage, digitsRe, shot, done } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';

const browser = await launch();
const out = { at: new Date().toISOString(), clear: [], shared: {}, reload: {} };
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail ?? '' });

/** counts the browser view transitions the router starts (motion "full" is the default) and how many are skipped */
const countTransitions = async (page) => {
  await page.addInitScript(() => {
    const orig = document.startViewTransition?.bind(document);
    window.__vt = { started: 0, skipped: 0 };
    if (orig) {
      document.startViewTransition = (cb) => { const t = orig(cb); const skip = t.skipTransition.bind(t); t.skipTransition = () => { window.__vt.skipped += 1; skip(); }; window.__vt.started += 1; return t; };
    }
  });
};
const paramsOf = (page) => { const u = new URL(page.url()); return Object.fromEntries(u.searchParams.entries()); };
const open = async (page, guard, route) => { await gotoSettle(page, `/app/${route}`, guard); await quiet(page, guard, 1200); };
const clearButton = (page) => page.locator('main button', { hasText: 'مسح الفلاتر' }).first();
const searchBox = (page) => page.locator('main .ledger-table__filter').first();
const NO_MATCH = 'ززززز كككككك';

// ── 1. F-156: a search that matches nothing, then «مسح الفلاتر» — the rows come back AND the address forgets the search ─
const F156 = ['treasury/1', 'custodies', 'custodies/movements', 'custodies/return-requests', 'custodies/tracking', 'custodies/1', 'expenses', 'expenses/edit-requests', 'directions', 'reports/agents-balance', 'reports/directions', 'reports/governorates', 'reports/items', 'reports/reconciliation', 'reports/researchers', 'social-cases', 'hr/employees', 'hr/employees/1/salaries', 'hr/attendance', 'hr/kpi', 'hr/salaries', 'hr/salary-history', 'procurement/purchase', 'procurement/maintenance', 'procurement/suppliers', 'tasks', 'broadcasts', 'activity', 'users'];
async function oneClear(route) {
  return withPage(browser, 'A', {}, async ({ page, guard }) => {
    const r = { route };
    try {
      await open(page, guard, route);
      r.start = { ...(await pagerState(page)), address: paramsOf(page) };
      // the owner works on the real database: a page emptied since the audit cannot show its rows coming back
      if (r.start.rows === 0) {
        r.skippedNoData = true;
        check(`${route}: no records today — the search/clear steps are skipped`, true, `the unfiltered list is empty (${r.start.report ?? 'no pager'})`);
        return r;
      }
      await searchBox(page).fill(NO_MATCH);
      await quiet(page, guard, 1800);
      r.searched = { ...(await pagerState(page)), address: paramsOf(page) };
      const hasClear = await clearButton(page).count();
      if (!hasClear) { r.error = 'no «مسح الفلاتر» button after the search'; return r; }
      const from = guard.ledger.length;
      await clearButton(page).click();
      await quiet(page, guard, 1800);
      r.cleared = { ...(await pagerState(page)), address: paramsOf(page), requests: reqs(guard, from) };
      check(`${route}: after «مسح الفلاتر» the rows are back (${r.start.rows})`, r.cleared.rows === r.start.rows && r.cleared.rows > 0, `${r.cleared.rows} rows, pager "${r.cleared.report}"`);
      check(`${route}: …and the address no longer holds the search`, !('q' in r.cleared.address), `searched: ${JSON.stringify(r.searched.address)} → cleared: ${JSON.stringify(r.cleared.address)}`);
    } catch (error) {
      r.error = String(error).slice(0, 300);
      check(`${route}: ran without error`, false, r.error);
    }
    return r;
  });
}
for (const route of F156) {
  out.clear.push(await oneClear(route));
}

// ── 2. F-057: a filter written in the address brings its rows (a value that exists in the data) ───────────
// custodies movements: the type of the first row's movement (read from the unfiltered list's cells is unreliable —
// the server's own meta.filters options are asked for, then the first option that brings rows is used)
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  const r = { steps: [] };
  try {
    await open(page, guard, 'custodies/movements');
    // which types exist: try the server's declared options through the address, keep the first with rows
    const metas = [...guard.metas.entries()].find(([k]) => k.startsWith('/custodies/movements'));
    const options = metas?.[1]?.filters?.find((f) => f.key === 'type')?.options ?? [];
    r.options = options.map((o) => o.value);
    for (const value of r.options.slice(0, 6)) {
      await open(page, guard, `custodies/movements?filter[type]=${encodeURIComponent(String(value))}`);
      const asked = reqs(guard, 0, (e) => e.includes('/custodies/movements') && decodeURIComponent(e).includes(`filter[type]=${value}`));
      const state = await pagerState(page);
      r.steps.push({ value, ...state, asked });
      if (state.rows > 0) break;
    }
    const hit = r.steps.find((s) => s.rows > 0);
    check(`custodies/movements: a type filter in the address brings its rows and the request carries it`, !!hit && hit.asked.length > 0 && hit.asked[0].endsWith('→ 200'), hit ? `filter[type]=${hit.value}: ${hit.rows} rows, pager "${hit.report}", ${hit.asked.join(' | ')}` : JSON.stringify(r.steps.map((s) => [s.value, s.rows])));
  } catch (error) {
    r.error = String(error).slice(0, 300);
    check('custodies/movements shared link: ran without error', false, r.error);
  }
  out.shared.movements = r;
});

await withPage(browser, 'A', {}, async ({ page, guard }) => {
  const r = { steps: [] };
  try {
    await open(page, guard, 'hr/employees/1/salaries');
    const cells = await page.evaluate(() => [...document.querySelectorAll('main .p-datatable-tbody > tr')].map((tr) => [...tr.cells].map((c) => c.textContent.trim())));
    r.rows = cells;
    // the month column: the second column (year, month, …) — its values are what exists
    const months = [...new Set(cells.map((c) => c[1]).filter((v) => /^\d+$/.test(v)))];
    r.months = months;
    if (months.length === 0) {
      check('hr/employees/1/salaries: no salary rows today — the shared-link check is skipped', true, 'the list holds no month to filter by');
      out.shared.salaries = r;
      return;
    }
    const total = r.rows.length;
    for (const month of months.slice(0, 3)) {
      await open(page, guard, `hr/employees/1/salaries?filter[month]=${month}`);
      const state = await pagerState(page);
      const shown = await page.evaluate(() => [...document.querySelectorAll('main .p-datatable-tbody > tr')].map((tr) => tr.cells[1]?.textContent.trim()));
      r.steps.push({ month, ...state, shown });
      if (state.rows > 0) break;
    }
    const hit = r.steps.find((s) => s.rows > 0);
    check(`hr/employees/1/salaries: a month filter in the address brings its rows (of ${total})`, !!hit && hit.rows < total && hit.shown.every((m) => m === String(hit.month)), hit ? `filter[month]=${hit.month}: ${hit.rows} rows (unfiltered ${total}), months on screen ${JSON.stringify(hit.shown)}` : `no month of ${JSON.stringify(months)} brought rows`);
  } catch (error) {
    r.error = String(error).slice(0, 300);
    check('hr/employees/1/salaries shared link: ran without error', false, r.error);
  }
  out.shared.salaries = r;
});

await withPage(browser, 'A', {}, async ({ page, guard }) => {
  const r = { steps: [] };
  try {
    await open(page, guard, 'procurement/suppliers');
    r.total = (await pagerState(page)).rows;
    if (r.total === 0) {
      const report = (await pagerState(page)).report ?? 'no pager';
      check('procurement/suppliers: no suppliers today — the shared-link check is skipped', true, `the unfiltered list is empty (${report})`);
      out.shared.suppliers = r;
      return;
    }
    for (const value of ['false', 'true']) {
      await open(page, guard, `procurement/suppliers?filter[active]=${value}`);
      const asked = reqs(guard, 0, (e) => e.includes('/procurement/suppliers') && e.includes(`filter[active]=${value}`));
      r.steps.push({ value, ...(await pagerState(page)), asked });
    }
    const rows = r.steps.reduce((s, x) => s + x.rows, 0);
    check(`procurement/suppliers: the two values of «نشط» in the address bring ${r.total} rows together`, r.total > 0 && rows === r.total && r.steps.some((s) => s.rows > 0), r.steps.map((s) => `filter[active]=${s.value} → ${s.rows} rows`).join(' | '));
  } catch (error) {
    r.error = String(error).slice(0, 300);
    check('procurement/suppliers shared link: ran without error', false, r.error);
  }
  out.shared.suppliers = r;
});

// ── 3. F-058 / F-074 / F-157: page and page size survive a detail round trip and a reload; the address says it ──
// W4 removed the directions pager, so the reload check covers activity instead
for (const route of ['custodies/movements', 'expenses', 'custodies', 'activity']) {
  await withPage(browser, 'A', {}, async ({ page, guard }) => {
    const r = { route };
    const server = route === 'custodies/movements' || route === 'expenses' || route === 'custodies';
    try {
      await countTransitions(page);
      await open(page, guard, route);
      r.start = { ...(await pagerState(page)), address: paramsOf(page) };
      // page 2, then 50 per page
      let from = guard.ledger.length;
      await page.locator('main .p-paginator-page').nth(1).click();
      await quiet(page, guard, 900);
      await chooseRowsPerPage(page, 50);
      await quiet(page, guard);
      // a new page size starts the list at its first page (the pager's own rule): page 2 is asked again
      const total = Number((r.start.report ?? '').match(/(\d+)\s*$/)?.[1] ?? 0);
      const wantPage = total > 50 ? 2 : 1;
      if (wantPage > 1) {
        await page.locator('main .p-paginator-page').nth(1).click();
        await quiet(page, guard);
      }
      r.set = { ...(await pagerState(page)), address: paramsOf(page), asked: reqs(guard, from, (e) => /[?&]page=/.test(e)) };
      // page 2 of a list longer than one 50-row page holds the remainder, not 50
      const wantRows = Math.min(50, Math.max(total - 50, 0)) || total;
      const a = r.set.address;
      r.total = total;
      check(`${route}: the address holds per_page=50${wantPage > 1 ? ' and page=2' : ''} (total ${total}) and the table shows ${wantRows} rows`, a.per_page === '50' && (wantPage > 1 ? a.page === '2' : !('page' in a)) && r.set.rows === wantRows, `address ${JSON.stringify(a)}; ${r.set.rows} rows, pager "${r.set.report}"`);
      if (server) check(`${route}: the requests carried page=2 and per_page=50`, r.set.asked.some((e) => /[?&]page=2/.test(e)) && r.set.asked.some((e) => /[?&]per_page=50/.test(e)), r.set.asked.join(' | '));
      // a detail and back
      const link = page.locator('main .p-datatable-tbody > tr a').first();
      r.hasLink = await link.count();
      if (r.hasLink) {
        await link.click();
        await quiet(page, guard, 1500);
        r.detailUrl = page.url().replace(/^https?:\/\/[^/]+/, '');
        await page.goBack();
        await quiet(page, guard, 2500);
        r.back = { ...(await pagerState(page)), address: paramsOf(page) };
        check(`${route}: Back from a detail returns to the list as it was (page ${wantPage}, 50 per page)`, (wantPage > 1 ? r.back.address.page === '2' : !('page' in r.back.address)) && r.back.address.per_page === '50' && r.back.rows === r.set.rows, `address ${JSON.stringify(r.back.address)}; ${r.back.rows} rows, pager "${r.back.report}"`);
      }
      // a reload
      await page.reload({ waitUntil: 'commit' });
      await quiet(page, guard, 2500);
      r.reloaded = { ...(await pagerState(page)), address: paramsOf(page) };
      check(`${route}: a reload keeps the page and the page size (page ${wantPage}, 50 per page)`, (wantPage > 1 ? r.reloaded.address.page === '2' : !('page' in r.reloaded.address)) && r.reloaded.address.per_page === '50' && r.reloaded.rows === r.set.rows, `address ${JSON.stringify(r.reloaded.address)}; ${r.reloaded.rows} rows, pager "${r.reloaded.report}"`);
      r.viewTransitions = await page.evaluate(() => ({ ...window.__vt }));
      r.picture = await shot(page, `w2~${route.replaceAll('/', '~')}~after-reload`);
    } catch (error) {
      r.error = String(error).slice(0, 300);
      check(`${route}: ran without error`, false, r.error);
    }
    out.reload[route] = r;
  });
}

// a page-size change alone survives a reload on every list that keeps one in the address (F-157, F-074)
const code = done('w2-address', out, checks);
await browser.close();
process.exit(code ? 1 : 0);
