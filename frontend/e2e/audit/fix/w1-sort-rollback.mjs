// FIX ROUND / W1.3 — the table's own decision for a sort whose request failed, shown where the page
// cannot show it: every server list page stops updating after a failed reload (new finding N-1: its
// template reads data.value() directly and throws), so the table never hears that the load ended.
//
// Two stand-ins on the PAGE, both about the page and neither about the table: (1) it is kept alive the
// way a page with a non-throwing template would be (its `data.value()` keeps answering the last good value
// instead of throwing); (2) its content is not swapped for the error page, so the table stays mounted.
// From there everything is the app's own: the page binds [loading] to its resource and the table decides.
// Development build only — the production build exposes no component handle.
//   node e2e/audit/fix/w1-sort-rollback.mjs      (on a development build: ng build -c development && npm run pack)
import { launch, withPage, quiet, done } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';
const browser = await launch();
const out = {};
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail ?? '' });
let failSort = false;
await withPage(browser, 'A', { onGet: async (route, path, search) => {
  if (failSort && path === '/treasury' && /[?&]sort=transactions_count/.test(search)) { await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'ui-audit: forced failure of the sort request' }) }); return true; }
  return false;
} }, async ({ page, guard }) => {
  const headers = () => page.evaluate(() => [...document.querySelectorAll('main th[data-field]')].map((th) => `${th.getAttribute('data-field')}=${th.getAttribute('aria-sort')}`).join(', '));
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('naguib-selim.table.state.treasury/list.component') ?? 'null'));
  const tableLoading = () => page.evaluate(() => window.ng.getComponent(document.querySelector('app-data-table')).loading());
  await gotoSettle(page, '/app/treasury', guard);
  if (await page.evaluate(() => !window.ng)) { check('development build (window.ng is exposed)', false, 'this script needs a development build'); return; }
  await quiet(page, guard, 1500);
  await page.locator('main th[data-field="balance"]').click();
  await quiet(page, guard);
  out.before = { headers: await headers(), saved: await saved() };
  // the stand-in, installed while the page is still healthy: its value keeps answering the last good data
  await page.evaluate(() => {
    const list = window.ng.getComponent(document.querySelector('app-treasury-list'));
    const orig = list.data.value.bind(list.data);
    let last = orig();
    list.data.value = () => { try { last = orig(); } catch { /* the error state: the last good value stands */ } return last; };
    // and its content is not swapped for the error page (the table stays mounted, as on a page that keeps
    // its list under a failed reload)
    list.pageResource.error = () => undefined;
  });
  failSort = true;
  await page.locator('main th[data-field="transactions_count"]').click();
  await quiet(page, guard, 3000);
  out.afterFailure = { headers: await headers(), saved: await saved(), loadingTheTableSees: await tableLoading(), ledger: guard.ledger.filter((e) => e.path === '/treasury').slice(-3).map((e) => `${e.kind} ${e.path}${e.search} → ${e.status ?? '—'}`) };
  check('the failed sort never reached the server: answered 500 from the test side, twice (the app\'s own retry)', out.afterFailure.ledger.filter((l) => l.startsWith('mock')).length === 2 && !out.afterFailure.ledger.some((l) => l.startsWith('forward') && l.includes('transactions_count')), out.afterFailure.ledger.join(' | '));
  check('the page reports the end of the load (its template stayed alive)', out.afterFailure.loadingTheTableSees === false, `table loading = ${out.afterFailure.loadingTheTableSees}`);
  check('the header goes back to the sort that worked', out.afterFailure.headers === out.before.headers, `"${out.before.headers}" → "${out.afterFailure.headers}"`);
  check('the saved state was never written', JSON.stringify(out.afterFailure.saved) === JSON.stringify(out.before.saved), JSON.stringify(out.afterFailure.saved));
  out.writesSeenByTheGuard = guard.writes.length;
});
const code = done('w1-sort-rollback', out, checks);
await browser.close();
process.exit(code ? 1 : 0);
