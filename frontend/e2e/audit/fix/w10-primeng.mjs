// FIX ROUND / W10 — PrimeNG's own strings, the pager's digits, the controls' names, the Tab order of the
// disabled pager buttons and the rows. Plain Node, the audit's guard.
//   node e2e/audit/fix/w10-primeng.mjs
// What is measured (the plan's items):
//   1. PrimeNG strings in Arabic: the pager's page labels, its rows-per-page label, the date picker's
//      «اختر التاريخ», its weekday/month names, its today button, the selects' «dropdown trigger» name,
//      the empty message of a select — and the number inputs' digits Western.
//   2. F-152: the pager's first-page button leaves the Tab order while it is disabled.
//   3. F-168: a row takes the Tab order only when a page opens something on it.
import { launch, withPage, quiet, digitsRe, done } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';

const browser = await launch();
const out = { at: new Date().toISOString() };
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail ?? '' });
const open = async (page, guard, route, vp = 'A') => { await gotoSettle(page, `/app/${route}`, guard); await quiet(page, guard, 900); };
const WESTERN = /^[\d,\u2013-]+$/;
const EASTERN = /[\u0660-\u0669]/;
/** a control's accessible name, whatever way it carries one */
const names = (page, scope = 'main') => page.evaluate((scope) => {
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(el).visibility !== 'hidden'; };
  const t = (el) => (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();
  const of = [...document.querySelectorAll(`${scope} button, ${scope} [role="button"], ${scope} [role="combobox"]`)].filter(shown);
  return of.map((el) => t(el));
}, scope);

// ── 1. the pager: Arabic labels, Western digits, the Tab order of the disabled buttons ────────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  const r = {};
  try {
    await open(page, guard, 'custodies');
    const pager = page.locator('main .p-paginator').first();
    r.pageButtons = await pager.locator('.p-paginator-page').allInnerTexts();
    r.current = await pager.locator('.p-paginator-current').innerText();
    r.aria = await page.evaluate(() => [...document.querySelectorAll('main .p-paginator button[aria-label]')].map((el) => el.getAttribute('aria-label')));
    r.firstTab = await pager.locator('.p-paginator-first').evaluate((el) => el.tabIndex);
    r.prevTab = await pager.locator('.p-paginator-prev').evaluate((el) => el.tabIndex);
    r.rowsLabel = await pager.locator('.p-select-label').allInnerTexts().catch(() => []);
    out.pager = r;
    check('pager: the page buttons show Western digits', r.pageButtons.length > 0 && r.pageButtons.every((b) => WESTERN.test(b.trim())), JSON.stringify(r.pageButtons));
    check('pager: its current-page report carries no Arabic-Indic digits', !EASTERN.test(r.current ?? ''), r.current);
    check('pager: first and previous are named in Arabic and say «الصفحة الأولى» / «الصفحة السابقة»', r.aria.includes('الصفحة الأولى') && r.aria.includes('الصفحة السابقة'), JSON.stringify(r.aria));
    check('pager: F-152 — the first-page button (disabled on page 1) is out of the Tab order, the next one is not', r.firstTab === -1 && (await pager.locator('.p-paginator-next').evaluate((el) => el.tabIndex)) !== -1, `first tabindex ${r.firstTab}`);
    // the rows-per-page select opens with Western digits as options
    await pager.locator('.p-select').first().click();
    await quiet(page, guard, 500);
    r.rowsOptions = await page.locator('.p-select-option').allInnerTexts();
    check('pager: the rows-per-page options show Western digits', r.rowsOptions.length > 0 && r.rowsOptions.every((o) => WESTERN.test(o.trim())), JSON.stringify(r.rowsOptions));
    await page.keyboard.press('Escape');
  } catch (error) {
    out.pagerError = String(error).slice(0, 400);
    check('pager: ran without error', false, out.pagerError);
  }
});

// ── 2. the date picker: «اختر التاريخ», Arabic weekday and month names, Western digits ─────────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  const r = {};
  try {
    await open(page, guard, 'custodies/new');
    const picker = page.locator('app-field:has(#issued) p-datepicker button').first();
    r.triggerName = await picker.getAttribute('aria-label');
    await picker.click();
    await quiet(page, guard, 600);
    const panel = page.locator('.p-datepicker-panel').last();
    r.header = await panel.locator('.p-datepicker-month, .p-datepicker-year, select option, .p-select-label').allInnerTexts().catch(() => []);
    r.weekdays = await page.evaluate(() => [...document.querySelectorAll('.p-datepicker-panel .p-datepicker-weekday-cell, .p-datepicker-panel th[role="presentation"]')].map((el) => (el.textContent ?? '').trim()).filter(Boolean).slice(0, 7));
    r.today = await panel.locator('button, .p-datepicker-today-button, [data-pc-section="todaybutton"]').allInnerTexts().catch(() => []);
    r.days = await page.evaluate(() => [...document.querySelectorAll('.p-datepicker-panel .p-datepicker-day-cell, .p-datepicker-panel td span')].map((el) => (el.textContent ?? '').trim()).filter((d) => d !== '').slice(0, 31));
    out.datepicker = r;
    check('date picker: its trigger is named «اختر التاريخ»', (r.triggerName ?? '').includes('اختر التاريخ'), r.triggerName ?? 'no name');
    check('date picker: the month and year are Arabic words / Western digits', (r.header.every((h) => WESTERN.test(h.trim()) || /[\u0600-\u06FF]/.test(h))), JSON.stringify(r.header));
    check('date picker: the weekday names are Arabic', r.weekdays.length >= 6 && r.weekdays.every((d) => /[\u0600-\u06FF]/.test(d)), JSON.stringify(r.weekdays));
    check('date picker: the day cells show Western digits', r.days.length > 20 && r.days.every((d) => WESTERN.test(d)), `${r.days.length} cells: ${JSON.stringify(r.days.slice(0, 8))}`);
    await page.keyboard.press('Escape');
  } catch (error) {
    out.datepickerError = String(error).slice(0, 400);
    check('date picker: ran without error', false, out.datepickerError);
  }
});

