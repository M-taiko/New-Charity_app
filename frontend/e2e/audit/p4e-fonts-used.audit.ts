import { test, type Browser } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { OUT, fileSafe, vpByName } from './lib/env';
import { openContext, saveJson } from './lib/runner';
import { gotoSettle } from './lib/states';

/**
 * PASS 4e — which font really painted each label. The browser's own answer through the DevTools protocol
 * (CSS.getPlatformFontsForNode): for the garbled labels (the primary action, the "المزيد" button, the sidebar's
 * active item) and for labels that render correctly (a table cell, a form's Save button) — the platform font
 * name, whether it is a web font, and how many glyphs it painted — next to the computed style.
 *
 *   npx playwright test -c e2e/audit/playwright.config.ts p4e-fonts-used
 * Writes data/verify/fonts-used~<page>.json. Read-only on the page; the guard is on (openContext).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const TARGETS: Record<string, string[]> = {
  custodies: ['main .page-header__actions .p-splitbutton-button .p-button-label', 'main .page-header__actions .p-button-text .p-button-label', '.sidebar__link--active', 'main .p-datatable-thead th', 'main .p-datatable-tbody tr td', 'main .filter-chips__chip', 'main .page-header__title', '.topbar__crumb', '.sidebar__link:not(.sidebar__link--active)'],
  'custodies/new': ['main form button[type="submit"] .p-button-label', 'main form label', 'main .page-header__title'],
  expenses: ['main .page-header__actions a.p-button .p-button-label', 'main .page-header__actions .p-button-soft .p-button-label', 'main .stat-tile__label', 'main .stat-tile__number', 'main .p-datatable-tbody tr td'],
};

for (const [route, selectors] of Object.entries(TARGETS)) {
  test(`fonts that painted the labels on /app/${route}`, async ({ browser }: { browser: Browser }) => {
    mkdirSync(resolve(OUT, 'data/verify'), { recursive: true });
    const out: Any = { route, at: new Date().toISOString(), targets: [] };
    const { page, context, guard } = await openContext(browser, vpByName('A'), { staticFromDisk: true });
    try {
      await gotoSettle(page, `/app/${route}`, guard);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1500);
      const client = await context.newCDPSession(page);
      await client.send('DOM.enable');
      await client.send('CSS.enable');
      const { root } = await client.send('DOM.getDocument', { depth: -1 });
      for (const selector of selectors) {
        const { nodeId } = await client.send('DOM.querySelector', { nodeId: root.nodeId, selector });
        if (!nodeId) { out.targets.push({ selector, found: false }); continue; }
        let fonts: unknown = null;
        try { fonts = (await client.send('CSS.getPlatformFontsForNode', { nodeId })).fonts; } catch (error) { fonts = `not answered: ${String(error).slice(0, 120)}`; }
        const computed = await page.evaluate((sel: string) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const s = getComputedStyle(el);
          // the nearest text node's box, and how wide the browser says the text is
          const range = document.createRange();
          range.selectNodeContents(el);
          const rects = [...range.getClientRects()];
          const canvas = document.createElement('canvas').getContext('2d');
          canvas.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
          return {
            text: (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40),
            font: `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`,
            sizeAdjust: s.fontSize, lineHeight: s.lineHeight, letterSpacing: s.letterSpacing, textRendering: s.textRendering, fontKerning: s.fontKerning, fontVariantLigatures: s.fontVariantLigatures, fontFeatureSettings: s.fontFeatureSettings, fontVariationSettings: s.fontVariationSettings, fontOpticalSizing: s.fontOpticalSizing, textShadow: s.textShadow, webkitTextStroke: (s as Any).webkitTextStrokeWidth, webkitFontSmoothing: (s as Any).webkitFontSmoothing, transform: s.transform, zoom: s.zoom, filter: s.filter, opacity: s.opacity, mixBlendMode: s.mixBlendMode, isolation: s.isolation, contain: s.contain, willChange: s.willChange, position: s.position, overflow: s.overflow, whiteSpace: s.whiteSpace, direction: s.direction, unicodeBidi: s.unicodeBidi,
            textRects: rects.length, textW: rects.length ? Math.round(rects.reduce((a, b) => a + b.width, 0) * 100) / 100 : null, textH: rects.length ? Math.round(rects[0].height * 100) / 100 : null,
            measuredW: Math.round(canvas.measureText(el.textContent ?? '').width * 100) / 100,
            elW: Math.round(el.getBoundingClientRect().width * 100) / 100, elH: Math.round(el.getBoundingClientRect().height * 100) / 100,
            facesLoaded: [...document.fonts].filter((f) => (f as FontFace).status === 'loaded').map((f) => `${(f as FontFace).family}/${(f as FontFace).weight}`).filter((v, i, a) => a.indexOf(v) === i),
            check: [`${s.fontWeight} 14px ${s.fontFamily.split(',')[0]}`, `400 14px ${s.fontFamily.split(',')[0]}`, `600 14px ${s.fontFamily.split(',')[0]}`].map((f) => `${f} → ${document.fonts.check(f)}`),
          };
        }, selector);
        out.targets.push({ selector, found: true, paintedWith: fonts, computed });
      }
    } catch (error) {
      out.error = String(error).slice(0, 400);
    } finally {
      guard.finalize();
      saveJson(resolve(OUT, `data/verify/fonts-used~${fileSafe(route)}.json`), out);
      await context.close().catch(() => undefined);
    }
  });
}
