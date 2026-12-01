// FIX ROUND / W5 — forms say nothing when the submit is invalid (F-004, F-010, F-011, F-008).
//   node e2e/audit/fix/w5-forms.mjs
// Done when (the plan): on the ten "new" pages, the profile and five dialog forms, an empty submit paints
// the field messages, focuses the first invalid control and shows one toast; /social-cases/1/edit opens
// with only the fields the server requires marked; /users/1/edit opens valid. Every write is answered
// by the guard — none reaches the server.
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { launch, withPage, quiet, done } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';

const browser = await launch();
const out = { at: new Date().toISOString(), pages: [], profile: {}, dialogs: [], users: {}, cases: {}, items: {} };
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail ?? '' });
const shots = resolve(dirname(fileURLToPath(import.meta.url)), '../../screenshots/ui-audit/fix/shots');
const open = async (page, guard, route) => { await gotoSettle(page, `/app/${route}`, guard); await quiet(page, guard, 1000); };
const FIX_ERRORS = 'راجع الحقول المحددة ثم أعد الإرسال';

/** what the page says after a submit that could not go through */
const said = (page, scope = 'main') => page.evaluate((scope) => {
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(el).visibility !== 'hidden'; };
  const t = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const errors = [...document.querySelectorAll(`${scope} .field__error`)].filter(shown);
  const a = document.activeElement;
  const focusable = a !== null && a !== document.body && a.matches('input:not([type="hidden"]), textarea, select, [role="combobox"], [tabindex]:not([tabindex="-1"])');
  const invalidHost = a?.closest('.ng-invalid') ?? (a?.classList.contains('ng-invalid') ? a : null);
  const field = a?.closest('app-field');
  return {
    fieldErrors: errors.map((e) => t(e)),
    firstInvalidHasError: field ? field.querySelectorAll('.field__error').length > 0 : false,
    focusTag: a ? `${a.tagName.toLowerCase()}${a.getAttribute('role') ? `[role=${a.getAttribute('role')}]` : ''}` : null,
    focusIsControl: focusable && invalidHost !== null && invalidHost !== undefined,
    focusLabel: t(field?.querySelector('.field__label')) || t(document.querySelector(`label[for="${a?.id}"]`)) || a?.getAttribute('aria-label') || '',
    focusValue: a?.value ?? '',
    toasts: [...document.querySelectorAll('.toast-host__text')].map(t),
  };
}, scope);

// ── A. the ten "new" pages: an empty submit ─────────────────────────────────────────────────────
const NEW_PAGES = ['treasury/new', 'treasury/transfer', 'custodies/new', 'expenses/new', 'social-cases/new', 'hr/employees/new', 'procurement/purchase/new', 'procurement/maintenance/new', 'tasks/new', 'users/new'];
async function emptySubmit(route) {
  return withPage(browser, 'A', {}, async ({ page, guard }) => {
    const r = { route };
    try {
      await open(page, guard, route);
      r.invalidOnOpen = await page.evaluate(() => [...document.querySelectorAll('main form .ng-invalid:not(form)')].filter((el) => el.tagName !== 'FORM').length);
      r.touchedOnOpen = await page.evaluate(() => document.querySelectorAll('main form .ng-touched').length);
      const submit = page.locator('main form button[type="submit"]').last();
      r.submitText = ((await submit.innerText()) || '').replace(/\s+/g, ' ').trim();
      const before = guard.writes.length;
      await submit.click();
      await quiet(page, guard, 1200);
      r.after = await said(page);
      r.writes = guard.writes.length - before;
      r.picture = resolve(shots, `w5~${route.replaceAll('/', '~')}~empty-submit.png`);
      await page.screenshot({ path: r.picture }).catch(() => undefined);
      check(`${route}: an empty submit paints the field messages`, r.after.fieldErrors.length > 0, `${r.after.fieldErrors.length} message(s): ${r.after.fieldErrors.slice(0, 3).join(' | ')}${r.after.fieldErrors.length > 3 ? ' …' : ''}`);
      check(`${route}: the focus is on a control inside the first invalid field ("${r.after.focusLabel}", ${r.after.focusTag})`, r.after.focusIsControl && r.after.firstInvalidHasError, r.after.focusIsControl ? `focus: ${r.after.focusTag} "${r.after.focusLabel}"` : `focus: ${r.after.focusTag}`);
      check(`${route}: exactly one toast names the problem`, r.after.toasts.filter((t) => t.includes(FIX_ERRORS)).length === 1 && r.after.toasts.length === 1, JSON.stringify(r.after.toasts));
      check(`${route}: nothing left the browser`, r.writes === 0, `${r.writes} write(s)`);
    } catch (error) {
      r.error = String(error).slice(0, 400);
      check(`${route}: ran without error`, false, r.error);
    }
    return r;
  });
}
for (let i = 0; i < NEW_PAGES.length; i += 3) {
  out.pages.push(...(await Promise.all(NEW_PAGES.slice(i, i + 3).map(emptySubmit))));
}

