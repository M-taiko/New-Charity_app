// FIX ROUND / W8 — focus after dialogs and menus, the row menu inside the window (F-061, F-062, F-063,
// F-046, F-049, F-095). Plain Node, the audit's guard.
//   node e2e/audit/fix/w8-focus.mjs
// Done when (the plan): on the 17 pages, each of the three close ways puts focus back on the opener;
// the directions row menu in the last row opens inside the window.
import { launch, withPage, quiet, done } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';

const browser = await launch();
const out = { at: new Date().toISOString(), pages: [], split: {}, palette: {}, rowMenu: {}, quickView: {} };
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail ?? '' });
const open = async (page, guard, route, vp = 'A') => { await gotoSettle(page, `/app/${route}`, guard); await quiet(page, guard, 900); };
const describe = (el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} "${(el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40)}"`;
const dialogsOpen = (page) => page.locator('.p-dialog').evaluateAll((els) => els.filter((e) => e.getClientRects().length > 0).length);
const focusIs = (page, handle) => page.evaluate(([el]) => { const a = document.activeElement; return (a === el || el.contains(a)) ? 'opener' : (a ? `${a.tagName.toLowerCase()}"${(a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30)}"` : 'none'); }, [handle]);

const PAGES = ['custodies/tracking', 'expenses', 'expenses/mine', 'expenses/1', 'directions', 'social-cases/1', 'hr/attendance', 'hr/kpi', 'hr/salaries', 'procurement/purchase', 'procurement/purchase/1', 'procurement/maintenance', 'procurement/maintenance/1', 'procurement/suppliers', 'tasks/1', 'chat', 'broadcasts'];

async function onePage(route, vp = 'A') {
  return withPage(browser, vp, {}, async ({ page, guard }) => {
    const r = { route, vp, openers: [] };
    try {
      await open(page, guard, route, vp);
      // every button in main that is no submit and opens a dialog: candidates in document order
      const candidates = page.locator('main button:not([type="submit"]):not([disabled])');
      const n = Math.min(await candidates.count(), 80);
      const tried = new Set();
      for (let i = 0; i < n && r.openers.length < 4; i++) {
        const button = candidates.nth(i);
        if (!(await button.isVisible())) continue;
        const key = await button.evaluate((el) => `${el.getAttribute('aria-label') ?? ''}|${(el.textContent || '').trim()}|${el.className}`);
        if (tried.has(key)) continue;
        tried.add(key);
        const before = await dialogsOpen(page);
        await button.scrollIntoViewIfNeeded();
        await button.click({ timeout: 5000 }).catch(() => undefined);
        await quiet(page, guard, 900);
        if (page.url().replace(/^https?:\/\/[^/]+/, '') !== `/app/${route}`) { r.leftTo = page.url(); break; }
        const after = await dialogsOpen(page);
        if (after <= before) {
          // a menu or nothing: close whatever opened and go on
          await page.keyboard.press('Escape');
          await quiet(page, guard, 300);
          continue;
        }
        const opener = await button.elementHandle();
        const o = { index: i, label: key.split('|')[0] || key.split('|')[1].slice(0, 30), header: await page.locator('.p-dialog').last().locator('.p-dialog-title, .p-dialog-header span').first().innerText().catch(() => ''), closeName: await page.locator('.p-dialog').last().locator('.p-dialog-header button').first().getAttribute('aria-label').catch(() => null), ways: [] };
        for (const way of ['escape', 'closeButton', 'outsideClick']) {
          if ((await dialogsOpen(page)) === 0) {
            await opener.focus();
            await opener.click();
            await quiet(page, guard, 900);
          }
          const dialog = page.locator('.p-dialog').last();
          if (way === 'escape') await page.keyboard.press('Escape');
          else if (way === 'closeButton') await dialog.locator('.p-dialog-header button').first().click();
          else await page.locator('.p-dialog-mask').last().click({ position: { x: 4, y: 4 } });
          await quiet(page, guard, 1300);
          const still = await dialogsOpen(page);
          const focus = await focusIs(page, opener);
          o.ways.push({ way, closed: still === 0, focus });
          check(`${route}${vp === 'A' ? '' : ' ' + vp}: dialog "${o.header}" (from ${o.label}) closed by ${way} → focus back on the opener`, still === 0 && focus === 'opener', `closed ${still === 0}; focus ${focus}`);
        }
        r.openers.push(o);
      }
      if (r.openers.length === 0) check(`${route}${vp === 'A' ? '' : ' ' + vp}: no dialog opens from a button on this page — nothing to measure`, true, tried.size ? '' : '');
    } catch (error) {
      r.error = String(error).slice(0, 400);
      check(`${route}${vp === 'A' ? '' : ' ' + vp}: ran without error`, false, r.error);
    }
    return r;
  });
}
for (let i = 0; i < PAGES.length; i += 3) {
  out.pages.push(...(await Promise.all(PAGES.slice(i, i + 3).map((p) => onePage(p)))));
}

// ── the split button: its arrow is named, and has the focus back when the menu closes (F-046 / F-049) ──
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  try {
    await open(page, guard, 'custodies');
    const arrow = page.locator('button.p-splitbutton-dropdown').first();
    out.split.name = await arrow.getAttribute('aria-label');
    await arrow.focus();
    await arrow.click();
    await quiet(page, guard, 700);
    out.split.open = await page.locator('.p-tieredmenu, .p-tieredmenu-overlay').filter({ hasText: /.+/ }).count();
    out.split.items = await page.locator('.p-tieredmenu .p-menuitem-link, .p-tieredmenu li[role="menuitem"]').allInnerTexts();
    await page.keyboard.press('Escape');
    await quiet(page, guard, 900);
    out.split.focusAfter = await page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName.toLowerCase()}.${[...a.classList].filter((c) => c.includes('dropdown') || c.includes('split')).join('.')} "${a.getAttribute('aria-label') ?? ''}"` : 'none'; });
    out.split.closed = await page.locator('.p-tieredmenu').count();
    check('split button: the arrow has an accessible name (Arabic)', !!out.split.name && /[\u0600-\u06FF]/.test(out.split.name), out.split.name ?? 'no aria-label');
    check('split button: Escape closes the menu and the focus is back on the arrow', out.split.closed === 0 && out.split.focusAfter.includes('dropdown'), `closed ${out.split.closed === 0}; focus ${out.split.focusAfter}`);
    await arrow.click();
    await quiet(page, guard, 600);
    await page.mouse.click(400, 90);
    await quiet(page, guard, 900);
    out.split.focusAfterOutside = await page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName.toLowerCase()}"${a.getAttribute('aria-label') ?? ''}"` : 'none'; });
    check('split button: an outside click closes the menu and the focus is back on the arrow', (await page.locator('.p-tieredmenu').count()) === 0 && out.split.focusAfterOutside.includes('توسيع'), `focus ${out.split.focusAfterOutside}`);
  } catch (error) {
    out.splitError = String(error).slice(0, 400);
    check('split button: ran without error', false, out.splitError);
  }
});

// ── the command palette and the quick view: the same, through the one directive ─────────────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  try {
    await open(page, guard, 'custodies');
    // the top bar's search button is what opens the palette
    const trigger = page.locator('button.topbar__search').first();
    await trigger.focus();
    out.palette.opener = await page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName.toLowerCase()}.${[...a.classList].join('.')} "${(a.getAttribute('aria-label') ?? '').slice(0, 40)}"` : 'none'; });
    await trigger.click();
    await quiet(page, guard, 900);
    out.palette.open = await dialogsOpen(page);
    out.palette.closeName = await page.locator('.p-dialog-header button').first().getAttribute('aria-label').catch(() => null);
    out.palette.trigger = 'button.topbar__search';
    await page.keyboard.press('Escape');
    await quiet(page, guard, 1300);
    out.palette.focusAfter = await page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName.toLowerCase()}.${[...a.classList].join('.')} "${(a.getAttribute('aria-label') ?? '').slice(0, 40)}"` : 'none'; });
    check('command palette: Escape closes it and the focus is back on the search trigger that opened it', out.palette.open > 0 && (await dialogsOpen(page)) === 0 && out.palette.focusAfter === out.palette.opener && out.palette.opener !== 'none', `opener ${out.palette.opener}; after ${out.palette.focusAfter}`);
    check('command palette: its close button is named in Arabic', !!out.palette.closeName && /[\u0600-\u06FF]/.test(out.palette.closeName), out.palette.closeName ?? 'no aria-label');
  } catch (error) {
    out.paletteError = String(error).slice(0, 400);
    check('command palette: ran without error', false, out.paletteError);
  }
});
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  try {
    await open(page, guard, 'custodies');
    const row = page.locator('main .p-datatable-tbody > tr').first();
    await row.focus();
    await row.locator('td.ledger-table__cell-num').first().click({ position: { x: 20, y: 12 } });
    await quiet(page, guard, 1200);
    out.quickView.open = await dialogsOpen(page);
    await page.keyboard.press('Escape');
    await quiet(page, guard, 1300);
    out.quickView.focusAfter = await page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName.toLowerCase()}${a.getAttribute('aria-haspopup') ? '[row]' : ''}` : 'none'; });
    check('quick view: Escape closes the drawer and the row has the focus back', out.quickView.open > 0 && (await dialogsOpen(page)) === 0 && out.quickView.focusAfter.includes('[row]'), `focus ${out.quickView.focusAfter}`);
  } catch (error) {
    out.quickViewError = String(error).slice(0, 400);
    check('quick view: ran without error', false, out.quickViewError);
  }
});

