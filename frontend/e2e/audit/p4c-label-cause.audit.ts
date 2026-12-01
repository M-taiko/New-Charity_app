import { test, type Browser } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { OUT, fileSafe, vpByName } from './lib/env';
import { openContext, saveJson } from './lib/runner';
import { gotoSettle } from './lib/states';

/**
 * PASS 4c — why the primary action's label is drawn with its letters on top of each other at 100% scale.
 *
 * Measured so far (p2b-verify "label"): the label's layout box is right at every scale (its width equals what
 * the font measures for the text), the same font, weight and size are computed at 1×, 2× and 4×, and yet the
 * painted label is garbled at 1× and clean at 2× / 4×. This spec separates "the font" from "the element":
 *
 *  1. the exact characters of the label (to see an invisible one),
 *  2. a strip of the same words painted in each candidate font / weight next to the real button, at 1×,
 *  3. the real label with one property changed at a time (weight 400, family Cairo, family Segoe UI,
 *     white-space nowrap, font-synthesis none) — a clip after each change,
 *  4. the same words on an empty page with the app's font file loaded from the app — is the file itself wrong?
 *
 *   AUDIT_ROUTES=custodies  npx playwright test -c e2e/audit/playwright.config.ts p4c-label-cause
 * Writes data/verify/label-cause~<page>.json and shots/verify/<page>~cause~*.png. The guard is on (openContext).
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

for (const route of (process.env.AUDIT_ROUTES ?? 'custodies,custodies/mine').split(',').filter(Boolean)) {
  test(`why the label is garbled on /app/${route}`, async ({ browser }: { browser: Browser }) => {
    mkdirSync(resolve(OUT, 'data/verify'), { recursive: true });
    mkdirSync(resolve(OUT, 'shots/verify'), { recursive: true });
    const out: Any = { route, at: new Date().toISOString(), steps: [] };
    const { page, context, guard } = await openContext(browser, vpByName('A'), { staticFromDisk: true });
    const clipOf = async (name: string, selector: string): Promise<string | null> => {
      const box = (await page.evaluate((sel: string) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.max(0, b.x - 10), y: Math.max(0, b.y - 10), width: b.width + 20, height: b.height + 20 }; }, selector)) as Any;
      if (!box) return null;
      const rel = `e2e/screenshots/ui-audit/shots/verify/${fileSafe(route)}~cause~${name}.png`;
      await page.screenshot({ path: resolve(OUT, `shots/verify/${fileSafe(route)}~cause~${name}.png`), clip: { x: box.x, y: box.y, width: Math.min(box.width, 1280 - box.x), height: box.height } }).catch(() => undefined);
      return rel;
    };
    try {
      await gotoSettle(page, `/app/${route}`, guard);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(1500);
      const SEL = 'main .page-header__actions .p-button:not(.p-button-text), main app-page-header .p-button:not(.p-button-text)';
      // 1. the exact characters
      out.label = (await page.evaluate((sel: string) => {
        const el = document.querySelector(sel);
        const label = el?.querySelector('.p-button-label') ?? el;
        const text = label?.textContent ?? '';
        const codes = [...text].map((c) => `${c} U+${c.codePointAt(0)?.toString(16).toUpperCase().padStart(4, '0')}`);
        const s = getComputedStyle(label);
        const canvas = document.createElement('canvas').getContext('2d');
        canvas.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        const perChar = [...text].map((c) => Math.round(canvas.measureText(c).width * 100) / 100);
        return { text, codes, width: canvas.measureText(text).width, perChar, font: `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`, labelBox: label.getBoundingClientRect().width, styleSources: [...document.styleSheets].length, fontFaces: [...document.fonts].map((f) => `${(f as FontFace).family} ${(f as FontFace).weight} ${(f as FontFace).status}`) };
      }, SEL)) as Any;
      out.steps.push({ step: 'as it is', clip: await clipOf('0-as-it-is', SEL) });
      // 2. a strip with the same words in each candidate font, above the header
      out.strip = (await page.evaluate((sel: string) => {
        const el = document.querySelector(sel);
        const label = el?.querySelector('.p-button-label') ?? el;
        const text = label?.textContent ?? '';
        const s = getComputedStyle(label);
        const strip = document.createElement('div');
        strip.id = 'ui-audit-strip';
        strip.setAttribute('style', 'position:fixed;top:70px;right:0;left:0;z-index:99999;background:#f4f3f1;padding:8px 16px;display:flex;gap:10px;flex-wrap:wrap;direction:rtl;border-bottom:2px solid #c00');
        const variants: [string, string][] = [
          ['same (computed)', `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`],
          ['400', `400 ${s.fontSize} ${s.fontFamily}`],
          ['600', `600 ${s.fontSize} ${s.fontFamily}`],
          ['Cairo 600', `600 ${s.fontSize} Cairo`],
          ['Cairo 700', `700 ${s.fontSize} Cairo`],
          ['Segoe UI', `${s.fontWeight} ${s.fontSize} "Segoe UI"`],
          ['Tahoma', `${s.fontSize} Tahoma`],
          ['same, nowrap', `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`],
          ['same, synthesis none', `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`],
          ['Latin digits', `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`],
        ];
        for (const [name, font] of variants) {
          const box = document.createElement('span');
          box.setAttribute('style', 'display:inline-flex;flex-direction:column;align-items:center;gap:2px');
          const cap = document.createElement('i');
          cap.textContent = name;
          cap.setAttribute('style', 'font:11px Tahoma;color:#555;font-style:normal;direction:ltr');
          const pill = document.createElement('span');
          pill.setAttribute('style', `display:inline-block;background:rgb(92,64,51);color:#fff;padding:8px 12px;border-radius:8px;white-space:${name.includes('nowrap') ? 'nowrap' : 'normal'};font-synthesis:${name.includes('synthesis') ? 'none' : 'weight style'};font:${font}`);
          pill.textContent = name === 'Latin digits' ? '0123456789_custody' : text;
          box.append(cap, pill);
          strip.append(box);
        }
        document.body.append(strip);
        return { text, variants: variants.map((v) => v[0]) };
      }, SEL)) as Any;
      await page.waitForTimeout(700);
      out.steps.push({ step: 'strip of fonts', clip: await clipOf('1-strip', '#ui-audit-strip') });
      await page.evaluate(() => document.getElementById('ui-audit-strip')?.remove());
      // 3. the real label, one property at a time
      for (const [name, css] of [['weight-400', 'font-weight:400'], ['family-cairo', 'font-family:Cairo'], ['family-segoe', 'font-family:"Segoe UI"'], ['nowrap', 'white-space:nowrap'], ['synthesis-none', 'font-synthesis:none'], ['size-15px', 'font-size:15px'], ['kerning-none', 'font-kerning:none'], ['ligatures-none', 'font-variant-ligatures:none;font-feature-settings:"liga" 0,"calt" 0,"rlig" 0']] as [string, string][]) {
        await page.evaluate(([sel, rule]) => { const el = document.querySelector(sel); const label = (el?.querySelector('.p-button-label') ?? el) as HTMLElement | null; label?.setAttribute('style', rule); }, [SEL, css] as string[]);
        await page.waitForTimeout(450);
        const w = (await page.evaluate((sel) => { const el = document.querySelector(sel); const label = el?.querySelector('.p-button-label') ?? el; return label ? Math.round(label.getBoundingClientRect().width * 100) / 100 : null; }, SEL)) as number | null;
        out.steps.push({ step: name, css, labelWidth: w, clip: await clipOf(`2-${name}`, SEL) });
      }
      // 4. the same words on an empty page, the app's own font files loaded from the app
      const fontUrl = (await page.evaluate(() => {
        for (const sheet of [...document.styleSheets]) {
          let rules: CSSRule[] = [];
          try { rules = [...sheet.cssRules]; } catch { continue; }
          for (const rule of rules) {
            if (rule instanceof CSSFontFaceRule && /IBM Plex Sans Arabic/i.test(rule.style.fontFamily) && (rule.style.fontWeight === '400' || rule.style.fontWeight === '')) {
              const m = /url\(["']?([^"')]+)["']?\)/.exec(rule.style.src ?? '');
              if (m) return new URL(m[1], sheet.href ?? location.href).href;
            }
          }
        }
        return null;
      })) as string | null;
      out.fontUrl = fontUrl;
      if (fontUrl) {
        const blank = await context.newPage();
        await blank.setContent(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><style>
@font-face { font-family: "AuditPlex"; src: url("${fontUrl}") format("woff2"); font-weight: 400; }
@font-face { font-family: "AuditPlex"; src: url("${fontUrl}") format("woff2"); font-weight: 500; }
body { margin: 0; padding: 16px; background: #f4f3f1; direction: rtl; }
.row { display: flex; gap: 14px; align-items: center; margin: 10px 0; }
.pill { display: inline-block; background: rgb(92,64,51); color: #fff; padding: 8px 12px; border-radius: 8px; font: 500 14px "AuditPlex"; }
.plain { font: 500 14px "AuditPlex"; color: #000; }
.mono { font: 500 14px monospace; color: #555; direction: ltr; }
</style></head><body>
<div class="row"><span class="pill">${String(out.label.text).replace(/</g, '&lt;')}</span><span class="plain">${String(out.label.text).replace(/</g, '&lt;')}</span><span class="mono">500 14px AuditPlex (the app's file)</span></div>
<div class="row"><span class="pill" style="font-weight:400">${String(out.label.text).replace(/</g, '&lt;')}</span><span class="plain" style="font-weight:400">${String(out.label.text).replace(/</g, '&lt;')}</span><span class="mono">400</span></div>
<div class="row"><span class="pill" style="font-family:Cairo">${String(out.label.text).replace(/</g, '&lt;')}</span><span class="plain" style="font-family:Cairo">${String(out.label.text).replace(/</g, '&lt;')}</span><span class="mono">Cairo (system, if any)</span></div>
<div class="row"><span class="pill" style="font-family:'Segoe UI'">${String(out.label.text).replace(/</g, '&lt;')}</span><span class="plain" style="font-family:'Segoe UI'">${String(out.label.text).replace(/</g, '&lt;')}</span><span class="mono">Segoe UI</span></div>
</body></html>`);
        await blank.evaluate(() => document.fonts.ready);
        await blank.waitForTimeout(900);
        const rel = `e2e/screenshots/ui-audit/shots/verify/${fileSafe(route)}~cause~3-empty-page.png`;
        await blank.screenshot({ path: resolve(OUT, `shots/verify/${fileSafe(route)}~cause~3-empty-page.png`), clip: { x: 0, y: 0, width: 700, height: 220 } }).catch(() => undefined);
        out.steps.push({ step: 'empty page with the app font file', clip: rel, dpr: await blank.evaluate(() => devicePixelRatio) });
        await blank.close().catch(() => undefined);
      }
    } catch (error) {
      out.error = String(error).slice(0, 400);
    } finally {
      guard.finalize();
      saveJson(resolve(OUT, `data/verify/label-cause~${fileSafe(route)}.json`), out);
      await context.close().catch(() => undefined);
    }
  });
}
