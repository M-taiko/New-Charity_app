// FIX ROUND / W14 — the squished-label investigation (F-012 / F-130 / M003–M024). The plan's seven
// steps, in order, each at 100 % in Edge (viewpoint A: light 1280, dpr 1), on the page the audit
// captured worst (/app/custodies, «إنشاء عهدة لمستخدم» in the header's primary action).
//   node e2e/audit/fix/w14-squish.mjs
// Each probe records: the label's text, the fonts that actually rendered it (CDP, the data DevTools'
// "Rendered Fonts" shows), the label's element capture, and an ink score — the ink bounding box of
// the captured label divided by the ink bounding box of the SAME text drawn into a canvas with the
// SAME computed font (the shaper is the same, so a clean render scores ~1.0; glyphs painted on top
// of each other score far below). Every woff2/css request is recorded too (F-186: only the needed
// subsets may be fetched, and the preloaded URLs must match).
import { launch, openFix, quiet, save } from './lib/fix.mjs';
import { gotoSettle } from './lib/index.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SHOTS = resolve(process.cwd(), 'e2e/screenshots/ui-audit/fix/shots');
mkdirSync(SHOTS, { recursive: true });

const LABEL = '.page-header__actions .p-button-label';
const out = { at: new Date().toISOString(), steps: [], requests: [] };
const check = (name, ok, detail) => out.steps.push({ name, ok: !!ok, detail: detail ?? '' });

/** one measurement of the header label on the page as it stands right now */
const probe = async (page, tag) => {
  const label = page.locator(LABEL).first();
  const text = (await label.textContent())?.trim() ?? '';
  const box = await label.boundingBox();
  if (!box) return { tag, text, error: 'no label' };

  // the fonts that actually rendered the label — DevTools "Rendered Fonts" data
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: LABEL });
  let fonts = null;
  if (nodeId) {
    const platform = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    fonts = platform.fonts.map((f) => `${f.familyName} ${f.glyphCount}g ${f.isCustomFont ? f.sourceURL : 'system'}`);
  }
  await cdp.detach();

  // the element capture (rastered by the renderer) and the canvas oracle (same shaper, no compositor)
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
    // the captured element, decoded; its corner pixel is the button surface behind the text
    const a = document.createElement('canvas');
    a.width = img.width; a.height = img.height;
    a.getContext('2d').drawImage(img, 0, 0);
    const ad = a.getContext('2d').getImageData(0, 0, 1, 1).data;
    const bg = [ad[0], ad[1], ad[2]];
    const captured = inkOf(a, bg);
    // the same text with the same computed font, drawn by the shaper into a canvas —
    // at the captured image's own raster density, so the widths compare at any zoom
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
    return { captured, drawn, font: bctx.font, color: cs.color, fontSize: cs.fontSize, fontWeight: cs.fontWeight, fontFamily: cs.fontFamily };
  }, shot.toString('base64'));
  return { tag, text, box: { w: Math.round(box.width), h: Math.round(box.height) }, fonts, oracle };
};

/** did this probe render clean? score = the label's ink width over the canvas oracle's ink width */
const scoreOf = (p) => {
  if (!p?.oracle?.drawn) return null;
  const s = p.oracle.captured.width / p.oracle.drawn.width;
  return Number(s.toFixed(3));
};

const record = (p) => {
  out.probes ??= [];
  out.probes.push(p);
  console.log(
    `${p.tag}: score=${scoreOf(p)} box=${p.box?.w}x${p.box?.h} ink=${p.oracle?.captured.width}/${p.oracle?.drawn.width} fonts=[${(p.fonts ?? []).join(' | ')}]`,
  );
};

// every font / css request the page makes (F-186: the subsets fetched and the preload URLs)
const watchRequests = (context) => {
  context.on('request', (r) => {
    const url = r.url();
    if (/\.woff2|fonts\.css/.test(url)) out.requests.push(`${url.split('/').pop()} (via ${r.resourceType()})`);
  });
};

