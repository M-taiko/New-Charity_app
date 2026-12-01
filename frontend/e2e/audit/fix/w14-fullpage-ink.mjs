// FIX ROUND / W14 — the plan's step 1, both halves: the label's ink measured in the ELEMENT capture
// (rastered by the renderer) AND inside the FULL-PAGE capture (through the compositor). If the element
// is clean while the full-page copy is squished, the audit's garbling was an artifact of the capture
// pipeline, not of the page — that is what "its layout box is right" hinted at.
//   node e2e/audit/fix/w14-fullpage-ink.mjs <tag>
import { launch, openFix, quiet, save } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const TAG = process.argv[2] ?? 'run';
const SHOTS = resolve(process.cwd(), 'e2e/screenshots/ui-audit/fix/shots');
mkdirSync(SHOTS, { recursive: true });
const LABEL = '.page-header__actions .p-button-label';
const out = { at: new Date().toISOString(), tag: TAG };

const ink = async (page, b64, crop) => page.evaluate(([b64, crop]) => {
  const img = new Image();
  return new Promise((res) => {
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = crop?.w ?? img.width; c.height = crop?.h ?? img.height;
      const ctx = c.getContext('2d');
      if (crop) ctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.w, crop.h);
      else ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      const bg = [d[0], d[1], d[2]];
      let min = c.width, max = -1, count = 0;
      for (let x = 0; x < c.width; x++) {
        let inked = false;
        for (let y = 0; y < c.height; y++) {
          const i = (y * c.width + x) * 4;
          const diff = Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]);
          if (diff > 90) { count++; inked = true; }
        }
        if (inked) { if (x < min) min = x; if (x > max) max = x; }
      }
      res({ width: max < 0 ? 0 : max - min + 1, count, bg });
    };
    img.onerror = () => res(null);
    img.src = 'data:image/png;base64,' + b64;
  });
}, [b64, crop]);

const browser = await launch();
const opened = await openFix(browser, 'A', {});
const { page, guard } = opened;
await gotoSettle(page, '/app/custodies', guard);
await quiet(page, guard, 2500);

const label = page.locator(LABEL).first();
const box = await label.boundingBox();
const scrollY = await page.evaluate(() => window.scrollY);

const elementPng = await label.screenshot({ type: 'png' });
writeFileSync(resolve(SHOTS, `w14-${TAG}-element.png`), elementPng);
const fullPng = await page.screenshot({ type: 'png', fullPage: true });
writeFileSync(resolve(SHOTS, `w14-${TAG}-fullpage.png`), fullPng);

// the label's region inside the full-page capture (above the fold, dpr 1, so page coords = image coords)
const crop = { x: Math.max(0, Math.round(box.x - 4)), y: Math.max(0, Math.round(box.y - scrollY - 4)), w: Math.round(box.width + 8), h: Math.round(box.height + 8) };
const elementInk = await ink(page, elementPng.toString('base64'));
const fullInk = await ink(page, fullPng.toString('base64'), crop);

out.box = { w: Math.round(box.width), h: Math.round(box.height) };
out.elementInk = elementInk;
out.fullPageInk = { ...fullInk, crop };
out.scoreElement = elementInk ? Number((elementInk.width / (box.width)).toFixed(3)) : null;
out.scoreFull = fullInk ? Number((fullInk.width / box.width).toFixed(3)) : null;
console.log(`${TAG}: element ink ${elementInk?.width}/${box.width}px (score ${out.scoreElement}) | full-page ink ${fullInk?.width}/${box.width}px (score ${out.scoreFull}) | ink pixels ${elementInk?.count} vs ${fullInk?.count}`);
save(`w14-fullpage-ink-${TAG}`, out);
await browser.close();
