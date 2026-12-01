import { test, chromium, type Browser } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { OUT, vpByName } from './lib/env';
import { ensureSession, saveJson } from './lib/runner';
import { gotoSettle } from './lib/states';
import { installGuard } from './lib/guard';

/**
 * PASS 4f — the same page in a VISIBLE browser window (headed Edge), to tell an app defect from a
 * headless-only rendering artefact. The primary action's label is drawn with its letters on top of each other
 * in every headless capture at 100% scale; here the same button is captured from a real window, twice
 * (after 2 s and after 6 s), next to the page header's title and a table cell.
 *
 *   npx playwright test -c e2e/audit/playwright.config.ts p4f-headed
 * Writes shots/verify/headed~<page>~<n>.png and data/verify/headed~<page>.json. The guard is on; a window opens for a few seconds.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

test('the primary action label in a visible browser window', async ({ browser }: { browser: Browser }) => {
  mkdirSync(resolve(OUT, 'data/verify'), { recursive: true });
  mkdirSync(resolve(OUT, 'shots/verify'), { recursive: true });
  const out: Any = { at: new Date().toISOString(), pages: [] };
  const state = await ensureSession(browser);
  const headed = await chromium.launch({ channel: 'msedge', headless: false, args: ['--window-position=40,40'] });
  try {
    for (const route of ['custodies', 'expenses']) {
      const vp = vpByName('A');
      const context = await headed.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, locale: 'ar-EG', storageState: state, serviceWorkers: 'block' });
      const page = await context.newPage();
      const guard = await installGuard(page);
      try {
        await gotoSettle(page, `/app/${route}`, guard);
        await page.evaluate(() => document.fonts.ready);
        const row: Any = { route, captures: [] };
        for (const [i, wait] of [2000, 4000].entries()) {
          await page.waitForTimeout(wait);
          const clip = (await page.evaluate(() => { const main = document.querySelector('main'); const b = main.getBoundingClientRect(); return { x: 0, y: Math.max(0, b.top - 4), width: Math.min(innerWidth, 420), height: 150 }; })) as Any;
          const rel = `e2e/screenshots/ui-audit/shots/verify/headed~${route.replace(/\//g, '~')}~${i + 1}.png`;
          await page.screenshot({ path: resolve(OUT, `shots/verify/headed~${route.replace(/\//g, '~')}~${i + 1}.png`), clip });
          row.captures.push({ afterMs: wait, clip: rel, dpr: await page.evaluate(() => devicePixelRatio) });
        }
        out.pages.push(row);
      } catch (error) {
        out.pages.push({ route, error: String(error).slice(0, 300) });
      } finally {
        guard.finalize();
        await context.close().catch(() => undefined);
      }
    }
  } finally {
    await headed.close().catch(() => undefined);
    saveJson(resolve(OUT, 'data/verify/headed.json'), out);
  }
});
