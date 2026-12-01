import { test, type Browser } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { BASE, OUT, PAGES, fileSafe, vpByName } from './lib/env';
import { openContext, saveJson, ensureSession } from './lib/runner';
import { gotoSettle } from './lib/states';
import { installGuard } from './lib/guard';

/**
 * PASS 4b — the primary action's label, measured on every page.
 *
 * Seen by eye on the whole-page screenshots: the dark primary button at the start end of the page
 * header draws its label with the words on top of each other (/app/custodies, /app/expenses) or with a
 * word missing ("my custodies"). Pass 1's rules did not catch it, so it is measured directly:
 * for every button / link in the page header's actions — the button's box, the label's box, the box
 * the text itself occupies (the union of its line rects), how many lines it is broken into, whether
 * the icon sits on the text, the text styles, running animations.
 *
 *   AUDIT_VPS=A,E  AUDIT_CLOSEUPS=1   npx playwright test -c e2e/audit/playwright.config.ts p4b-closeup
 *
 * Writes data/verify/primary-action~<vp>.json (saved after every page, so an interruption loses nothing)
 * and, with AUDIT_CLOSEUPS=1, a 4× close-up of the primary action → shots/closeup/<page>~<vp>.png.
 * The guard is on every context: nothing but reads reaches the server.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

/** runs in the page */
function measureHeaderActions(): unknown {
  const r = (x: Element | Range): Record<string, number> => { const b = x.getBoundingClientRect(); return { x: Math.round(b.x * 100) / 100, y: Math.round(b.y * 100) / 100, w: Math.round(b.width * 100) / 100, h: Math.round(b.height * 100) / 100, right: Math.round(b.right * 100) / 100, bottom: Math.round(b.bottom * 100) / 100 }; };
  const shown = (el: Element): boolean => { const b = el.getBoundingClientRect(); const s = getComputedStyle(el); return b.width > 1 && b.height > 1 && s.visibility === 'visible' && s.display !== 'none'; };
  const headers = [...document.querySelectorAll('main .page-header, main app-page-header')];
  const actions = [...document.querySelectorAll('main .page-header__actions .p-button, main .page-header__actions a, main .page-header__actions button, main app-page-header .p-button, main app-page-header a, main app-page-header button')].filter((el) => shown(el) && !(el.parentElement && el.parentElement.closest('.p-button')) && !el.closest('.p-splitbutton')?.matches('.p-button'));
  const out: Any[] = [];
  for (const el of actions) {
    const cs = getComputedStyle(el);
    const label = el.querySelector('.p-button-label');
    const target = label ?? el;
    const range = document.createRange();
    range.selectNodeContents(target);
    // the lines the text is broken into, as plain numbers (DOMRect is not an Element)
    const rects = [...range.getClientRects()].map((b) => ({ x: Math.round(b.x * 100) / 100, y: Math.round(b.y * 100) / 100, w: Math.round(b.width * 100) / 100, h: Math.round(b.height * 100) / 100, right: Math.round(b.right * 100) / 100, bottom: Math.round(b.bottom * 100) / 100 }));
    let union: Any = null;
    for (const b of rects) union = union ? { x: Math.min(union.x, b.x), y: Math.min(union.y, b.y), right: Math.max(union.right, b.right), bottom: Math.max(union.bottom, b.bottom) } : { ...b };
    if (union) { union.w = Math.round((union.right - union.x) * 100) / 100; union.h = Math.round((union.bottom - union.y) * 100) / 100; }
    const tops = [...new Set(rects.map((b) => Math.round(b.y)))];
    const csL = getComputedStyle(target);
    const icon = el.querySelector('.p-button-icon, svg, i');
    const iconBox = icon ? r(icon) : null;
    const intersects = union && iconBox ? !(iconBox.x >= union.right || iconBox.right <= union.x || iconBox.y >= union.bottom || iconBox.bottom <= union.y) : null;
    out.push({
      text: (target.textContent ?? '').replace(/\s+/g, ' ').trim(),
      el: `${el.tagName.toLowerCase()}.${[...el.classList].filter((c) => /^p-(split|button|link)/.test(c)).join('.')}`,
      role: el.getAttribute('role'),
      ariaLabel: el.getAttribute('aria-label'),
      button: r(el),
      label: label ? r(label) : null,
      textLines: tops.length,
      textRects: rects.length,
      text: union,
      bg: cs.backgroundColor,
      styles: { font: csL.fontFamily.slice(0, 40), size: csL.fontSize, weight: csL.fontWeight, letterSpacing: csL.letterSpacing, wordSpacing: csL.wordSpacing, transform: csL.transform, whiteSpace: csL.whiteSpace, lineHeight: csL.lineHeight, display: csL.display, overflow: csL.overflow, textOverflow: csL.textOverflow, direction: csL.direction, scrollW: (target as HTMLElement).scrollWidth, clientW: (target as HTMLElement).clientWidth, buttonScrollW: el.scrollWidth, buttonClientW: el.clientWidth },
      icon: iconBox,
      iconOnText: intersects,
      animations: el.getAnimations({ subtree: true }).map((a) => `${(a as CSSAnimation).animationName ?? a.id} ${a.playState}`),
      split: !!el.closest('.p-splitbutton'),
    });
  }
  const main = document.querySelector('main');
  return { vw: innerWidth, vh: innerHeight, mainTop: main ? Math.round(main.getBoundingClientRect().top) : null, headers: headers.length, actions: out };
}

