// FIX ROUND / W9 — write actions offered without the ability, part 1 (F-148). Plain Node, the audit's guard.
//   node e2e/audit/fix/w9-abilities.mjs
// Done when (the plan): with /me answering false for all abilities, no write control with an existing key
// remains on those pages. The other half of the measurement: with the real account nothing disappeared.
import { launch, withPage, quiet, done } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';

const browser = await launch();
const out = { at: new Date().toISOString(), denied: {}, allowed: {} };
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail ?? '' });
const open = async (page, guard, route) => { await gotoSettle(page, `/app/${route}`, guard); await quiet(page, guard, 900); };
const urlOf = (page) => page.url().replace(/^https?:\/\/[^/]+/, '');

/** every visible control in main that looks like a write: its label, where it sits */
const WRITE_WORDS = /حفظ|إرسال|إضافة|جديد|جديدة|تعديل|حذف|تحويل|تسجيل|قبول|رفض|موافق|استلام|إيداع|تبرع|إيداع|مراجعة|تعيين|سداد|صرف|طلب|اعتماد|إلغاء طلب|فتح|إنشاء|حركة عهدة/;
const READ_WORDS = /^(عرض|عودة|الرجوع|العودة للقائمة|الإجراءات|تفاصيل|عرض الكل|توسيع الكل|تجميع الكل|إغلاق|تفاصيل أكثر|المزيد)\s*(\(.*\))?$/;
const writeControls = (page) => page.evaluate(({ WRITE, READ }) => {
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none'; };
  const label = (el) => (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').replace(/\s+/g, ' ').trim();
  const nodes = [...document.querySelectorAll('main button, main a.p-button, main a.dash-chip, main [actions] a, main .row-actions__btn, main .p-datatable-tbody a[href]')];
  const writes = [];
  for (const el of nodes) {
    if (!shown(el)) continue;
    const text = label(el);
    if (text === '' || new RegExp(READ).test(text)) continue;
    if (new RegExp(WRITE).test(text)) {
      const where = el.closest('app-page-header') ? 'header' : el.closest('.sticky-actions') ? 'sticky bar' : el.closest('.p-datatable-tbody') ? 'row' : el.closest('.dash-chips') ? 'quick chips' : el.closest('.dialog, .p-dialog') ? 'dialog' : 'page';
      writes.push(`${where}: ${text.slice(0, 40)}`);
    }
  }
  return [...new Set(writes)];
}, { WRITE: WRITE_WORDS.source, READ: READ_WORDS.source });

// ── A. /me answers false for every ability, with no permissions at all ────────────────────────────
async function withDenied(route, fn) {
  return withPage(browser, 'A', {
    onGet: async (route_, path) => {
      if (path !== '/me') return false;
      await route_.fetch().then(async (upstream) => {
        const body = await upstream.json();
        const me = { ...body.data };
        me.abilities = Object.fromEntries(Object.keys(me.abilities ?? {}).map((key) => [key, false]));
        me.permissions = [];
        me.roles = [];
        await route_.fulfill({ response: upstream, json: { ...body, data: me } });
      });
      return true;
    },
  }, async ({ page, guard }) => {
    const r = { route };
    try {
      await open(page, guard, route);
      r.url = urlOf(page);
      r.controls = (await writeControls(page)).filter((c) => !/^(dialog): /.test(c));
      // the header's action buttons by name, and the form's submit button
      r.header = await page.evaluate(() => [...document.querySelectorAll('main app-page-header [actions] app-action-button, main app-page-header [actions] p-button, main app-page-header [actions] p-splitbutton')].filter((el) => el.getClientRects().length > 0).map((el) => (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40)));
      r.submitVisible = await page.evaluate(() => [...document.querySelectorAll('main button[type="submit"]')].some((el) => el.getClientRects().length > 0));
      r.chips = await page.evaluate(() => [...document.querySelectorAll('main .dash-chip')].filter((el) => el.getClientRects().length > 0).map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim()));
      r.rowActions = await page.evaluate(() => [...new Set([...document.querySelectorAll('main .p-datatable-tbody .row-actions__btn')].filter((el) => el.getClientRects().length > 0).map((el) => el.getAttribute('aria-label') || ''))]);
    } catch (error) {
      r.error = String(error).slice(0, 400);
    }
    return r;
  });
}

