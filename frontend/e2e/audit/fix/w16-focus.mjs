// FIX ROUND / W16 — ONE focus indicator for every one-line control, ALWAYS on.
// The audit's F-033/F-035/F-052/F-075/F-076/F-116: a 2px halo in --palette-sand (1.3:1) or
// --dark-4 (1.4:1) that only :focus-visible ever showed — pointer and programmatic focus
// had NOTHING, .p-select:focus could never match, the date-picker trigger had no rule.
//   node e2e/audit/fix/w16-focus.mjs
// Each control is focused by a REAL click (pointer), then programmatically (focus() on
// the inner input); the computed outline/border/shadow is read on the HOST, and the
// outline's contrast against the page surface is computed — must be >= 3:1, in both
// themes. (The first draft dispatched synthetic events, which never focus anything.)
import { launch, withPage, quiet, save, done } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';

const browser = await launch();
const out = { at: new Date().toISOString() };
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail ?? '' });

const readStyle = (page, selector) => page.evaluate((selector) => {
  const el = document.querySelector(selector);
  if (!el) return { missing: selector };
  const cs = getComputedStyle(el);
  // the surface behind the control, for the outline's contrast
  let node = el.parentElement, bg = null;
  while (node && node instanceof Element) {
    const c = getComputedStyle(node).backgroundColor;
    if (c && c !== 'rgba(0, 0, 0, 0)') { bg = c; break; }
    node = node.parentElement;
  }
  const rgb = (raw) => (raw.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  const lum = ([r, g, b]) => {
    const s = [r, g, b].map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
  };
  const fg = rgb(cs.outlineColor);
  const back = bg ? rgb(bg) : [255, 255, 255];
  const ratio = fg.length === 3 ? Number(((Math.max(lum(fg), lum(back)) + 0.05) / (Math.min(lum(fg), lum(back)) + 0.05)).toFixed(2)) : null;
  return {
    outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`,
    offset: cs.outlineOffset,
    border: cs.borderColor,
    shadow: cs.boxShadow === 'none' ? 'none' : cs.boxShadow.slice(0, 40),
    ratio,
  };
}, selector);

const controls = [
  ['input.p-inputtext', 'input.p-inputtext'],
  ['.form-section p-select', '.form-section p-select input, .form-section p-select'],
  ['.form-section p-datepicker', '.form-section p-datepicker input'],
  ['.form-section p-inputnumber', '.form-section p-inputnumber input'],
];

for (const theme of ['light', 'dark']) {
  await withPage(browser, theme === 'light' ? 'A' : 'B', {}, async ({ page, guard }) => {
    await gotoSettle(page, '/app/expenses/new', guard);
    await quiet(page, guard, 2000);
    out[theme] = {};

    for (const [hostSel, focusSel] of controls) {
      const present = await page.evaluate((s) => !!document.querySelector(s), hostSel);
      if (!present) { out[theme][hostSel] = 'not on this form today'; continue; }

      // POINTER focus — a real trusted click
      await page.locator(hostSel).first().click({ force: true }).catch(() => undefined);
      await page.waitForTimeout(350);
      const pointer = await readStyle(page, hostSel);
      out[theme][`${hostSel}:pointer`] = pointer;
      const okP = /solid/.test(pointer.outline ?? '') && (pointer.ratio ?? 0) >= 3 && (pointer.shadow ?? 'none') === 'none';
      check(`${theme}: ${hostSel} shows a >=3:1 outline on POINTER focus`, okP, JSON.stringify(pointer));
      await page.keyboard.press('Escape').catch(() => undefined);

      // PROGRAMMATIC focus — focus() on the element that owns it
      await page.evaluate((s) => { (document.querySelector(s) ?? document.querySelector('body'))?.focus(); }, focusSel);
      await page.waitForTimeout(250);
      const program = await readStyle(page, hostSel);
      out[theme][`${hostSel}:program`] = program;
      const okC = /solid/.test(program.outline ?? '') && (program.ratio ?? 0) >= 3 && (program.shadow ?? 'none') === 'none';
      check(`${theme}: ${hostSel} shows a >=3:1 outline on PROGRAMMATIC focus`, okC, JSON.stringify(program));
      await page.evaluate(() => (document.activeElement instanceof HTMLElement) && document.activeElement.blur());
      await page.locator('h1, .page-header').first().click({ force: true }).catch(() => undefined);
    }

    // F-116: the date-picker trigger in dark must carry dark tokens
    if (theme === 'dark') {
      const dp = await page.evaluate(() => {
        const b = document.querySelector('.p-datepicker-dropdown');
        if (!b) return null;
        const cs = getComputedStyle(b);
        return { bg: cs.backgroundColor, color: cs.color, border: cs.borderColor };
      });
      out.darkDatepicker = dp;
      const dark = dp && !/24[4-9]|25[0-5]|2[3-9][0-9] ?/.test(String(dp.bg)) && /rgb\((1[0-9]|2[0-9]|3[0-9]|4[0-9])/.test(String(dp.bg));
      check('dark: the date-picker trigger carries dark tokens (was the light surface)', !!dark, JSON.stringify(dp));
    }
  });
}

const code = done('w16-focus', out, checks);
await browser.close();
process.exit(code ? 1 : 0);
