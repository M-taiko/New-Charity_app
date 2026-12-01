// FIX ROUND / W15 — one size for controls. Before → after for the audit's numbers:
//   small buttons 32.1 / 26 / 50.8 → 30; header primaries 38 → 30 (start at 24);
//   one-line controls 37.8 vs 41.2 → one 38; icons 14 / 12.16×14 / 12.14×16 → square 16.
//   node e2e/audit/fix/w15-sizes.mjs
import { launch, withPage, quiet, save, done } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';

const browser = await launch();
const out = { at: new Date().toISOString() };
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail ?? '' });

/** every button on the page: label + box + font + icon boxes */
const buttons = (page) => page.evaluate(() =>
  [...document.querySelectorAll('main .p-button, main button.p-button, .p-dialog .p-button')]
    .filter((el) => el.offsetParent !== null)
    .map((el) => {
      const r = el.getBoundingClientRect();
      const svg = el.querySelector('svg');
      const sr = svg ? svg.getBoundingClientRect() : null;
      return {
        text: (el.textContent || '').trim().slice(0, 18),
        cls: (el.className || '').split(' ').filter((c) => c.startsWith('p-button')).join(' '),
        w: Math.round(r.width * 10) / 10,
        h: Math.round(r.height * 10) / 10,
        fs: getComputedStyle(el).fontSize,
        icon: sr ? `${Math.round(sr.width * 100) / 100}×${Math.round(sr.height * 100) / 100}` : null,
      };
    }),
);

/** one-line controls in the first form section: box heights must be ONE number */
const controls = (page) => page.evaluate(() => {
  const section = document.querySelector('.form-section');
  if (!section) return [];
  const pick = (sel) => [...section.querySelectorAll(sel)].map((el) => {
    const r = el.getBoundingClientRect();
    return { sel, h: Math.round(r.height * 10) / 10, w: Math.round(r.width * 10) / 10 };
  });
  return [
    ...pick('input.p-inputtext'),
    ...pick('p-select'),
    ...pick('p-datepicker'),
    ...pick('p-inputnumber'),
  ];
});

// ── the pages the audit measured ────────────────────────────────────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  await gotoSettle(page, '/app/treasury', guard); // the audit's 32.1px «العروض» lives on every list's toolbar
  await quiet(page, guard, 1200);
  out.treasuryButtons = await buttons(page);
  const sm = out.treasuryButtons.filter((b) => /p-button-sm/.test(b.cls));
  const heights = [...new Set(sm.map((b) => b.h))];
  check('small buttons are ONE height on the toolbar (was 32.1 / 26 / 30)', heights.length === 1 && Math.abs(heights[0] - 30) < 1.5, JSON.stringify(sm.map((b) => `${b.text}:${b.h}`)));
  out.treasuryControls = await controls(page);
  const chs = [...new Set(out.treasuryControls.map((c) => c.h))];
  check('form controls share one height (was 37.8 vs 41.2)', out.treasuryControls.length === 0 || chs.length === 1, JSON.stringify(chs));

  await gotoSettle(page, '/app/treasury/new', guard);
  await quiet(page, guard, 1200);
  out.treasuryNewControls = await controls(page);
  const chs2 = [...new Set(out.treasuryNewControls.map((c) => c.h))];
  check('the transfer form controls share one height', out.treasuryNewControls.length === 0 || chs2.length === 1, JSON.stringify(chs2));
});

await withPage(browser, 'A', {}, async ({ page, guard }) => {
  // the four headers that used the default size: every header primary now 30px
  for (const route of ['custodies', 'custodies/tracking', 'expenses', 'treasury']) {
    await gotoSettle(page, `/app/${route}`, guard);
    await quiet(page, guard, 1000);
    const header = await page.evaluate(() => {
      const bar = document.querySelector('.page-header__actions') ?? document.querySelector('app-page-actions');
      if (!bar) return null;
      const r = bar.getBoundingClientRect();
      const btns = [...bar.querySelectorAll('.p-button')].map((b) => Math.round(b.getBoundingClientRect().height * 10) / 10);
      return { top: Math.round(r.top * 10) / 10, h: Math.round(r.height * 10) / 10, btns };
    });
    out[`header:${route}`] = header;
    check(`${route}: every header action button is 30px (was 38)`, header !== null && header.btns.length > 0 && header.btns.every((h) => Math.abs(h - 30) < 1.5), JSON.stringify(header?.btns));
  }
});

