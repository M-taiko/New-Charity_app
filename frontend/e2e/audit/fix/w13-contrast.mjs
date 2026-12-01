// FIX ROUND / W13 — the rendered contrast of the elements the audit measured. Plain Node, the audit's guard.
//   node e2e/audit/fix/w13-contrast.mjs
// Each check takes the computed colour of the element and of what sits behind it (its own background, or
// the nearest ancestor with one) and computes the WCAG ratio, in light and in dark, at 1280.
import { launch, withPage, quiet, done } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';

const browser = await launch();
const out = { at: new Date().toISOString() };
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail ?? '' });
const open = async (page, guard, route) => { await gotoSettle(page, `/app/${route}`, guard); await quiet(page, guard, 900); };

/** the WCAG ratio of an element's text against what actually sits behind it */
const ratioOf = (page, selector, all = false) => page.evaluate(([selector, all]) => {
  const pick = (el) => getComputedStyle(el).color.match(/[\d.]+/g)?.map(Number).slice(0, 3) ?? null;
  const behind = (el) => {
    // the nearest ancestor background, alpha tints composited over what sits behind THEM
    let node = el;
    const stack = [];
    while (node && node instanceof Element) {
      const bg = getComputedStyle(node).backgroundColor;
      if (bg && bg !== 'rgba(0, 0, 0, 0)') {
        const parts = (bg.match(/[\d.]+/g) ?? []).map(Number);
        if (parts.length >= 4 && parts[3] < 1) stack.push(parts);
        else return [parts[0] ?? 255, parts[1] ?? 255, parts[2] ?? 255];
      }
      node = node.parentElement;
    }
    let base = [255, 255, 255];
    for (const tint of stack.reverse()) {
      base = base.map((channel, i) => channel * (1 - tint[3]) + tint[i] * tint[3]);
    }
    return base;
  };
  const elements = all ? [...document.querySelectorAll(selector)] : [document.querySelector(selector)].filter(Boolean);
  const ratios = [];
  for (const el of elements) {
    const fg = pick(el);
    const bg = behind(el);
    if (!fg || !bg) continue;
    const lum = ([r, g, b]) => {
      const s = ([r, g, b]).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
      return 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
    };
    const l1 = Math.max(lum(fg), lum(bg));
    const l2 = Math.min(lum(fg), lum(bg));
    ratios.push(Number(((l1 + 0.05) / (l2 + 0.05)).toFixed(2)));
  }
  return ratios;
}, [selector, all]);

for (const theme of ['light', 'dark']) {
  // the stat tiles' values (green/warn/danger figures) on the dashboard
  await withPage(browser, theme === 'light' ? 'A' : 'B', {}, async ({ page, guard }) => {
    try {
      await open(page, guard, 'dashboard');
      out[`tiles:${theme}`] = await ratioOf(page, 'main .stat-tile__value', true);
      out[`insights:${theme}`] = await ratioOf(page, 'main .dash-insight__value', true);
      const tiles = (out[`tiles:${theme}`] ?? []).filter((r) => r > 0);
      check(`${theme}: the dashboard's tile figures pass 4.5:1 (was 2.5:1)`, tiles.length > 0 && tiles.every((r) => r >= 4.5), JSON.stringify(out[`tiles:${theme}`]));
      const insights = (out[`insights:${theme}`] ?? []).filter((r) => r > 0);
      if (insights.length > 0) check(`${theme}: the reports' insight values pass 4.5:1`, insights.every((r) => r >= 4.5), JSON.stringify(out[`insights:${theme}`]));
      else check(`${theme}: no insight values on screen today (the reports hold no data)`, true, '');
    } catch (error) {
      check(`${theme}: dashboard ran without error`, false, String(error).slice(0, 200));
    }
  });

  // the stamps (status pills) on the custodies list
  await withPage(browser, theme === 'light' ? 'A' : 'B', {}, async ({ page, guard }) => {
    try {
      await open(page, guard, 'custodies');
      out[`stamps:${theme}`] = await ratioOf(page, 'main .stamp', true);
      const stamps = (out[`stamps:${theme}`] ?? []).filter((r) => r > 0);
      check(`${theme}: every status stamp's text passes 4.5:1`, stamps.length > 0 && stamps.every((r) => r >= 4.5), `${stamps.length} stamps: ${JSON.stringify(out[`stamps:${theme}`])}`);
    } catch (error) {
      check(`${theme}: custodies ran without error`, false, String(error).slice(0, 200));
    }
  });

  // the filled danger delete button in a confirm dialog, and the filled success «الموافقة» if one is on screen
  await withPage(browser, theme === 'light' ? 'A' : 'B', {}, async ({ page, guard }) => {
    try {
      await open(page, guard, 'expenses');
      // open the first row's delete confirm — its footer holds a filled danger button
      const row = page.locator('main .p-datatable-tbody > tr').first();
      if ((await row.count()) === 0) { check(`${theme}: the danger button check is skipped (no expenses today)`, true, ''); return; }
      await page.locator('main .p-datatable-tbody > tr .row-actions__btn').last().click().catch(() => undefined);
      await quiet(page, guard, 800);
      await page.locator('main .p-datatable-tbody > tr .row-actions__btn').first().click().catch(() => undefined);
      await quiet(page, guard, 800);
      const danger = page.locator('.p-dialog .p-button-danger:not(.p-button-text):not(.p-button-outlined)').first();
      if ((await danger.count()) === 0) {
        // fall back to any filled danger button on the page
        out[`danger:${theme}`] = await ratioOf(page, 'main .p-button-danger:not(.p-button-text):not(.p-button-outlined) .p-button-label', true);
      } else {
        out[`danger:${theme}`] = await ratioOf(page, '.p-dialog .p-button-danger:not(.p-button-text):not(.p-button-outlined) .p-button-label', true);
      }
      const ratios = (out[`danger:${theme}`] ?? []).filter((r) => r > 0);
      if (ratios.length > 0) check(`${theme}: a filled danger button's label passes 4.5:1 (was 3.6:1)`, ratios.every((r) => r >= 4.5), JSON.stringify(out[`danger:${theme}`]));
      else check(`${theme}: no filled danger button on screen — skipped`, true, '');
      await page.keyboard.press('Escape');
    } catch (error) {
      check(`${theme}: expenses ran without error`, false, String(error).slice(0, 200));
    }
  });

  // the login page's footer
  await withPage(browser, theme === 'light' ? 'A' : 'B', { signedOut: true }, async ({ page, guard }) => {
    try {
      await page.goto('/app/login', { waitUntil: 'commit' });
      await page.locator('.login__side-version').waitFor({ state: 'visible', timeout: 60_000 });
      out[`loginFooter:${theme}`] = await ratioOf(page, '.login__side-version');
      check(`${theme}: the login footer passes 4.5:1 (was 1.87:1)`, (out[`loginFooter:${theme}`]?.[0] ?? 0) >= 4.5, JSON.stringify(out[`loginFooter:${theme}`]));
    } catch (error) {
      check(`${theme}: login ran without error`, false, String(error).slice(0, 200));
    }
  });
}

const code = done('w13-contrast', out, checks);
await browser.close();
process.exit(code ? 1 : 0);