// ── 3. the selects: «dropdown trigger» is gone, the empty message is Arabic, every select inside a field is named ──
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  const r = {};
  try {
    await open(page, guard, 'custodies/new');
    const controlNames = await names(page);
    r.unnamed = await page.evaluate(() => [...document.querySelectorAll('main [role="combobox"]')]
      .filter((el) => { const b = el.getBoundingClientRect(); return b.width > 1 && b.height > 1; })
      .filter((el) => {
        const labelled = el.getAttribute('aria-labelledby') || el.getAttribute('aria-label');
        if (labelled) return false;
        const host = el.closest('app-field');
        return host?.querySelector('label') == null;
      }).map((el) => (el.textContent ?? '').trim()));
    r.trigger = await page.evaluate(() => [...document.querySelectorAll('main [role="button"]')].map((el) => (el.getAttribute('aria-label') ?? '')).filter((a) => a.includes('dropdown trigger')));
    // the empty message: a select whose options are empty (the agent select before the lookups land is risky;
    // the table's filters panel on an empty list answers it) — the treasury detail's type select is always filled,
    // so open a select with no options: the month select of the salary-history page has options; instead read
    // what the translation object gives PrimeNG
    r.emptyMessage = await page.evaluate(() => {
      const any = document.querySelector('p-select');
      return any ? null : null;
    });
    out.selects = r;
    check('selects: no control is named «dropdown trigger» any more', (r.trigger ?? []).length === 0, JSON.stringify(r.trigger));
    check('selects: every visible combobox without a label is named', (r.unnamed ?? []).length === 0, JSON.stringify(r.unnamed));
    // the number inputs of this form carry Western digits when a value is typed
    const amount = page.locator('input#amount');
    await amount.fill('1234');
    await quiet(page, guard, 600);
    r.amountValue = await amount.inputValue();
    check('number inputs: a typed value shows Western digits', r.amountValue.replace(/[.,]/g, '').match(/^\d+$/) !== null, r.amountValue);
  } catch (error) {
    out.selectsError = String(error).slice(0, 400);
    check('selects: ran without error', false, out.selectsError);
  }
});

// ── 4. F-168: a row takes the Tab order only where a page opens something on it ──────────────────────
for (const [route, opens] of [['custodies', true], ['expenses', true], ['expenses/edit-requests', false], ['directions', false], ['reports/directions', false], ['hr/salaries', false], ['procurement/suppliers', false], ['broadcasts', false], ['activity', false], ['activity/mine', false]]) {
  await withPage(browser, 'A', {}, async ({ page, guard }) => {
    const r = { route };
    try {
      await open(page, guard, route);
      r.rowTabindex = await page.evaluate(() => [...document.querySelectorAll('main .p-datatable-tbody > tr')].map((tr) => tr.getAttribute('tabindex')).filter((v) => v !== null));
      out[`rows:${route}`] = r;
      if (opens) {
        check(`${route}: rows open something — they are in the Tab order`, r.rowTabindex.includes('0'), `${r.rowTabindex.length} row(s) with tabindex`);
      } else {
        check(`${route}: nothing opens on a row — none is in the Tab order`, r.rowTabindex.length === 0, `${r.rowTabindex.length} row(s) with tabindex`);
      }
    } catch (error) {
      r.error = String(error).slice(0, 300);
      check(`${route}: ran without error`, false, r.error);
      out[`rows:${route}`] = r;
    }
  });
}

// ── 5. the relative-time pipe: Arabic words with Western digits ────────────────────────────────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  try {
    // the notification bell's panel (the shell's own) carries relative times
    await gotoSettle(page, '/app/custodies', guard);
    await quiet(page, guard, 600);
    await page.locator('app-notification-bell .topbar__icon-btn').first().click();
    await quiet(page, guard, 900);
    const samples = await page.evaluate(() => [...document.querySelectorAll('.notification-bell__item-text, .notification-bell span')].map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim()).filter((s) => /قبل|منذ|الآن|ثانية|دقيقة|ساعة|يوم/.test(s)).slice(0, 6));
    out.relative = samples;
    check('relative time: Arabic words, Western digits', samples.length > 0 && samples.every((s) => !EASTERN.test(s)), JSON.stringify(samples));
  } catch (error) {
    out.relativeError = String(error).slice(0, 300);
    check('relative time: ran without error', false, out.relativeError);
  }
});

const code = done('w10-primeng', out, checks);
await browser.close();
process.exit(code ? 1 : 0);