await withPage(browser, 'E', {}, async ({ page, guard }) => {
  // at 360: the expenses in-table «مراجعة» (26px) and the chat poll close button (50.8px)
  await gotoSettle(page, '/app/expenses', guard);
  await quiet(page, guard, 1500);
  const small = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('main .p-datatable-tbody .p-button-sm')];
    return rows.map((b) => Math.round(b.getBoundingClientRect().height * 10) / 10);
  });
  out.expensesRowButtons = small;
  check('the in-table «مراجعة» buttons are 30px at 360 (was 26)', small.length === 0 || small.every((h) => Math.abs(h - 30) < 1.5), JSON.stringify(small.slice(0, 6)));
});

await withPage(browser, 'E', {}, async ({ page, guard }) => {
  await gotoSettle(page, '/app/chat', guard);
  await quiet(page, guard, 1500);
  const poll = await page.evaluate(() => {
    const btn = document.querySelector('.chat__poll .u-flex-between .p-button');
    const row = document.querySelector('.chat__poll .u-flex-between');
    if (!btn || !row) return null;
    return { btnH: Math.round(btn.getBoundingClientRect().height * 10) / 10, rowH: Math.round(row.getBoundingClientRect().height * 10) / 10, wrap: getComputedStyle(row).flexWrap };
  });
  out.chatPoll = poll;
  check('the chat poll close button stays 30px at 360 (was 50.8 wrapped)', poll === null || (Math.abs(poll.btnH - 30) < 1.5 && /wrap/.test(poll.wrap)), JSON.stringify(poll));
});

await withPage(browser, 'A', {}, async ({ page, guard }) => {
  // icons of one role one size + square: the directions tree chevron and the warning icons
  await gotoSettle(page, '/app/directions', guard);
  await quiet(page, guard, 1200);
  const icons = await page.evaluate(() =>
    [...document.querySelectorAll('main .row-actions__btn svg, main .row-actions__btn app-action-icon')]
      .map((el) => { const r = el.getBoundingClientRect(); return `${Math.round(r.width * 100) / 100}×${Math.round(r.height * 100) / 100}`; }),
  );
  out.directionsIcons = [...new Set(icons)];
  check('directions row-action icons are one square size (was 14×14 / 16×16)', icons.length === 0 || icons.every((s) => s === '16×16'), JSON.stringify([...new Set(icons)]));
});

await withPage(browser, 'A', {}, async ({ page, guard }) => {
  await gotoSettle(page, '/app/expenses/new', guard);
  await quiet(page, guard, 1500);
  const sq = await page.evaluate(() => {
    const warn = document.querySelector('.line-items__warning svg');
    const icons = [...document.querySelectorAll('main .p-button svg')];
    const shapes = icons.map((el) => { const r = el.getBoundingClientRect(); return { w: Math.round(r.width * 100) / 100, h: Math.round(r.height * 100) / 100 }; });
    return { warn: warn ? { w: Math.round(warn.getBoundingClientRect().width * 100) / 100, h: Math.round(warn.getBoundingClientRect().height * 100) / 100 } : null, squeezed: shapes.filter((s) => s.w < s.h - 0.5 || s.h < s.w - 0.5).length };
  });
  out.expenseIcons = sq;
  check('button icons keep their square (was 12.14×16)', sq.squeezed === 0, `${sq.squeezed} squeezed`);
  check('the line-items warning icon keeps its square (was 12.16×14)', sq.warn === null || Math.abs(sq.warn.w - sq.warn.h) < 0.5, JSON.stringify(sq.warn));
});

const code = done('w15-sizes', out, checks);
await browser.close();
process.exit(code ? 1 : 0);