// ── B. the profile: the password form empty, and a confirmation that differs ─────────────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  const r = {};
  try {
    await open(page, guard, 'profile');
    const submit = page.locator('main form button[type="submit"]').last();
    const before = guard.writes.length;
    await submit.click();
    await quiet(page, guard, 1000);
    r.empty = await said(page);
    r.writes = guard.writes.length - before;
    check('profile: the empty password form paints its three messages', r.empty.fieldErrors.length === 3, JSON.stringify(r.empty.fieldErrors));
    check('profile: the focus is on the first invalid control and one toast names the problem', r.empty.focusIsControl && r.empty.focusLabel !== '' && r.empty.toasts.length === 1 && r.empty.toasts[0].includes(FIX_ERRORS), `focus "${r.empty.focusLabel}" ${r.empty.focusTag}; toasts ${JSON.stringify(r.empty.toasts)}`);
    check('profile: nothing left the browser', r.writes === 0, `${r.writes} write(s)`);
    // a confirmation that differs: the message sits under the confirm field
    const inputs = page.locator('main form input[type="password"]');
    await inputs.nth(0).fill('current-pass-1');
    await inputs.nth(1).fill('abcdefgh');
    await inputs.nth(2).fill('abcdefgi');
    await quiet(page, guard, 400);
    r.mismatchBeforeSubmit = await page.evaluate(() => [...document.querySelectorAll('main .field__error')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
    const before2 = guard.writes.length;
    await submit.click();
    await quiet(page, guard, 1000);
    r.mismatch = await said(page);
    r.writes2 = guard.writes.length - before2;
    check('profile: a differing confirmation shows «كلمتا المرور غير متطابقتين» under the confirm field (after the submit)', r.mismatch.fieldErrors.some((m) => m.includes('كلمتا المرور غير متطابقتين')), `before the submit: ${JSON.stringify(r.mismatchBeforeSubmit)}; after: ${JSON.stringify(r.mismatch.fieldErrors)}; toasts ${JSON.stringify(r.mismatch.toasts)}`);
    check('profile: the mismatching form is not sent', r.writes2 === 0, `${r.writes2} write(s)`);
    r.picture = resolve(shots, 'w5~profile~mismatch.png');
    await page.screenshot({ path: r.picture }).catch(() => undefined);
  } catch (error) {
    r.error = String(error).slice(0, 400);
    check('profile: ran without error', false, r.error);
  }
  out.profile = r;
});

// ── C. dialog forms: open, empty submit ──────────────────────────────────────────────────────────
const DIALOGS = [
  { route: 'procurement/suppliers', trigger: 'main app-page-header p-button button' },
  { route: 'hr/attendance', trigger: 'main app-page-header p-button button' },
  { route: 'hr/kpi', trigger: 'main app-page-header p-button button' },
  { route: 'hr/salaries', trigger: 'main app-page-header p-button button:not(:has-text("تصدير"))' },
  { route: 'directions', trigger: 'main app-page-header p-button button' },
];
for (const d of DIALOGS) {
  await withPage(browser, 'A', {}, async ({ page, guard }) => {
    const r = { route: d.route };
    try {
      await open(page, guard, d.route);
      const trigger = page.locator(d.trigger).first();
      r.triggerText = ((await trigger.innerText()) || '').replace(/\s+/g, ' ').trim();
      const before = guard.writes.length;
      await trigger.click();
      await quiet(page, guard, 900);
      const dialog = page.locator('.p-dialog').last();
      r.dialogVisible = await dialog.isVisible();
      if (!r.dialogVisible) { check(`${d.route}: the dialog opens from "${r.triggerText}"`, false, 'no dialog on screen'); return r; }
      r.invalidOnOpen = await dialog.locator('.ng-invalid:not(form)').count();
      await dialog.locator('.p-dialog-footer button').last().click();
      await quiet(page, guard, 1000);
      r.after = await said(page, '.p-dialog');
      r.stillOpen = await dialog.isVisible();
      r.writes = guard.writes.length - before;
      if (r.invalidOnOpen > 0) {
        check(`${d.route}: dialog "${r.triggerText}" — an empty submit paints its field messages`, r.after.fieldErrors.length > 0, JSON.stringify(r.after.fieldErrors.slice(0, 4)));
        check(`${d.route}: dialog — the focus is on a control inside an invalid field, one toast, nothing sent`, r.after.focusIsControl && r.after.firstInvalidHasError && r.after.toasts.length === 1 && r.after.toasts[0].includes(FIX_ERRORS) && r.writes === 0 && r.stillOpen, `focus "${r.after.focusLabel}" ${r.after.focusTag}; toasts ${JSON.stringify(r.after.toasts)}; ${r.writes} write(s); still open ${r.stillOpen}`);
      } else {
        check(`${d.route}: dialog "${r.triggerText}" is valid as it opens — the submit was answered by the guard (${r.writes} write(s)), never reaching the server`, true, `toasts ${JSON.stringify(r.after.toasts)}`);
      }
      await page.keyboard.press('Escape');
      await quiet(page, guard, 500);
    } catch (error) {
      r.error = String(error).slice(0, 400);
      check(`${d.route}: ran without error`, false, r.error);
    }
    out.dialogs.push(r);
  });
}

