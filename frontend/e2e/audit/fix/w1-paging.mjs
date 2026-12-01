// FIX ROUND / W1 — list paging and page size (F-007, F-097, F-003). Plain Node, the audit's guard.
//   node e2e/audit/fix/w1-paging.mjs [pages|sizes|sort|sortfail]      (no argument: all four)
// Done when (the plan): page 2 and the last page bring their rows on custodies, expenses and custody
// movements (23 on the last page of 48) and the request carries page=2; page size 10 / 50 / 100 changes the
// rows on custodies, expenses, directions and the directions report; sort=-transactions_count answers 200
// and the column shows numbers. Plus W1.3: a sort whose request fails is not persisted.
import { launch, withPage, quiet, reqs, pagerState, chooseRowsPerPage, shot, done } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';

const ONLY = process.argv[2] ?? '';
const ALL = ONLY === '';
const browser = await launch();
const out = { at: new Date().toISOString(), part: ONLY || 'all', server: [], sizes: {}, sort: {} };
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail ?? '' });

const open = async (page, guard, route) => {
  await gotoSettle(page, `/app/${route}`, guard);
  await quiet(page, guard, 1200);
};
const listReqs = (guard, from) => reqs(guard, from, (e) => /[?&]page=\d+/.test(e));
const savedSort = (page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.includes('table.state.')).map(([k, v]) => [k, (() => { try { const s = JSON.parse(v); return `${s.sortField ?? ''}:${s.sortDir ?? ''}:${s.rows ?? ''}`; } catch { return '?'; } })()])));
const headerStates = (page) => page.evaluate(() => [...document.querySelectorAll('main th[data-field]')].map((th) => `${th.getAttribute('data-field')}=${th.getAttribute('aria-sort')}`).join(', '));

// ── 1. server lists: page 2, back to 1, then the last page ─────────────────────────────────────
if (ALL || ONLY === 'pages') {
  for (const route of ['custodies', 'expenses', 'custodies/movements']) {
    await withPage(browser, 'A', {}, async ({ page, guard }) => {
      const r = { route, steps: [] };
      try {
        await open(page, guard, route);
        r.start = { ...(await pagerState(page)), initial: listReqs(guard, 0) };
        const clicks = [
          ['page 2 button', () => page.locator('main .p-paginator-page').nth(1)],
          ['page 1 button', () => page.locator('main .p-paginator-page').nth(0)],
          ['last-page button', () => page.locator('main .p-paginator-last').first()],
        ];
        for (const [name, locator] of clicks) {
          const from = guard.ledger.length;
          await locator().click();
          await quiet(page, guard);
          const asked = listReqs(guard, from);
          r.steps.push({ name, ...(await pagerState(page)), asked, picture: await shot(page, `w1~${route.replaceAll('/', '~')}~${name.replace(/[^a-z0-9]+/gi, '-')}`) });
        }
        const page2 = r.steps[0];
        const last = r.steps[2];
        const total = Number((r.start.report ?? '').match(/(\d+)\s*$/)?.[1] ?? 0);
        check(`${route}: page 2 asks page=2 once, 200`, page2.asked.length === 1 && /[?&]page=2(?!\d)/.test(page2.asked[0]) && page2.asked[0].endsWith('→ 200'), page2.asked.join(' | '));
        check(`${route}: page 2 shows other rows`, page2.rows > 0 && page2.firstRow !== r.start.firstRow, `${r.start.rows} rows "${r.start.firstRow.slice(0, 40)}" → ${page2.rows} rows "${page2.firstRow.slice(0, 40)}"`);
        const lastPage = Math.ceil(total / 25);
        const expectedLast = total - (lastPage - 1) * 25;
        check(`${route}: the last page (page ${lastPage}) asks page=${lastPage} and shows ${expectedLast} rows (total ${total})`, new RegExp(`[?&]page=${lastPage}(?!\\d)`).test(last.asked[0] ?? '') && last.rows === expectedLast && last.asked[0]?.endsWith('→ 200'), `${last.rows} rows, pager "${last.report}", ${last.asked.join(' | ')}`);
      } catch (error) {
        r.error = String(error).slice(0, 400);
        check(`${route}: ran without error`, false, r.error);
      }
      out.server.push(r);
    });
  }
}

// ── 2. page size 10 / 50 / 100: two server lists and two static tables ────────────────────────
if (ALL || ONLY === 'sizes') {
  // W4 removed the directions pager (the tree is one page), so the page-size check covers activity instead
  for (const route of ['custodies', 'expenses', 'activity', 'reports/directions']) {
    await withPage(browser, 'A', {}, async ({ page, guard }) => {
      const r = { route, steps: [] };
      const server = route === 'custodies' || route === 'expenses';
      try {
        await open(page, guard, route);
        r.start = await pagerState(page);
        const total = Number((r.start.report ?? '').match(/(\d+)\s*$/)?.[1] ?? 0);
        for (const size of [10, 50, 100]) {
          const from = guard.ledger.length;
          const options = await chooseRowsPerPage(page, size);
          await quiet(page, guard);
          const state = await pagerState(page);
          const asked = listReqs(guard, from);
          const expected = Math.min(size, total);
          r.steps.push({ size, options, ...state, asked });
          check(`${route}: ${size} per page shows ${expected} rows`, state.rows === expected, `${state.rows} rows, pager "${state.report}"`);
          if (server) check(`${route}: ${size} per page asks per_page=${size} once`, asked.length === 1 && new RegExp(`[?&]per_page=${size}(?!\\d)`).test(asked[0]) && asked[0].endsWith('→ 200'), asked.join(' | '));
        }
        r.picture = await shot(page, `w1~${route.replaceAll('/', '~')}~size100`);
      } catch (error) {
        r.error = String(error).slice(0, 400);
        check(`${route}: ran without error`, false, r.error);
      }
      out.sizes[route] = r;
    });
  }
}

