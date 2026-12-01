// FIX ROUND / the plan's rule 7 + section 5 — the first-open pass re-run on every route × A–H
// (NEW findings vs baseline) and the two direct RECHECKs (F-001 the failing server, F-119 tiles).
//   node e2e/audit/fix/w23-first-open.mjs
// Plain Node + the audit's guard, never `npx playwright test`. Four contexts in flight; each open
// records page errors, console errors, failed API GETs, a blank main, and (at 360) sideways scroll.
import { launch, openFix, quiet, save } from './lib/fix.mjs';
import { gotoSettle, VIEWPOINTS } from './lib/index.mjs';
import { readFileSync } from 'node:fs';

const ROUTES = JSON.parse(readFileSync(new URL('./data/routes.json', import.meta.url), 'utf8'));
const out = { at: new Date().toISOString(), opens: [], recheck: {} };
const CONC = 4;

/** one route × viewpoint: the first-open facts */
const openOne = async (browser, vp, route) => {
  const problems = [];
  const opened = await openFix(browser, vp, {});
  const { page, guard } = opened;
  page.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 120)}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 120)}`); });
  try {
    await gotoSettle(page, `/app/${route}`, guard);
    await quiet(page, guard, 500);
    const facts = await page.evaluate(() => {
      const main = document.querySelector('main') ?? document.querySelector('.app-main') ?? document.body;
      const text = (main?.textContent ?? '').trim();
      return {
        blank: text.length < 5,
        sideways: document.scrollingElement ? document.scrollingElement.scrollWidth > window.innerWidth + 1 : false,
      };
    });
    const failed = guard.ledger.filter((e) => String(e.kind).startsWith('forward') && (e.status ?? 0) >= 400)
      .map((e) => `${e.method} ${e.path} → ${e.status}`);
    problems.push(...failed.map((f) => `http: ${f}`));
    if (facts.blank) problems.push('blank main');
    if (facts.sideways) problems.push('sideways scroll');
    return { vp, route, problems, ok: problems.length === 0 };
  } catch (error) {
    problems.push(`open failed: ${String(error).slice(0, 120)}`);
    return { vp, route, problems, ok: false };
  } finally {
    opened.guard.finalize();
    await opened.context.close().catch(() => undefined);
  }
};

// ── the first-open pass: 75 routes × 8 viewpoints ─────────────────────────
const browser = await launch();
const jobs = [];
for (const vp of VIEWPOINTS) {
  for (const route of ROUTES) {
    jobs.push({ vp: vp.name, route });
  }
}
const results = [];
let done = 0;
const workers = Array.from({ length: CONC }, async () => {
  for (;;) {
    const job = jobs.shift();
    if (!job) return;
    const raced = await Promise.race([
      openOne(browser, job.vp, job.route).catch((e) => ({ vp: job.vp, route: job.route, problems: [String(e).slice(0, 100)], ok: false })),
      new Promise((res) => setTimeout(() => res({ vp: job.vp, route: job.route, problems: ["open timed out after 90 s"], ok: false }), 90_000)),
    ]);
    results.push(raced);
    done++;
    if (done % 50 === 0) console.log(`  ${done}/${jobs.length + done} opens…`);
  }
});
await Promise.all(workers);
out.opens = results;
const bad = results.filter((r) => !r.ok);
console.log(`first-open: ${results.length - bad.length}/${results.length} opens clean`);
for (const r of bad.slice(0, 40)) console.log(`  ✗ ${r.vp} /app/${r.route}: ${r.problems.join(' ; ').slice(0, 160)}`);

// ── RECHECK F-001: the API fails on every attempt for 15 s — app-error-state with Retry ──
for (const route of ['dashboard', 'custodies', 'expenses', 'custodies/1', 'reports/directions']) {
  const opened = await openFix(browser, 'A', {
    onGet: async (routeCtx) => {
      await routeCtx.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'ui-audit: server unavailable' }) }).catch(() => undefined);
      return true;
    },
  });
  const { page, guard } = opened;
  try {
    await gotoSettle(page, `/app/${route}`, guard);
    await page.waitForTimeout(15_000);
    const state = await page.evaluate(() => {
      const err = document.querySelector('app-error-state, .error-state');
      const retry = [...document.querySelectorAll('button')].some((b) => /إعادة|retry|محاولة/i.test(b.textContent ?? '') && b.offsetParent !== null);
      const skeleton = !!document.querySelector('app-page-skeleton, .skeleton');
      const blank = (document.querySelector('main')?.textContent ?? '').trim().length < 5;
      const toast = !!document.querySelector('.p-toast');
      return { errorState: !!err, retry, skeleton, blank, toast, text: (document.querySelector('main')?.textContent ?? '').trim().slice(0, 60) };
    });
    out.recheck[`F-001:${route}`] = state;
    console.log(`F-001 ${route}:`, JSON.stringify(state));
  } finally {
    opened.guard.finalize();
    await opened.context.close().catch(() => undefined);
  }
}

// ── RECHECK F-119: two report tiles of the same row at 1024 ──
{
  const opened = await openFix(browser, 'C', {});
  const { page, guard } = opened;
  await gotoSettle(page, '/app/reports/directions', guard);
  await quiet(page, guard, 2000);
  const tiles = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.kpi-grid')];
    for (const grid of rows) {
      const tiles = [...grid.children].filter((c) => c.tagName.toLowerCase().includes('stat-tile') || c.querySelector('.stat-tile'));
      if (tiles.length >= 2) {
        const rects = tiles.map((t) => Math.round(t.getBoundingClientRect().height));
        if (new Set(rects).size > 1) return { unequal: rects };
        return { equal: rects };
      }
    }
    return { none: true };
  });
  out.recheck['F-119'] = tiles;
  console.log('F-119 tiles at 1024:', JSON.stringify(tiles));
  opened.guard.finalize();
  await opened.context.close().catch(() => undefined);
}

await browser.close();
out.opens = results;
save('w23-first-open', out);
console.log('saved.');
