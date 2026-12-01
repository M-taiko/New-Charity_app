// FIX ROUND / W6 — unsaved changes (F-037). Plain Node, the audit's guard.
//   node e2e/audit/fix/w6-unsaved.mjs
// The audit saw "the back link navigated away; no confirmation appeared". Its harness dismissed the
// browser's own confirm() automatically (Playwright does, unless a handler answers), so the three pages
// whose guard worked looked like the five whose guard did not. Here every dialog is recorded first.
// 1. typing, then the back link → a confirm appears; declined → the page stays; accepted → it leaves
// 2. typing, then a reload → the browser's beforeunload question appears
// 3. a save answered (by the guard's mock) → leaving asks nothing
// 4. a dialog with typed input → Escape and a mask click ask before discarding
import { launch, withPage, quiet, done } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';

const browser = await launch();
const out = { at: new Date().toISOString(), pages: [], saved: {}, dialogs: {} };
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail ?? '' });
const open = async (page, guard, route) => { await gotoSettle(page, `/app/${route}`, guard); await quiet(page, guard, 900); };

/** records every browser dialog; answers as told */
const watch = (page, state) => {
  page.on('dialog', async (dialog) => {
    state.push({ type: dialog.type(), message: dialog.message(), url: page.url().replace(/^https?:\/\/[^/]+/, '') });
    if (state.answer === 'accept') await dialog.accept().catch(() => undefined);
    else await dialog.dismiss().catch(() => undefined);
  });
};
/** types into the first text control of the page's form; false when there is none */
const FIELDS = 'main form input[type="text"], main form input:not([type]):not([type="hidden"]):not([type="checkbox"]):not([type="password"]), main form textarea';
/** types into the first text control of the page's form — digits where it is a number; tells which one and what */
const typeSomething = async (page) => {
  const fields = page.locator(FIELDS);
  const n = await fields.count();
  // a plain text field first; a number field last; a date picker never (typing a date is no typing)
  const order = [];
  for (let i = 0; i < n; i++) {
    const field = fields.nth(i);
    if (!(await field.isVisible()) || (await field.isDisabled())) continue;
    const kind = await field.evaluate((el) => (el.closest('p-datepicker') !== null ? 'date' : el.closest('p-inputnumber') !== null || el.getAttribute('role') === 'spinbutton' || el.getAttribute('inputmode') === 'numeric' ? 'number' : 'text'));
    if (kind === 'date') continue;
    order.push(kind === 'number' ? [1, i] : [0, i]);
  }
  order.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (order.length === 0) return null;
  const i = order[0][1];
  const field = fields.nth(i);
  const numeric = order[0][0] === 1 ? '123' : 'تدقيق';
  await field.click();
  if (numeric === '123') await field.fill('');
  await field.pressSequentially(numeric, { delay: 5 });
  return { index: i, name: (await field.getAttribute('name')) ?? (await field.getAttribute('id')) ?? `field ${i}`, text: numeric, value: await field.inputValue() };
};
const valueOf = (page, typed) => (typed ? page.locator(FIELDS).nth(typed.index).inputValue() : '');
const backLink = (page) => page.locator('main app-page-header button, main app-page-header a').filter({ hasText: /عودة|رجوع|القائمة|تراجع/ }).first();
/** leaves the page: the back link, else the first sidebar link that leads elsewhere */
const leave = async (page) => {
  const link = backLink(page);
  if ((await link.count()) > 0) { await link.click(); return 'back link'; }
  const here = new URL(page.url()).pathname;
  const nav = page.locator('.sidebar__link').filter({ hasNotText: '' });
  const n = await nav.count();
  for (let i = 0; i < n; i++) {
    const href = await nav.nth(i).getAttribute('href');
    if (href && !here.endsWith(href.replace('/app', ''))) { await nav.nth(i).click(); return `sidebar ${href}`; }
  }
  return '';
};

// ── 1 and 2: every form page ────────────────────────────────────────────────────────────────────
const PAGES = ['treasury/transfer', 'custodies/new', 'transfers/new', 'expenses/1/edit-request', 'tasks/new', 'tasks/1', 'users/new', 'users/1/edit', 'expenses/new', 'social-cases/new', 'hr/employees/new', 'hr/employees/1/edit', 'hr/salaries/1/edit', 'procurement/purchase/new', 'procurement/maintenance/new', 'treasury/new', 'profile', 'settings'];
async function onePage(route) {
  return withPage(browser, 'A', {}, async ({ page, guard }) => {
    const r = { route };
    const dialogs = [];
    dialogs.answer = 'dismiss';
    watch(page, dialogs);
    try {
      await open(page, guard, route);
      r.urlBefore = page.url().replace(/^https?:\/\/[^/]+/, '');
      const typed = await typeSomething(page);
      r.typedInto = typed ? typed.name : '';
      if (!typed) { check(`${route}: has no text field to type into — not measurable here`, true, ''); return r; }
      await quiet(page, guard, 300);
      r.leftBy = await leave(page);
      if (!r.leftBy) { check(`${route}: no way to leave the page — not measurable here`, true, ''); return r; }
      await quiet(page, guard, 900);
      r.afterDecline = { dialogs: dialogs.splice(0), url: page.url().replace(/^https?:\/\/[^/]+/, '') };
      check(`${route}: typing, then the back link → a confirm asks about unsaved changes`, r.afterDecline.dialogs.length === 1 && r.afterDecline.dialogs[0].type === 'confirm', JSON.stringify(r.afterDecline.dialogs));
      check(`${route}: declined → the page stays (input kept)`, r.afterDecline.url === r.urlBefore && (await valueOf(page, typed).catch(() => '?')) === typed.value, `url ${r.afterDecline.url}; input "${await valueOf(page, typed).catch(() => '?')}" (typed: ${typed.name} = "${typed.value}")`);
      dialogs.answer = 'accept';
      await leave(page);
      await quiet(page, guard, 1200);
      r.afterAccept = { dialogs: dialogs.splice(0), url: page.url().replace(/^https?:\/\/[^/]+/, '') };
      check(`${route}: accepted → the page is left`, r.afterAccept.dialogs.length === 1 && r.afterAccept.url !== r.urlBefore, `url ${r.afterAccept.url}`);
      // the browser's own question on a reload
      await open(page, guard, route);
      const typed2 = await typeSomething(page);
      if (!typed2) return r;
      await quiet(page, guard, 300);
      let reloaded = false;
      dialogs.answer = 'accept';
      await page.reload({ waitUntil: 'commit' }).then(() => { reloaded = true; }).catch(() => undefined);
      await quiet(page, guard, 1200);
      r.reload = { dialogs: dialogs.splice(0), reloaded };
      check(`${route}: typing, then a reload → the browser's beforeunload question appears`, r.reload.dialogs.some((d) => d.type === 'beforeunload'), JSON.stringify(r.reload.dialogs));
    } catch (error) {
      r.error = String(error).slice(0, 400);
      check(`${route}: ran without error`, false, `${r.error}; dialogs ${JSON.stringify(dialogs.splice(0))}`);
    }
    return r;
  });
}
for (let i = 0; i < PAGES.length; i += 3) {
  out.pages.push(...(await Promise.all(PAGES.slice(i, i + 3).map(onePage))));
}