const CLOSEUPS = new Set((process.env.AUDIT_CLOSEUPS === '1' ? PAGES.map((p) => p.route) : []).filter(Boolean));

test.describe('pass 4b — the primary action label', () => {
  for (const name of (process.env.AUDIT_VPS ?? 'A,E').split(',')) {
    test(`primary action on every page · ${name}`, async ({ browser }: { browser: Browser }) => {
      const vp = vpByName(name);
      const routes = (process.env.AUDIT_ROUTES ? process.env.AUDIT_ROUTES.split(',') : PAGES.map((p) => p.route)).filter(Boolean);
      mkdirSync(resolve(OUT, 'data/verify'), { recursive: true });
      const file = resolve(OUT, `data/verify/primary-action~${name}.json`);
      const results: Any[] = [];
      const save = (): void => saveJson(file, { at: new Date().toISOString(), vp: name, pages: results });
      let hiRes: Any = null;
      for (const route of routes) {
        const { page, context, guard } = await openContext(browser, vp, { staticFromDisk: true });
        const row: Any = { route };
        let closed = false;
        try {
          await gotoSettle(page, `/app/${route}`, guard);
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(1200);
          row.measure = await page.evaluate(measureHeaderActions);
          // the same measurement again two seconds later: a label that changes is an animation, one that does not is a layout defect
          await page.waitForTimeout(2000);
          row.again = await page.evaluate(measureHeaderActions);
          row.stable = JSON.stringify(row.measure?.actions?.map((a: Any) => [a.text, a.textLines, a.text?.w, a.label?.w, a.button?.w])) === JSON.stringify(row.again?.actions?.map((a: Any) => [a.text, a.textLines, a.text?.w, a.label?.w, a.button?.w]));
          if (CLOSEUPS.has(route) && row.measure?.actions?.length) {
            // a fresh context at 4× for a close-up that can be read
            await context.close().catch(() => undefined);
            closed = true;
            if (!hiRes) {
              const state = await ensureSession(browser);
              const hi = await browser.newContext({ baseURL: BASE, locale: 'ar-EG', timezoneId: 'Africa/Cairo', storageState: state, viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 4, colorScheme: vp.theme, reducedMotion: 'no-preference', serviceWorkers: 'block' });
              const hp = await hi.newPage();
              const g = await installGuard(hp);
              hiRes = { context: hi, page: hp, guard: g };
            }
            await gotoSettle(hiRes.page, `/app/${route}`, hiRes.guard);
            await hiRes.page.evaluate(() => document.fonts.ready);
            await hiRes.page.waitForTimeout(1500);
            const boxes = (row.measure.actions as Any[]).map((a) => a.button);
            const left = Math.max(0, Math.min(...boxes.map((b) => b.x)) - 16);
            const right = Math.min(vp.width, Math.max(...boxes.map((b) => b.right)) + 16);
            const top = Math.max(0, Math.min(...boxes.map((b) => b.y)) - 16);
            const bottom = Math.min(vp.height, Math.max(...boxes.map((b) => b.bottom)) + 16);
            mkdirSync(resolve(OUT, 'shots/closeup'), { recursive: true });
            const png = `e2e/screenshots/ui-audit/shots/closeup/${fileSafe(route)}~${name}.png`;
            await hiRes.page.screenshot({ path: resolve(OUT, `shots/closeup/${fileSafe(route)}~${name}.png`), clip: { x: left, y: top, width: Math.max(8, right - left), height: Math.max(8, bottom - top) } }).catch(() => undefined);
            row.closeup = png;
          }
        } catch (error) {
          row.error = String(error).slice(0, 240);
        } finally {
          guard.finalize();
          if (!closed) await context.close().catch(() => undefined);
        }
        results.push(row);
        save();
      }
      if (hiRes) { hiRes.guard.finalize(); await hiRes.context.close().catch(() => undefined); }
      save();
    });
  }
});