// A1. the guarded routes: a user without the ability gets the forbidden page
const ROUTES = [
  ['treasury/new', 'may_manage_treasury'], ['treasury/transfer', 'may_manage_treasury'], ['treasury/1/edit', 'may_manage_treasury'],
  ['custodies/new', 'may_create_custody / is_agent'], ['custodies/1/edit', 'may_create_custody / may_approve_custody'],
  ['expenses/new', 'may_spend / owns_custody'], ['expenses/1/edit', 'may_spend / owns_custody'], ['expenses/1/edit-request', 'may_spend / owns_custody'],
  ['transfers/new', 'may_transfer_custody'], ['users/new', 'may_manage_users'], ['users/1/edit', 'may_manage_users'],
  ['social-cases/new', 'may_manage_social_cases / is_researcher'], ['social-cases/1/edit', 'may_manage_social_cases / may_review_social_case'],
  ['settings', 'may_manage_settings'],
];
for (const [route, ability] of ROUTES) {
  const r = await withDenied(route);
  out.denied[route] = { ...r, ability };
  check(`all abilities false: /${route} (data.ability ${ability}) → the forbidden page`, r.url.startsWith('/app/forbidden') && !r.submitVisible, `landed on ${r.url}; submit visible ${r.submitVisible}`);
}

// A2. the pages everyone may open: the write controls with a key are gone, the reads stay
const OPEN_PAGES = ['dashboard', 'treasury', 'custodies', 'expenses', 'social-cases', 'profile'];
for (const route of OPEN_PAGES) {
  const r = await withDenied(route);
  out.denied[route] = r;
  const KEYS = { dashboard: r.chips.every((c) => !/صرف|عهدة|تحويل|جديد|إضافة/.test(c)) && r.controls.length === 0 && r.header.every((h) => !/صرف|عهدة|تحويل/.test(h)), treasury: r.header.length === 0 && r.rowActions.every((a) => a === '' || /عرض/.test(a)) };
  if (route in KEYS) check(`all abilities false: /${route} — no write control with a key remains (header ${JSON.stringify(r.header)}; quick chips ${r.chips.length}; row actions ${JSON.stringify(r.rowActions)})`, KEYS[route], `controls seen: ${JSON.stringify(r.controls.slice(0, 8))}`);
  else check(`all abilities false: /${route} — recorded (header ${JSON.stringify(r.header)}; write controls seen ${JSON.stringify(r.controls.slice(0, 6))})`, true, '');
}

// ── B. the real account (every ability true): nothing disappeared ────────────────────────────────
const REAL = ['treasury', 'dashboard', 'custodies/new', 'expenses/new', 'expenses/1/edit-request', 'users/new', 'social-cases/new', 'settings'];
for (const route of REAL) {
  await withPage(browser, 'A', {}, async ({ page, guard }) => {
    const r = { route };
    try {
      await open(page, guard, route);
      r.url = urlOf(page);
      r.header = await page.evaluate(() => [...document.querySelectorAll('main app-page-header [actions] app-action-button, main app-page-header [actions] p-button, main app-page-header [actions] p-splitbutton')].filter((el) => el.getClientRects().length > 0).map((el) => (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40)));
      r.submitVisible = await page.evaluate(() => [...document.querySelectorAll('main button[type="submit"]')].some((el) => el.getClientRects().length > 0));
      r.chips = await page.evaluate(() => [...document.querySelectorAll('main .dash-chip')].length);
      r.rowActions = await page.evaluate(() => [...new Set([...document.querySelectorAll('main .p-datatable-tbody .row-actions__btn')].filter((el) => el.getClientRects().length > 0).map((el) => el.getAttribute('aria-label') || ''))]);
      const form = /new|edit|settings/.test(route);
      check(`real account: /${route} still offers its actions (${form ? 'the submit button' : `header ${JSON.stringify(r.header)}`})`, form ? r.submitVisible : r.header.length > 0 || route === 'dashboard' && r.chips > 0, `url ${r.url}; header ${JSON.stringify(r.header)}; submit ${r.submitVisible}; chips ${r.chips}; rows ${JSON.stringify(r.rowActions)}`);
    } catch (error) {
      r.error = String(error).slice(0, 400);
      check(`real account: /${route} ran without error`, false, r.error);
    }
    out.allowed[route] = r;
  });
}

const code = done('w9-abilities', out, checks);
await browser.close();
process.exit(code ? 1 : 0);
