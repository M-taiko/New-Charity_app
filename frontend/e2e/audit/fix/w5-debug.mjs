import { launch, withPage, quiet } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';
const browser = await launch();
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  page.on('pageerror', (e) => console.log('pageerror>', String(e).slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error') console.log('console.error>', m.text().replace(/\s+/g, ' ').slice(0, 400)); });
  await gotoSettle(page, '/app/procurement/suppliers', guard);
  await quiet(page, guard, 800);
  await page.locator('main app-page-header p-button button').first().click();
  await quiet(page, guard, 900);
  console.log('dialogs', await page.locator('.p-dialog').count(), 'visible', await page.locator('.p-dialog').evaluateAll((els) => els.map((e) => e.getClientRects().length > 0)));
  console.log('controls', await page.evaluate(() => [...document.querySelectorAll('.p-dialog [name], .p-dialog ng-select, .p-dialog p-select, .p-dialog input')].map((e) => `${e.tagName.toLowerCase()} name=${e.getAttribute('name')} cls=${e.className.toString().split(' ').filter((c) => c.startsWith('ng-')).join(',')} visible=${e.getClientRects().length > 0}`)));
  console.log('footer', await page.locator('.p-dialog-footer button').allInnerTexts());
  await page.locator('.p-dialog-footer button').last().click();
  await quiet(page, guard, 1200);
  console.log('after', await page.evaluate(() => ({ errors: [...document.querySelectorAll('.field__error')].map((e) => e.textContent.trim()), toasts: [...document.querySelectorAll('.toast-host__text')].map((e) => e.textContent.trim()), active: document.activeElement?.tagName + '.' + document.activeElement?.className, open: document.querySelectorAll('.p-dialog').length })));
  console.log('writes', guard.writes.map((w) => w.method + ' ' + w.path));
});
await browser.close();