// ── 3. a save that was answered: leaving asks nothing (the guard's mock answers the write) ─────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  const dialogs = [];
  dialogs.answer = 'dismiss';
  watch(page, dialogs);
  try {
    await open(page, guard, 'treasury/new');
    await page.locator('main form input[type="text"], main form input:not([type])').first().fill('خزينة تدقيق');
    await quiet(page, guard, 200);
    const before = guard.writes.length;
    await page.locator('main form button[type="submit"]').last().click();
    await quiet(page, guard, 1800);
    out.saved = { writes: guard.writes.slice(before).map((w) => `${w.method} ${w.path}`), dialogs: dialogs.splice(0), url: page.url().replace(/^https?:\/\/[^/]+/, '') };
    check('treasury/new: a save answered by the guard\'s mock leaves for the list and asks nothing (the form was marked saved)', out.saved.writes.length === 1 && out.saved.dialogs.length === 0 && out.saved.url.startsWith('/app/treasury') && out.saved.url !== '/app/treasury/new', `writes ${JSON.stringify(out.saved.writes)}; dialogs ${JSON.stringify(out.saved.dialogs)}; url ${out.saved.url}`);
  } catch (error) {
    out.savedError = String(error).slice(0, 400);
    check('save-then-leave: ran without error', false, out.savedError);
  }
});

// ── 4. a dialog with typed input: Escape and a mask click ask before discarding ───────────────────
for (const way of ['escape', 'mask']) {
  await withPage(browser, 'A', {}, async ({ page, guard }) => {
    const r = { way };
    const dialogs = [];
    dialogs.answer = 'dismiss';
    watch(page, dialogs);
    try {
      await open(page, guard, 'procurement/suppliers');
      await page.locator('main app-page-header p-button button').first().click();
      await quiet(page, guard, 800);
      await page.locator('.p-dialog #sup-name').fill('مورد تدقيق');
      await quiet(page, guard, 200);
      const discard = async () => {
        if (way === 'escape') await page.keyboard.press('Escape');
        else await page.locator('.p-dialog-mask').click({ position: { x: 5, y: 5 } });
      };
      await discard();
      await quiet(page, guard, 700);
      r.declined = { dialogs: dialogs.splice(0), open: await page.locator('.p-dialog').isVisible() };
      check(`dialog (${way}): typed input, then ${way === 'escape' ? 'Escape' : 'a mask click'} → a confirm asks`, r.declined.dialogs.length === 1 && r.declined.dialogs[0].type === 'confirm', JSON.stringify(r.declined.dialogs));
      check(`dialog (${way}): declined → the dialog stays with its input`, r.declined.open && (await page.locator('.p-dialog #sup-name').inputValue()) === 'مورد تدقيق', `open ${r.declined.open}`);
      dialogs.answer = 'accept';
      await discard();
      await quiet(page, guard, 900);
      r.accepted = { dialogs: dialogs.splice(0), open: await page.locator('.p-dialog').isVisible().catch(() => false) };
      check(`dialog (${way}): accepted → the dialog closes`, r.accepted.dialogs.length === 1 && !r.accepted.open, `open ${r.accepted.open}`);
      // without typed input: no question at all
      await page.locator('main app-page-header p-button button').first().click();
      await quiet(page, guard, 800);
      await discard();
      await quiet(page, guard, 700);
      r.untouched = { dialogs: dialogs.splice(0), open: await page.locator('.p-dialog').isVisible().catch(() => false) };
      check(`dialog (${way}): nothing typed → it closes without a question`, r.untouched.dialogs.length === 0 && !r.untouched.open, JSON.stringify(r.untouched));
    } catch (error) {
      r.error = String(error).slice(0, 400);
      check(`dialog (${way}): ran without error`, false, r.error);
    }
    out.dialogs[way] = r;
  });
}

const code = done('w6-unsaved', out, checks);
await browser.close();
process.exit(code ? 1 : 0);
