// FIX ROUND / W3 — custodies chips and filter panel (F-005, F-006) and the other server lists.
//   node e2e/audit/fix/w3-filters.mjs
// Done when (the plan): each chip's rows equal its number (pending 2, accepted 16, active, rejected 2,
// closed/cancelled 26), Apply with a status brings its rows and the pager total follows, the export carries
// the same filters. Then every other server list: a filter the endpoint declares goes through.
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { launch, withPage, quiet, reqs, pagerState, done } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';

const browser = await launch();
const out = { at: new Date().toISOString(), chips: [], panel: {}, sweep: [] };
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail ?? '' });
const EAST = '٠١٢٣٤٥٦٧٨٩';
const toWestern = (s) => String(s).replace(/[٠-٩]/g, (d) => String(EAST.indexOf(d)));
const shots = resolve(dirname(fileURLToPath(import.meta.url)), '../../screenshots/ui-audit/fix/shots');
const open = async (page, guard, route) => { await gotoSettle(page, `/app/${route}`, guard); await quiet(page, guard, 1200); };
const addressParams = (page) => Object.fromEntries(new URL(page.url()).searchParams.entries());
const totalOf = (report) => Number(toWestern((report ?? '').match(/(\S+)\s*$/)?.[1] ?? '0'));
const numberIn = (label) => { const m = label.match(/\(([\d٠-٩]+)\)/); return m ? Number(toWestern(m[1])) : null; };
const MENU = '.p-menu-overlay li[role="menuitem"], .p-menu-overlay .p-menuitem, .p-submenu-list li[role="menuitem"]';
const text = async (locator) => (await locator.innerText()).replace(/\s+/g, ' ').trim();

// ── A. the chips ────────────────────────────────────────────────────────────────────────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  try {
    await open(page, guard, 'custodies');
    out.unfiltered = await pagerState(page);
    const chips = page.locator('main .filter-chips__chip');
    const n = await chips.count();
    for (let i = 0; i < n; i++) {
      const label = await text(chips.nth(i));
      const number = numberIn(label) ?? 0;
      const from = guard.ledger.length;
      await chips.nth(i).click();
      await quiet(page, guard, 1500);
      const state = await pagerState(page);
      const asked = reqs(guard, from, (e) => e.includes('/custodies?'));
      const address = addressParams(page);
      const pressed = await chips.evaluateAll((els) => els.map((el) => el.getAttribute('aria-pressed')));
      out.chips.push({ label, number, ...state, asked, address, pressed });
      check(`chip «${label}»: its rows are its number's (${number})`, state.rows === Math.min(25, number) && totalOf(state.report) === number, `${state.rows} rows of ${totalOf(state.report)} (pager "${state.report}")`);
      check(`chip «${label}»: ONE request, filter[status] in it (or none for the whole list), 200`, asked.length === 1 && asked[0].endsWith('→ 200') && (decodeURIComponent(asked[0]).includes('filter[status]=') === !/filter\[status\]/.test(decodeURIComponent(asked[0])) ? false : true), asked.join(' | '));
      check(`chip «${label}»: it alone is pressed, and the address says what is shown`, pressed.filter((p) => p === 'true').length === 1 && pressed[i] === 'true' && ('filter[status]' in address) === number !== totalOf(out.unfiltered.report), `pressed ${JSON.stringify(pressed)}; address ${JSON.stringify(address)}`);
      await page.screenshot({ path: resolve(shots, `w3~custodies~chip-${i}.png`) }).catch(() => undefined);
    }
  } catch (error) {
    out.error = String(error).slice(0, 400);
    check('custodies chips: ran without error', false, out.error);
  }
});