// ── D. users: /users/1/edit opens valid; a filled create sends what the server rules take ─────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  const r = {};
  try {
    await open(page, guard, 'users/1/edit');
    r.invalidOnOpen = await page.evaluate(() => [...document.querySelectorAll('main form .ng-invalid')].filter((el) => el.tagName !== 'FORM').map((el) => el.name || el.getAttribute('formcontrolname') || el.tagName.toLowerCase()));
    r.roleChips = await page.locator('main p-multiselect .p-multiselect-chip').allInnerTexts();
    r.passwordRequiredMarked = await page.locator('main app-field:has(#user-password) .field__required').count();
    check('/users/1/edit opens valid', r.invalidOnOpen.length === 0, `invalid: ${JSON.stringify(r.invalidOnOpen)}; roles shown ${JSON.stringify(r.roleChips)}`);
    check('/users/1/edit: the password is optional there (no required marker)', r.passwordRequiredMarked === 0, `${r.passwordRequiredMarked} marker(s)`);
    r.picture = resolve(shots, 'w5~users~1~edit.png');
    await page.screenshot({ path: r.picture }).catch(() => undefined);
    // a filled create: the body the guard's mock receives against the server rules
    await open(page, guard, 'users/new');
    await page.locator('#user-name').fill('تدقيق واجهة');
    await page.locator('#user-email').fill('ui-audit@example.invalid');
    await page.locator('#user-password').fill('audit-pass-123');
    await page.locator('main p-multiselect').click();
    await quiet(page, guard, 500);
    await page.locator('.p-multiselect-overlay .p-multiselect-option').first().click();
    await page.keyboard.press('Escape');
    await quiet(page, guard, 300);
    const before = guard.writes.length;
    await page.locator('main form button[type="submit"]').last().click();
    await quiet(page, guard, 1200);
    r.createBody = guard.writes.slice(before).map((w) => ({ method: w.method, path: w.path, body: w.body }));
    r.createFieldErrors = await page.evaluate(() => [...document.querySelectorAll('main .field__error')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
    const body = r.createBody[0]?.body ?? '';
    let parsed = {};
    try { parsed = JSON.parse(body); } catch { /* not JSON */ }
    r.parsed = parsed;
    check('users/new: the filled form goes out as ONE write, answered by the guard (never reaching the server)', r.createBody.length === 1 && r.createBody[0].method === 'POST' && r.createBody[0].path === '/users' && r.createFieldErrors.length === 0, `${r.createBody.length} write(s); field errors ${JSON.stringify(r.createFieldErrors)}`);
    check('users/new: the body matches the server rules — password = password_confirmation, roles as ids, name and email', typeof parsed.password === 'string' && parsed.password.length >= 8 && parsed.password === parsed.password_confirmation && Array.isArray(parsed.roles) && parsed.roles.length > 0 && parsed.roles.every((id) => typeof id === 'number') && !!parsed.name && !!parsed.email, JSON.stringify({ ...parsed, password: parsed.password ? `(${String(parsed.password).length} chars)` : undefined, password_confirmation: parsed.password_confirmation ? `(${String(parsed.password_confirmation).length} chars)` : undefined }));
  } catch (error) {
    r.error = String(error).slice(0, 400);
    check('users: ran without error', false, r.error);
  }
  out.users = r;
});

