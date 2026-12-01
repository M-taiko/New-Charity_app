// one read-only look at what the API holds today (the owner works on the app; the audit's numbers were
// measured on older data)
import { launch, withPage, quiet } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';
const browser = await launch();
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  for (const route of ['custodies', 'expenses', 'social-cases', 'hr/employees', 'procurement/suppliers', 'broadcasts', 'tasks', 'hr/salaries', 'expenses/edit-requests', 'procurement/purchase', 'hr/attendance', 'hr/kpi', 'transfers', 'activity']) {
    await gotoSettle(page, `/app/${route}`, guard);
    await quiet(page, guard, 700);
  }
  for (const [k, v] of guard.responses.entries()) {
    const path = k.split('?')[0].replace(/^\/api\/v1/, '');
    if (v && typeof v === 'object' && 'meta' in v && 'data' in v) {
      const first = Array.isArray(v.data) ? v.data[0]?.id : undefined;
      console.log(`${path} total=${v.meta?.total} firstId=${first ?? '—'}`);
    }
  }
});
await browser.close();