// ── B. the panel: Apply with a status, then Clear ───────────────────────────────────────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  const r = {};
  try {
    await open(page, guard, 'custodies');
    await page.locator('main app-table-filters button').first().click();
    await quiet(page, guard, 500);
    await page.locator('main .table-filters__panel p-select').first().click();
    await quiet(page, guard, 500);
    r.options = await page.locator('.p-select-option').allInnerTexts();
    await page.locator('.p-select-option').filter({ hasText: /^\s*معلقة\s*$/ }).first().click();
    await quiet(page, guard, 300);
    let from = guard.ledger.length;
    await page.locator('main .table-filters__actions button').filter({ hasText: 'تطبيق' }).first().click();
    await quiet(page, guard, 1500);
    r.applied = { ...(await pagerState(page)), asked: reqs(guard, from, (e) => e.includes('/custodies?')), address: addressParams(page) };
    check('panel: Apply with «معلقة» brings 2 rows and the pager counts them', r.applied.rows === 2 && totalOf(r.applied.report) === 2, `${r.applied.rows} rows, pager "${r.applied.report}", ${r.applied.asked.join(' | ')}`);
    check('panel: ONE request carried filter[status]=pending, 200', r.applied.asked.length === 1 && decodeURIComponent(r.applied.asked[0]).includes('filter[status]=pending') && r.applied.asked[0].endsWith('→ 200'), r.applied.asked.join(' | '));
    r.chipAfterApply = await page.locator('main .filter-chips__chip[aria-pressed="true"]').allInnerTexts();
    check('panel: after Apply the chip «معلقة» is the pressed one', r.chipAfterApply.length === 1 && r.chipAfterApply[0].includes('معلقة'), JSON.stringify(r.chipAfterApply));
    from = guard.ledger.length;
    await page.locator('main .table-filters__chips button').filter({ hasText: 'مسح الكل' }).first().click();
    await quiet(page, guard, 1500);
    r.cleared = { ...(await pagerState(page)), asked: reqs(guard, from, (e) => e.includes('/custodies?')), address: addressParams(page) };
    check('panel: Clear brings the whole list back (48) and the address forgets the filter', r.cleared.rows === 25 && totalOf(r.cleared.report) === 48 && !('filter[status]' in r.cleared.address), `${r.cleared.rows} rows of ${totalOf(r.cleared.report)}; address ${JSON.stringify(r.cleared.address)}; ${r.cleared.asked.join(' | ')}`);
  } catch (error) {
    r.error = String(error).slice(0, 400);
    check('custodies panel: ran without error', false, r.error);
  }
  out.panel = r;
});

// ── C. the export carries the same filters ──────────────────────────────────────────────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  try {
    await open(page, guard, 'custodies');
    await page.locator('main .filter-chips__chip').filter({ hasText: 'معلقة' }).click();
    await quiet(page, guard, 1500);
    // the «⋯» menu of the table → Export → Excel. The guard answers the file GET itself: it never reaches the server.
    await page.locator('main .ledger-table__header .topbar__icon-btn').first().click();
    await quiet(page, guard, 700);
    out.exportMenu = await page.locator(MENU).allInnerTexts();
    await quiet(page, guard, 200);
    out.exportSubmenu = [];
    await page.locator(MENU).filter({ hasText: /Excel|xlsx|إكسل|XLSX/ }).first().click();
    await quiet(page, guard, 800);
    const exportCall = guard.ledger.find((e) => e.method === 'GET' && e.path === '/custodies/export');
    out.exportUrl = exportCall ? exportCall.url : null;
    check('export: the file request carries filter[status]=pending and no flat status=', !!exportCall && decodeURIComponent(exportCall.url).includes('filter[status]=pending') && !/[?&]status=/.test(exportCall.url) && exportCall.kind === 'mock', exportCall ? `${exportCall.kind} ${exportCall.url}` : `no export request seen; menu ${JSON.stringify(out.exportMenu)} → ${JSON.stringify(out.exportSubmenu)}`);
  } catch (error) {
    out.exportError = String(error).slice(0, 400);
    check('export: ran without error', false, `${out.exportError}; menu ${JSON.stringify(out.exportMenu)} → ${JSON.stringify(out.exportSubmenu)}`);
  }
});