// ── the page: /app/custodies, light 1280, dpr 1 — where M004/M023 measured the garbling ──
const open = async (browser, launchNote) => {
  const opened = await openFix(browser, 'A', {});
  watchRequests(opened.context);
  await gotoSettle(opened.page, '/app/custodies', opened.guard);
  await quiet(opened.page, opened.guard, 2500);
  return opened;
};

// ── steps 1–4 share one Edge run (the plan's order: capture, motion off, fonts, weight) ──
{
  const browser = await launch();
  const opened = await open(browser, 'edge default');
  const { page, guard, context } = opened;

  // STEP 1 — the element capture against the full-page capture (a compositor artifact of the
  // capture would be clean here while the full page stays garbled)
  const p1 = await probe(page, 'step1');
  record(p1);
  await page.screenshot({ path: resolve(SHOTS, 'w14-step1-full.png'), fullPage: true });
  const score1 = scoreOf(p1);
  check('step 1: the label renders clean at 100% after the three font fixes', score1 !== null && score1 >= 0.9, `ink score ${score1} (element ${p1.oracle?.captured.width}px vs canvas ${p1.oracle?.drawn.width}px), fonts: ${(p1.fonts ?? []).join(' | ') || '—'}`);

  // STEP 2 — motion off, reload
  await page.evaluate(() => localStorage.setItem('naguib-selim.motion', 'off'));
  await gotoSettle(page, '/app/custodies', guard);
  await quiet(page, guard, 2500);
  const p2 = await probe(page, 'step2-motion-off');
  record(p2);
  const score2 = scoreOf(p2);
  check('step 2: motion off changes the label (still squished after step 1?)', score2 !== null && score2 >= 0.9, `ink score ${score2}`);
  // restore motion and reload so steps 3–4 run in the default state again
  await page.evaluate(() => localStorage.setItem('naguib-selim.motion', 'full'));
  await gotoSettle(page, '/app/custodies', guard);
  await quiet(page, guard, 2500);

  // STEP 3 — the rendered fonts (read at every probe; recorded here per the plan's order).
  // Two families in one run would confirm cause 1 — the old two-file src with no unicode-range.
  const families = (p2.fonts ?? []).map((f) => f.replace(/ \d+g.*$/, ''));
  check('step 3: the label is rendered by ONE family (cause 1 — the two-file src — confirmed fixed)', families.length > 0 && families.every((f) => f === families[0]), (p2.fonts ?? []).join(' | ') || 'no font data');

  // STEP 4 — font-weight 400 !important on the label
  await page.addStyleTag({ content: '.page-header__actions .p-button-label { font-weight: 400 !important; }' });
  await page.waitForTimeout(900);
  const p4 = await probe(page, 'step4-weight400');
  record(p4);
  const score4 = scoreOf(p4);
  check('step 4: weight 400 renders clean', score4 !== null && score4 >= 0.9, `ink score ${score4} at ${p4.oracle?.fontWeight}`);

  // reference: the same label at 200% and 400% (the audit saw those clean)
  await context.close().catch(() => undefined);
  const state = await (await import('./lib/fix.mjs')).sessionState(browser);
  for (const dpr of [2, 4]) {
    const ctx = await browser.newContext({
      baseURL: (await import('./lib/index.mjs')).BASE,
      locale: 'ar-EG', timezoneId: 'Africa/Cairo', storageState: state,
      viewport: { width: 1280 / dpr, height: 800 / dpr }, deviceScaleFactor: dpr, colorScheme: 'light',
    });
    const pg = await ctx.newPage();
    await ctx.addInitScript((t) => sessionStorage.setItem('ui-audit.theme', t), 'light');
    const g2 = await (await import('./lib/index.mjs')).installGuard(pg, {});
    await gotoSettle(pg, '/app/custodies', g2);
    await quiet(pg, g2, 2500);
    const p = await probe(pg, `ref-${dpr}00pct`);
    record(p);
    await ctx.close().catch(() => undefined);
  }
  await browser.close();
}

