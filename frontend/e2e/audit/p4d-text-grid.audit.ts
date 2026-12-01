import { test, type Browser } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { BASE, OUT, vpByName } from './lib/env';
import { openContext, saveJson, ensureSession } from './lib/runner';
import { gotoSettle } from './lib/states';
import { installGuard } from './lib/guard';

/**
 * PASS 4d — a controlled grid of Arabic text samples, to pin down what makes light-on-dark text garbled at 100% scale.
 *
 * On an empty page inside the audit's own browser context (scale 1) the same Arabic words are drawn with
 * every combination of: text colour (dark on light / white on dark), weight (400 / 500 / 600 / 700), font
 * (the app's IBM Plex Sans Arabic file / Segoe UI / Tahoma / Cairo if the system has it) and size (12 / 14 / 16 px).
 * The same grid is taken at scale 2 and at scale 4, and once more at scale 1 with the page's background forced opaque.
 *
 *   npx playwright test -c e2e/audit/playwright.config.ts p4d-text-grid
 * Writes shots/verify/text-grid~<scale>x.png and data/verify/text-grid.json. No request but the fonts (GET) is made.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const WORDS = ['إنشاء عهدة لمستخدم', 'طلب عهدة جديدة', 'مصروف سريع', 'حفظ التغييرات', 'إرسال الطلب', '0123456789 custody'];

test('Arabic text grid at 1×, 2×, 4×', async ({ browser }: { browser: Browser }) => {
  mkdirSync(resolve(OUT, 'data/verify'), { recursive: true });
  mkdirSync(resolve(OUT, 'shots/verify'), { recursive: true });
  const out: Any = { at: new Date().toISOString(), scales: [] };
  // the app's font files, read from the app's own style sheets on a page that is already open
  const first = await openContext(browser, vpByName('A'), { staticFromDisk: true });
  let fonts: Any = {};
  try {
    await gotoSettle(first.page, '/app/custodies', first.guard);
    fonts = (await first.page.evaluate(() => {
      const found: Record<string, string> = {};
      for (const sheet of [...document.styleSheets]) {
        let rules: CSSRule[] = [];
        try { rules = [...sheet.cssRules]; } catch { continue; }
        for (const rule of rules) {
          if (!(rule instanceof CSSFontFaceRule)) continue;
          const m = /url\(["']?([^"')]+)["']?\)/.exec(rule.style.src ?? '');
          if (!m) continue;
          const key = `${rule.style.fontFamily.replace(/["']/g, '')}-${rule.style.fontWeight || '400'}`;
          if (!found[key]) found[key] = new URL(m[1], sheet.href ?? location.href).href;
        }
      }
      return found;
    })) as Any;
  } finally { first.guard.finalize(); await first.context.close().catch(() => undefined); }
  out.fonts = fonts;
  const plex = Object.keys(fonts).find((k) => /IBM Plex Sans Arabic/i.test(k));
  const faces = Object.entries(fonts).map(([k, v]) => `@font-face { font-family: "F-${k}"; src: url("${v}") format("woff2"); font-weight: ${k.split('-').pop() || 400}; }`).join('\n');
  for (const dpr of [1, 2, 4]) {
    const state = await ensureSession(browser);
    const context = await browser.newContext({ baseURL: BASE, locale: 'ar-EG', timezoneId: 'Africa/Cairo', storageState: state, viewport: { width: 1280, height: 1500 }, deviceScaleFactor: dpr, colorScheme: 'light', serviceWorkers: 'block' });
    const page = await context.newPage();
    const guard = await installGuard(page);
    try {
      const fams = [plex ? `"F-${plex}", "IBM Plex Sans Arabic"` : 'Tahoma', '"Segoe UI"', 'Tahoma', 'Cairo, Tahoma'];
      const famNames = [plex ? 'IBM Plex (app file)' : 'Tahoma', 'Segoe UI', 'Tahoma', 'Cairo (system)'];
      let grid = '';
      fams.forEach((fam, fi) => { for (const size of [12, 14, 16]) {
        grid += `<h3>${famNames[fi]} · ${size}px · the words, left to right: ${WORDS.map((w, i) => `W${i + 1}`).join(' ')}</h3><div class="grid">`;
        for (const theme of ['light', 'dark']) for (const weight of [400, 500, 600, 700]) for (const w of WORDS) grid += `<span class="cell ${theme}" data-f="${fi}" data-s="${size}" data-w="${weight}" data-t="${theme}" style="font-family:${fam.replaceAll('"', '&quot;')};font-weight:${weight};font-size:${size}px">${w}</span>`;
        grid += '</div>';
      } });
      const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>ui-audit text grid</title><style>
${faces}
body { margin: 0; padding: 12px; background: #f4f3f1; direction: rtl; font-family: Tahoma; }
h3 { font: 600 13px Tahoma; color: #333; margin: 14px 0 6px; direction: ltr; text-align: left; }
.grid { display: grid; grid-template-columns: repeat(6, auto); gap: 6px 10px; align-items: center; }
.cell { padding: 6px 10px; border-radius: 8px; white-space: nowrap; }
.light { background: #fff; color: #1c1917; border: 1px solid #e7e5e4; }
.dark { background: rgb(92,64,51); color: #fff; }
</style></head><body><p style="direction:ltr;text-align:left;font:12px Tahoma;color:#666">each block of 4 rows = weights 400, 500, 600, 700; rows alternate dark-on-light, white-on-dark</p>${grid}</body></html>`;
      // the grid is served to the page from the test side, under the app's own origin, so that the app's font files
      // load same-origin (a font from another origin would be refused); the request never reaches the guard or the server
      await page.route(`${BASE}/__ui_audit_text_grid`, (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }));
      await page.goto(`${BASE}/__ui_audit_text_grid`, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1200);
      const rel = `e2e/screenshots/ui-audit/shots/verify/text-grid~${dpr}x.png`;
      await page.screenshot({ path: resolve(OUT, `shots/verify/text-grid~${dpr}x.png`), fullPage: true });
      out.scales.push({ dpr, clip: rel, fontStatus: await page.evaluate(() => [...document.fonts].map((f) => `${(f as FontFace).family} ${(f as FontFace).weight} ${(f as FontFace).status}`)), height: await page.evaluate(() => document.documentElement.scrollHeight) });
    } catch (error) {
      out[`error${dpr}x`] = String(error).slice(0, 300);
    } finally { guard.finalize(); await context.close().catch(() => undefined); }
  }
  saveJson(resolve(OUT, 'data/verify/text-grid.json'), out);
});