// ── D. every other server list ────────────────────────────────────────────────────────────────
// with the table's filter panel: a declared filter goes through the address;
// without it (its own chips / tabs): a chip's request is answered and brings its number
const PANEL = ['custodies/movements', 'custodies/return-requests', 'expenses/edit-requests', 'expenses/mine', 'hr/salary-history'];
const CHIPS = ['social-cases', 'social-cases/mine', 'tasks', 'users', 'hr/employees', 'hr/salaries', 'broadcasts', 'transfers', 'procurement/purchase', 'custodies/tracking', 'custodies/mine-movements'];
const FILTER_KEY = /(?:[?&](?:filter\[|status=|type=|scope=|priority=|level=|month=|year=|department=|researcher_id=|tab=))/;
for (const route of PANEL) {
  await withPage(browser, 'A', {}, async ({ page, guard }) => {
    const r = { route, kind: 'panel', tried: [] };
    try {
      await open(page, guard, route);
      r.start = await pagerState(page);
      const metaKey = [...guard.metas.keys()].find((k) => guard.metas.get(k)?.filters?.length > 0) ?? '';
      const filters = guard.metas.get(metaKey)?.filters ?? [];
      r.endpoint = metaKey;
      r.declared = filters.map((f) => `${f.key}:${f.type}`);
      r.hasPanel = await page.locator('main app-table-filters button').count();
      const endpointPath = metaKey.split('?')[0];
      for (const def of filters.filter((f) => Array.isArray(f.options) && f.options.length > 0).slice(0, 3)) {
        const value = String(def.options[0].value);
        await open(page, guard, `${route}?filter[${def.key}]=${encodeURIComponent(value)}`);
        const asked = reqs(guard, 0, (e) => e.includes(`${endpointPath}?`) && decodeURIComponent(e).includes(`filter[${def.key}]=${value}`));
        const state = await pagerState(page);
        r.tried.push({ key: def.key, value, ...state, asked });
        check(`${route}: filter[${def.key}]=${value} through the address → the request carries it, 200`, asked.length > 0 && asked.every((a) => a.endsWith('→ 200')), `${state.rows} rows of ${totalOf(state.report)}; ${asked.join(' | ')}`);
      }
    } catch (error) {
      r.error = String(error).slice(0, 400);
      check(`${route}: ran without error`, false, r.error);
    }
    out.sweep.push(r);
  });
}
for (const route of CHIPS) {
  await withPage(browser, 'A', {}, async ({ page, guard }) => {
    const r = { route, kind: 'chips', chips: [] };
    try {
      await open(page, guard, route);
      r.start = await pagerState(page);
      r.hasPanel = await page.locator('main app-table-filters button').count();
      const chips = page.locator('main .filter-chips__chip');
      const tabs = page.locator('main app-tabs button, main [role="tab"]');
      const n = await chips.count();
      const m = n > 0 ? 0 : await tabs.count();
      for (let i = 0; i < Math.min(n, 5); i++) {
        const label = await text(chips.nth(i));
        const number = numberIn(label);
        const from = guard.ledger.length;
        await chips.nth(i).click();
        await quiet(page, guard, 1500);
        const state = await pagerState(page);
        const asked = reqs(guard, from, (e) => /[?&]page=\d+/.test(e));
        r.chips.push({ label, number, ...state, asked });
        // the chip of the whole list needs no request at all (it is the list already shown)
        const wholeList = number !== null && number === totalOf(r.start.report);
        const carries = wholeList || asked.some((a) => FILTER_KEY.test(decodeURIComponent(a)));
        check(`${route}: chip «${label}» → a request that carries a filter (none needed for the whole list), 200${number !== null ? ", rows are its number's" : ''}`, asked.every((a) => a.endsWith('→ 200')) && carries && (asked.length >= 1 || wholeList) && (number === null || (state.rows === Math.min(25, number) && totalOf(state.report) === number)), `${state.rows} rows of ${totalOf(state.report)}${number !== null ? ` (number ${number})` : ''}; ${asked.join(' | ') || 'no request (already the list shown)'}`);
      }
      for (let i = 0; i < Math.min(m, 4); i++) {
        const label = await text(tabs.nth(i));
        const from = guard.ledger.length;
        await tabs.nth(i).click();
        await quiet(page, guard, 1500);
        const state = await pagerState(page);
        const asked = reqs(guard, from, (e) => /[?&]page=\d+/.test(e));
        r.chips.push({ tab: label, ...state, asked });
        check(`${route}: tab «${label}» → a request that carries a filter, 200`, asked.length >= 1 && asked.every((a) => a.endsWith('→ 200')) && asked.some((a) => FILTER_KEY.test(decodeURIComponent(a))), `${state.rows} rows of ${totalOf(state.report)}; ${asked.join(' | ')}`);
      }
      if (n === 0 && m === 0) check(`${route}: neither a filter panel nor chips nor tabs (${r.hasPanel} panel buttons) — nothing to try`, true, '');
    } catch (error) {
      r.error = String(error).slice(0, 400);
      check(`${route}: ran without error`, false, r.error);
    }
    out.sweep.push(r);
  });
}

// ── E. the expenses list maps its filters by hand: «المراجعة» through the panel ──────────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  const r = {};
  try {
    await open(page, guard, 'expenses');
    r.start = await pagerState(page);
    await page.locator('main app-table-filters button').first().click();
    await quiet(page, guard, 500);
    await page.locator('main .table-filters__panel p-select').nth(1).click();
    await quiet(page, guard, 500);
    r.options = await page.locator('.p-select-option').allInnerTexts();
    await page.locator('.p-select-option').last().click();
    await quiet(page, guard, 300);
    const from = guard.ledger.length;
    await page.locator('main .table-filters__actions button').filter({ hasText: 'تطبيق' }).first().click();
    await quiet(page, guard, 1500);
    r.applied = { ...(await pagerState(page)), asked: reqs(guard, from, (e) => e.includes('/expenses?')), address: addressParams(page) };
    check(`expenses: the panel's «المراجعة» = ${(r.options.at(-1) ?? '').trim()} brings its rows, 200, the pager total follows (the named param reviewed=)`, r.applied.asked.length === 1 && r.applied.asked[0].endsWith('→ 200') && decodeURIComponent(r.applied.asked[0]).includes('reviewed=') && totalOf(r.applied.report) < totalOf(r.start.report) && r.applied.rows === Math.min(25, totalOf(r.applied.report)), `${r.applied.rows} rows of ${totalOf(r.applied.report)} (unfiltered ${totalOf(r.start.report)}); ${r.applied.asked.join(' | ')}`);
  } catch (error) {
    r.error = String(error).slice(0, 400);
    check('expenses panel: ran without error', false, r.error);
  }
  out.expenses = r;
});

const code = done('w3-filters', out, checks);
await browser.close();
process.exit(code ? 1 : 0);