// ── the row menu of the last row: inside the window, closes by Escape, focus back (F-095) ────────────────
for (const vp of ['A', 'E']) {
  await withPage(browser, vp, {}, async ({ page, guard }) => {
    const r = { vp };
    try {
      await open(page, guard, 'directions', vp);
      const lastRow = page.locator('main .p-datatable-tbody > tr').last();
      const button = lastRow.locator('button[aria-label]').last();
      await button.scrollIntoViewIfNeeded();
      await quiet(page, guard, 300);
      await button.focus();
      await button.click();
      await quiet(page, guard, 700);
      const menu = page.locator('.p-menu-overlay').last();
      r.visible = await menu.isVisible().catch(() => false);
      r.box = await menu.boundingBox();
      r.viewport = page.viewportSize();
      r.under = await page.evaluate(() => document.querySelectorAll('.p-menu-overlay').length > 0 && !document.querySelector('main .row-actions-menu__panel'));
      r.items = await menu.locator('li[role="menuitem"], .p-menuitem').allInnerTexts();
      const inside = r.box !== null && r.box.x >= 0 && r.box.y >= 0 && r.box.x + r.box.width <= r.viewport.width + 0.5 && r.box.y + r.box.height <= r.viewport.height + 0.5;
      check(`directions ${vp}: the last row's «⋯» menu opens inside the window (under <body>, not in the cell)`, r.visible && inside && r.under, `menu ${JSON.stringify(r.box)} in ${JSON.stringify(r.viewport)}; items ${JSON.stringify(r.items)}`);
      await page.keyboard.press('Escape');
      await quiet(page, guard, 900);
      r.focusAfter = await page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName.toLowerCase()}"${(a.getAttribute('aria-label') ?? '').slice(0, 30)}"` : 'none'; });
      r.expanded = await button.getAttribute('aria-expanded');
      check(`directions ${vp}: Escape closes it, the focus is back on «⋯», aria-expanded is false`, (await page.locator('.p-menu-overlay').count()) === 0 && r.focusAfter.includes('الإجراءات') && r.expanded === 'false', `focus ${r.focusAfter}; aria-expanded ${r.expanded}`);
    } catch (error) {
      r.error = String(error).slice(0, 400);
      check(`directions ${vp}: ran without error`, false, r.error);
    }
    out.rowMenu[vp] = r;
  });
}

const code = done('w8-focus', out, checks);
await browser.close();
process.exit(code ? 1 : 0);
