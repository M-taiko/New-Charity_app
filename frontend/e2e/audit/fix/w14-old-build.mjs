// FIX ROUND / W14 — the old-build reproduction: /app/custodies at 100 % (light 1280, dpr 1) served
// from a pack of the PRE-fix font setup (fonts.css bundled in angular.json, two files in one src,
// no unicode-range, no explicit button label weight), probed exactly like w14-squish step 1.
//   node e2e/audit/fix/w14-old-build.mjs
import { launch, openFix, quiet, save } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SHOTS = resolve(process.cwd(), 'e2e/screenshots/ui-audit/fix/shots');
mkdirSync(SHOTS, { recursive: true });
const LABEL = '.page-header__actions .p-button-label';
const out = { at: new Date().toISOString(), probes: [], requests: [] };

const probe = async (page, tag) => {
  const label = page.locator(LABEL).first();
  const text = (await label.textContent())?.trim() ?? '';
  const box = await label.boundingBox();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: LABEL });
  let fonts = null;
  if (nodeId) {
    const platform = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    fonts = platform.fonts.map((f) => `${f.familyName} ${f.glyphCount}g ${f.isCustomFont ? (f.sourceURL ?? 'custom') : 'system'}`);
  }
  await cdp.detach();
  const shot = await label.screenshot({ type: 'png' });
  writeFileSync(resolve(SHOTS, `w14-${tag}-label.png`), shot);
  const oracle = await page.evaluate(async (b64) => {
    const el = document.querySelector('.page-header__actions .p-button-label');
    const cs = getComputedStyle(el);
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64; });
    const inkOf = (canvas, bg) => {
      const ctx = canvas.getContext('2d');
      const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let min = canvas.width, max = -1, count = 0;
      for (let x = 0; x < canvas.width; x++) {
        let inked = false;
        for (let y = 0; y < canvas.height; y++) {
          const i = (y * canvas.width + x) * 4;
          const diff = Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]);
          if (diff > 90) { count++; inked = true; }
        }
        if (inked) { if (x < min) min = x; if (x > max) max = x; }
      }
      return { width: max < 0 ? 0 : max - min + 1, count, imageWidth: canvas.width, imageHeight: canvas.height };
    };
    const a = document.createElement('canvas');
    a.width = img.width; a.height = img.height;
    a.getContext('2d').drawImage(img, 0, 0);
    const ad = a.getContext('2d').getImageData(0, 0, 1, 1).data;
    const bg = [ad[0], ad[1], ad[2]];
    const captured = inkOf(a, bg);
    const b = document.createElement('canvas');
    const rect = el.getBoundingClientRect();
    const scale = img.width / Math.max(1, rect.width);
    b.width = Math.ceil(img.width + 40 * scale);
    b.height = Math.ceil(img.height);
    const bctx = b.getContext('2d');
    bctx.fillStyle = `rgb(${bg.join(',')})`;
    bctx.fillRect(0, 0, b.width, b.height);
    bctx.font = `${cs.fontStyle} ${cs.fontWeight} ${Number.parseFloat(cs.fontSize) * scale}px ${cs.fontFamily}`;
    bctx.fillStyle = cs.color;
    bctx.direction = 'rtl';
    bctx.textAlign = 'right';
    bctx.textBaseline = 'middle';
    bctx.fillText(el.textContent.trim(), b.width - 2 * scale, b.height / 2);
    const drawn = inkOf(b, bg);
    return { captured, drawn, fontWeight: cs.fontWeight, fontFamily: cs.fontFamily };
  }, shot.toString('base64'));
  return { tag, text, box: { w: Math.round(box?.width ?? 0), h: Math.round(box?.height ?? 0) }, fonts, oracle };
};

const browser = await launch();
const opened = await openFix(browser, 'A', {});
opened.context.on('request', (r) => {
  if (/\.woff2|fonts\.css|media\//.test(r.url())) out.requests.push(r.url().split('/').slice(-2).join('/'));
});
await gotoSettle(opened.page, '/app/custodies', opened.guard);
await quiet(opened.page, opened.guard, 2500);

// the audit saw the garbling persist for 20 s — probe three times
for (const at of [0, 5000, 10000]) {
  if (at) await opened.page.waitForTimeout(at);
  const p = await probe(opened.page, `old-build-${at / 1000 || 'settle'}s`);
  out.probes.push(p);
  const s = p.oracle ? (p.oracle.captured.width / p.oracle.drawn.width).toFixed(3) : '—';
  console.log(`${p.tag}: score=${s} box=${p.box.w}x${p.box.h} ink=${p.oracle?.captured.width}/${p.oracle?.drawn.width} weight=${p.oracle?.fontWeight} fonts=[${(p.fonts ?? []).join(' | ')}]`);
}
await opened.page.screenshot({ path: resolve(SHOTS, 'w14-old-build-full.png'), fullPage: true });

out.requests = [...new Set(out.requests)];
save('w14-old-build', out);
await browser.close();
console.log('font requests:', out.requests.join(', '));