// ── step 5 — launch flags: --disable-lcd-text, then --disable-gpu ──
for (const flag of ['--disable-lcd-text', '--disable-gpu']) {
  const browser = await (await import('@playwright/test')).chromium.launch({ channel: 'msedge', headless: true, args: [flag] });
  const opened = await open(browser, flag);
  const p = await probe(opened.page, `step5${flag.replace(/^-*/, '')}`);
  record(p);
  const s = scoreOf(p);
  check(`step 5: ${flag} renders the label clean`, s !== null && s >= 0.9, `ink score ${s}`);
  await opened.context.close().catch(() => undefined);
  await browser.close();
}

// ── step 7 — the same page in Chrome ──
{
  const { chromium } = await import('@playwright/test');
  let chrome = null;
  try {
    chrome = await chromium.launch({ channel: 'chrome', headless: true });
  } catch (error) {
    check('step 7: Chrome is installed on this machine', false, String(error).slice(0, 120));
  }
  if (chrome) {
    const opened = await open(chrome, 'chrome');
    const p = await probe(opened.page, 'step7-chrome');
    record(p);
    const s = scoreOf(p);
    check('step 7: Chrome renders the label clean', s !== null && s >= 0.9, `ink score ${s}`);
    await opened.context.close().catch(() => undefined);
    await chrome.close();
  }
}

// ── isolation probes (only meaningful if step 1 was already clean): re-create the OLD font setup
// and the OLD weight in a style tag, one at a time, and see which one brings the garbling back ──
{
  const browser = await launch();
  const opened = await open(browser, 'isolation');
  const { page, guard } = opened;

  // the old fonts.css: one @font-face per family+weight, BOTH files in one src, no unicode-range
  const oldFaces = [
    ['IBM Plex Sans Arabic', 400, 'ibm-plex-sans-arabic-400-arabic.woff2', 'ibm-plex-sans-arabic-400-latin.woff2'],
    ['IBM Plex Sans Arabic', 600, 'ibm-plex-sans-arabic-600-arabic.woff2', 'ibm-plex-sans-arabic-600-latin.woff2'],
    ['Cairo', 600, 'cairo-600-arabic.woff2', 'cairo-600-latin.woff2'],
    ['Cairo', 700, 'cairo-700-arabic.woff2', 'cairo-700-latin.woff2'],
  ].map(([family, weight, a, b]) =>
    `@font-face { font-family: '${family}'; font-style: normal; font-display: swap; font-weight: ${weight}; src: url('assets/fonts/${a}') format('woff2'), url('assets/fonts/${b}') format('woff2'); }`,
  ).join('\n');
  await page.addStyleTag({ content: oldFaces });
  await page.waitForTimeout(1500);
  const pOld = await probe(page, 'isolate-old-faces');
  record(pOld);
  const sOld = scoreOf(pOld);
  check('isolation: the OLD two-file src (no unicode-range) brings the squishing back', sOld !== null && sOld < 0.9, `ink score ${sOld}, fonts: ${(pOld.fonts ?? []).join(' | ')}`);
  await page.reload({ waitUntil: 'commit' });
  await gotoSettle(page, '/app/custodies', guard);
  await quiet(page, guard, 2500);

  // the old weight: 500 against a family that ships 400 and 600 only
  await page.addStyleTag({ content: '.page-header__actions .p-button-label { font-weight: 500 !important; }' });
  await page.waitForTimeout(900);
  const pW = await probe(page, 'isolate-weight500');
  record(pW);
  const sW = scoreOf(pW);
  check('isolation: weight 500 (the old implicit) brings the squishing back', sW !== null && sW < 0.9, `ink score ${sW}`);
  await opened.context.close().catch(() => undefined);
  await browser.close();
}

save('w14-squish', out);
const failed = out.steps.filter((s) => !s.ok);
console.log(`\nw14-squish: ${out.steps.length - failed.length}/${out.steps.length}`);
for (const f of failed) console.log(`  ✗ ${f.name} — ${f.detail}`);
process.exit(failed.length ? 1 : 0);
