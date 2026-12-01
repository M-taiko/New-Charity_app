// FIX ROUND / W4 — the directions tree (F-009). Plain Node, the audit's guard.
//   node e2e/audit/fix/w4-directions.mjs
// Done when (the plan): on one screen, collapsing «زكاة» hides its children and the rows below move up;
// «تجميع الكل» leaves 85 rows; «توسيع الكل» brings back 188; no header sorts.
import { launch, withPage, quiet, done } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';

const browser = await launch();
const out = {};
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail ?? '' });
const rowsOf = (page) => page.evaluate(() => [...document.querySelectorAll('main .p-datatable-tbody > tr')].filter((tr) => tr.querySelectorAll('td').length >= 2).map((tr) => (tr.cells[0]?.textContent ?? '').replace(/\s+/g, ' ').trim()));
const button = (page, text) => page.locator('main button', { hasText: text }).first();

await withPage(browser, 'A', {}, async ({ page, guard }) => {
  try {
    await gotoSettle(page, '/app/directions', guard);
    await quiet(page, guard, 1500);
    out.start = { rows: (await rowsOf(page)).length };
    out.pager = await page.locator('main .p-paginator').count();
    out.sortIcons = await page.locator('main thead .p-sort-icon, main thead th.p-sortable-column, main thead th[aria-sort]:not([aria-sort="none"])').count();
    check('the whole tree is on one page: 188 rows and no pager', out.start.rows === 188 && out.pager === 0, `${out.start.rows} rows, ${out.pager} pager(s)`);
    check('no header sorts (no sort icon, no aria-sort but "none")', out.sortIcons === 0, `${out.sortIcons} sort icon(s) / sortable header(s)`);

    // collapsing «زكاة»: the row of the category, its toggle, the rows before and after
    const before = await rowsOf(page);
    const zakatIndex = before.findIndex((name) => /زكاة/.test(name));
    out.zakat = { index: zakatIndex, name: before[zakatIndex], next: before[zakatIndex + 1] };
    const zakatRow = page.locator('main .p-datatable-tbody > tr').filter({ hasText: 'زكاة' }).first();
    const toggle = zakatRow.locator('button[aria-expanded]').first();
    out.zakat.hasToggle = await toggle.count();
    const expandedBefore = await toggle.getAttribute('aria-expanded');
    const yBefore = await zakatRow.boundingBox();
    await toggle.click();
    await quiet(page, guard, 900);
    const after = await rowsOf(page);
    out.zakat.expandedBefore = expandedBefore;
    out.zakat.rowsAfter = after.length;
    out.zakat.nextAfter = after[zakatIndex + 1];
    const yAfter = await page.locator('main .p-datatable-tbody > tr').filter({ hasText: 'زكاة' }).first().boundingBox();
    out.zakat.nextRowTopBefore = yBefore?.y;
    // the row that now follows «زكاة» sits right under it
    const nextRow = page.locator('main .p-datatable-tbody > tr').nth(zakatIndex + 1);
    out.zakat.nextRowTopAfter = (await nextRow.boundingBox())?.y;
    check('collapsing «زكاة» hides its children (rows ' + before.length + ' → ' + after.length + ')', out.zakat.hasToggle === 1 && expandedBefore === 'true' && after.length < before.length && (after[zakatIndex] ?? '').startsWith(before[zakatIndex]), `row ${zakatIndex} "${before[zakatIndex]}" → "${after[zakatIndex]}" (the hidden count is shown on the row), expanded ${expandedBefore} → ${await toggle.getAttribute('aria-expanded')}; ${before.length} → ${after.length} rows`);
    check('the rows below move up: the row after «زكاة» is another one now', out.zakat.nextAfter !== out.zakat.next, `"${out.zakat.next}" → "${out.zakat.nextAfter}"`);

    await button(page, 'تجميع الكل').click();
    await quiet(page, guard, 900);
    out.collapsedAll = (await rowsOf(page)).length;
    check('«تجميع الكل» leaves 85 rows', out.collapsedAll === 85, `${out.collapsedAll} rows`);
    await button(page, 'توسيع الكل').click();
    await quiet(page, guard, 900);
    out.expandedAll = (await rowsOf(page)).length;
    check('«توسيع الكل» brings back 188 rows', out.expandedAll === 188, `${out.expandedAll} rows`);
  } catch (error) {
    out.error = String(error).slice(0, 400);
    check('directions: ran without error', false, out.error);
  }
  out.writesSeenByTheGuard = guard.writes.length;
});
const code = done('w4-directions', out, checks);
await browser.close();
process.exit(code ? 1 : 0);