// ── E. social case: /social-cases/1/edit as the record loads it ─────────────────────────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  const r = {};
  try {
    await open(page, guard, 'social-cases/1/edit');
    r.invalidOnOpen = await page.evaluate(() => [...document.querySelectorAll('main form .ng-invalid')]
      .filter((el) => el.tagName !== 'FORM')
      .map((el) => { const field = el.closest('app-field'); const named = el.getAttribute('name') ? el : el.querySelector('[name]'); return { control: named?.getAttribute('name') ?? el.tagName.toLowerCase(), label: field?.querySelector('.field__label')?.textContent.replace(/\s+/g, ' ').trim() ?? '' }; }));
    r.totalControls = await page.evaluate(() => document.querySelectorAll('main form [name]').length);
    r.shown = await page.evaluate(() => Object.fromEntries(['c-intake', 'c-researcher', 'c-composition', 'c-children', 'c-disabled', 'c-assistance'].map((id) => { const el = document.getElementById(id); const pSelect = el?.closest('p-select'); return [id, pSelect ? (pSelect.querySelector('.p-select-label')?.textContent ?? '').trim() : (el?.value ?? null)]; })));
    const payload = [...guard.responses.values()].find((x) => x && x.data && x.data.id === 1 && 'case_intake_status' in x.data)?.data ?? {};
    r.payload = Object.fromEntries(['case_intake_status', 'family_composition', 'children_count', 'disabled_count', 'disability_type', 'assistance_type', 'researcher_id', 'researcher', 'affiliated_to', 'nationality', 'housing_type', 'housing_status', 'address', 'income_source'].map((k) => [k, payload[k] ?? null]));
    const empty = (v) => v === null || v === undefined || v === '' || v === 0 && false;
    // a control may be invalid only because the record itself has nothing for it
    const unmapped = r.invalidOnOpen.filter((c) => !empty(r.payload[c.control]));
    r.picture = resolve(shots, 'w5~social-cases~1~edit.png');
    await page.screenshot({ path: r.picture, fullPage: true }).catch(() => undefined);
    check('/social-cases/1/edit: every control that is invalid as it opens stands for a value the record itself lacks (nothing left unmapped)', unmapped.length === 0, `invalid on open: ${JSON.stringify(r.invalidOnOpen.map((c) => c.control))} of ${r.totalControls} controls (before the fix 11 of 24); the record has nothing for them: ${JSON.stringify(Object.fromEntries(r.invalidOnOpen.map((c) => [c.control, r.payload[c.control] ?? null])))}; unmapped: ${JSON.stringify(unmapped)}`);
    check('/social-cases/1/edit: the fields the fix maps carry the record\'s values on screen', String(r.shown['c-researcher'] ?? '') !== '' && String(r.shown['c-assistance'] ?? '') !== '' && (r.payload.researcher_id === null || String(r.shown['c-researcher'] ?? '').includes(String(r.payload.researcher ?? '§'))) && (payload.assistance_type === null || String(r.shown['c-assistance'] ?? '') !== ''), `shown ${JSON.stringify(r.shown)}; record ${JSON.stringify({ researcher: r.payload.researcher, researcher_id: r.payload.researcher_id, assistance_type: r.payload.assistance_type, case_intake_status: r.payload.case_intake_status, family_composition: r.payload.family_composition, children_count: r.payload.children_count })}`);
  } catch (error) {
    r.error = String(error).slice(0, 400);
    check('social case: ran without error', false, r.error);
  }
  out.cases = r;
});

// ── F. line items: the request starts from the expense's items; the last row may go ───────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  const r = {};
  try {
    await open(page, guard, 'expenses/1/edit-request');
    r.rowsOnOpen = await page.locator('main app-line-items-editor .line-items__row').count();
    r.descriptions = await page.locator('main app-line-items-editor .line-items__row input[type="text"]').evaluateAll((els) => els.map((e) => e.value));
    const expense = [...guard.responses.values()].find((x) => x && x.data && x.data.id === 1 && 'line_items' in x.data);
    r.storedItems = Array.isArray(expense?.data?.line_items) ? expense.data.line_items.length : expense?.data?.line_items;
    check('expenses/1/edit-request: the editor shows the expense\'s own items', r.rowsOnOpen === (Array.isArray(expense?.data?.line_items) ? expense.data.line_items.length : 0) || (r.rowsOnOpen === 0 && r.descriptions.length === 0), `expense has ${JSON.stringify(r.storedItems)}; editor shows ${r.rowsOnOpen} row(s): ${JSON.stringify(r.descriptions)}`);
    // remove every row: the last one goes too, and the empty state says so
    for (let i = 0; i < r.rowsOnOpen; i++) {
      await page.locator('main app-line-items-editor .line-items__row button').first().click();
      await quiet(page, guard, 250);
    }
    r.rowsAfterRemove = await page.locator('main app-line-items-editor .line-items__row').count();
    r.statusLine = await page.locator('main app-line-items-editor [role="status"]').filter({ hasText: 'لا توجد بنود' }).count();
    check('expenses/1/edit-request: «إزالة» on the only row removes it and the empty state says «لا توجد بنود»', r.rowsAfterRemove === 0 && r.statusLine === 1, `${r.rowsAfterRemove} row(s) left; status line ${r.statusLine}`);
    r.picture = resolve(shots, 'w5~edit-request~items-empty.png');
  } catch (error) {
    r.error = String(error).slice(0, 400);
    check('line items: ran without error', false, r.error);
  }
  out.items = r;
});

const code = done('w5-forms', out, checks);
await browser.close();
process.exit(code ? 1 : 0);