// the cells of the «عدد الحركات» column: its index in the header row, then the same cell in every body row
const countColumn = (page) => page.evaluate(() => {
  const heads = [...document.querySelectorAll('main .p-datatable-thead th')];
  const i = heads.findIndex((th) => th.getAttribute('data-field') === 'transactions_count');
  return [...document.querySelectorAll('main .p-datatable-tbody > tr')].map((tr) => (tr.cells[i]?.textContent ?? '').replace(/\s+/g, ' ').trim());
});

// ── 3. treasury: the count column sorts both ways and shows numbers ───────────────────────────
if (ALL || ONLY === 'sort') {
  await withPage(browser, 'A', {}, async ({ page, guard }) => {
    const r = { steps: [] };
    try {
      await open(page, guard, 'treasury');
      r.start = { rows: await countColumn(page), headers: await headerStates(page), asked: reqs(guard, 0, (e) => /[?&]sort=|\/treasury\?/.test(e)) };
      check('treasury: the count column shows numbers on first open', r.start.rows.length > 0 && r.start.rows.every((c) => /^\d+$/.test(c)), JSON.stringify(r.start.rows));
      for (const [name, want] of [['ascending', 'sort=transactions_count'], ['descending', 'sort=-transactions_count']]) {
        const from = guard.ledger.length;
        await page.locator('main th[data-field="transactions_count"]').click();
        await quiet(page, guard);
        const asked = reqs(guard, from, (e) => /[?&]sort=/.test(e));
        const rows = await countColumn(page);
        const headers = await headerStates(page);
        r.steps.push({ name, asked, rows, headers, saved: await savedSort(page) });
        check(`treasury: ${name} sort asks ${want}, answers 200`, asked.length === 1 && asked[0].includes(want) && asked[0].endsWith('→ 200'), asked.join(' | '));
        check(`treasury: ${name} — the header says ${name} and the column shows numbers`, headers.includes(`transactions_count=${name}`) && rows.every((c) => /^\d+$/.test(c)), `${headers}; ${JSON.stringify(rows)}`);
      }
      r.picture = await shot(page, 'w1~treasury~sort-desc');
    } catch (error) {
      r.error = String(error).slice(0, 400);
      check('treasury sort: ran without error', false, r.error);
    }
    out.sort.ok = r;
  });
}

// ── 4. W1.3: a sort whose request fails is not kept — the header and the saved state stay as before ─
if (ALL || ONLY === 'sortfail') {
  let failSort = true;
  const seen = [];
  await withPage(browser, 'A', {
    onGet: async (route, path, search) => {
      seen.push(`${path}${search}`);
      if (failSort && path === '/treasury' && /[?&]sort=transactions_count/.test(search)) {
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'ui-audit: forced failure of the sort request' }) });
        return true;
      }
      return false;
    },
  }, async ({ page, guard }) => {
    const r = { steps: [] };
    const toasts = () => page.evaluate(() => [...document.querySelectorAll('.p-toast-detail')].map((el) => (el.textContent ?? '').trim()));
    try {
      await open(page, guard, 'treasury');
      // a sort that works first, so that there is a "previous state" to keep
      await page.locator('main th[data-field="balance"]').click();
      await quiet(page, guard);
      r.before = { headers: await headerStates(page), saved: await savedSort(page) };
      const from = guard.ledger.length;
      await page.locator('main th[data-field="transactions_count"]').click();
      await quiet(page, guard, 3000);
      r.failed = { headers: await headerStates(page), saved: await savedSort(page), ledger: guard.ledger.slice(from).map((e) => `${e.kind} ${e.method} ${e.path}${e.search} → ${e.status ?? '—'}`), toasts: await toasts(), errorStates: await page.locator('main .error-state').count() };
      check('failed sort: the request was answered 500 from the test side (never reached the server)', r.failed.ledger.some((l) => l.startsWith('mock') && l.includes('sort=transactions_count')) && !r.failed.ledger.some((l) => l.startsWith('forward') && l.includes('sort=transactions_count')), r.failed.ledger.join(' | '));
      check('failed sort: the header keeps the previous state', r.failed.headers === r.before.headers, `"${r.before.headers}" → "${r.failed.headers}"`);
      check('failed sort: the saved state keeps the previous sort', JSON.stringify(r.failed.saved) === JSON.stringify(r.before.saved), `${JSON.stringify(r.before.saved)} → ${JSON.stringify(r.failed.saved)}`);
      r.picture = await shot(page, 'w1~treasury~sort-failed');
      // and after a reload the page still opens with the sort that worked
      failSort = false;
      await open(page, guard, 'treasury');
      r.afterReload = { headers: await headerStates(page), saved: await savedSort(page) };
      check('failed sort: after a reload the header still shows the sort that worked', r.afterReload.headers === r.before.headers, `"${r.afterReload.headers}"`);
    } catch (error) {
      r.error = String(error).slice(0, 400);
      check('failed sort: ran without error', false, r.error);
    }
    r.seenByTheGuard = seen;
    out.sort.failed = r;
  });
}

const code = done(ONLY ? `w1-paging-${ONLY}` : 'w1-paging', out, checks);
await browser.close();
process.exit(code ? 1 : 0);
