// Shared by the fix round's measurement scripts (e2e/audit/fix/*.mjs). Plain Node — no Playwright
// test runner (the fix round's rule 3). The request guard is the audit's own (e2e/audit/lib/guard.ts):
// GET passes, every write is answered from the test side except sign-in and sign-out, file-producing
// GETs get a fake file.
import { chromium } from '@playwright/test';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BASE,
  OUT,
  installGuard,
  loginAndStore,
  seedThemeInit,
  recorderInit,
  vpByName,
} from './index.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
/** e2e/screenshots/ui-audit/fix (git-ignored, like everything the audit writes) */
export const FIX_OUT = resolve(OUT, 'fix');
for (const dir of ['data', 'shots', 'auth']) mkdirSync(resolve(FIX_OUT, dir), { recursive: true });

export const launch = () => chromium.launch({ channel: 'msedge', headless: true });

/** the session is signed in once and shared by every script for 50 minutes (one POST /auth/login instead of one per run) */
let signingIn = null;
export async function sessionState(browser) {
  const file = resolve(FIX_OUT, 'auth/state.json');
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < 50 * 60 * 1000) {
    try {
      JSON.parse(readFileSync(file, 'utf8'));
      // A session one measurement signed out of is gone for everyone who holds it: ask before using it.
      const probe = await browser.newContext({ baseURL: BASE, storageState: file });
      const answer = await probe.request.get(`${BASE}/api/v1/me`).then((response) => response.status()).catch(() => 0);
      await probe.close();
      if (answer === 200) return file;
    } catch {
      // a half-written file (two scripts signed in at once): sign in again
    }
  }
  // one sign-in however many contexts open together
  signingIn ??= (async () => {
    const fresh = await loginAndStore(browser);
    copyFileSync(fresh, file);
    return file;
  })().finally(() => { signingIn = null; });
  return signingIn;
}

/**
 * A guarded context, like the audit's openContext: theme seeded before any app script, static files of the
 * packed build served from disk, the guard installed BEFORE the first navigation.
 */
export async function openFix(browser, vpName = 'A', options = {}) {
  const vp = vpByName(vpName);
  // `signedOut: true` opens a context with no session at all (the sign-in flow itself is measured)
  const state = options.signedOut ? undefined : await sessionState(browser);
  const context = await browser.newContext({
    baseURL: BASE,
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
    ...(state ? { storageState: state } : {}),
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.dpr,
    colorScheme: vp.theme,
    reducedMotion: 'no-preference',
    serviceWorkers: 'block',
  });
  context.setDefaultTimeout(90_000);
  context.setDefaultNavigationTimeout(120_000);
  await context.addInitScript((t) => sessionStorage.setItem('ui-audit.theme', t), vp.theme);
  await context.addInitScript(seedThemeInit);
  // entries of localStorage the test wants in place before the app runs (a saved table state, a setting)
  if (options.storage && Object.keys(options.storage).length > 0) {
    await context.addInitScript((entries) => { for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, JSON.stringify(v)); }, options.storage);
  }
  if (options.recorder) await context.addInitScript(recorderInit);
  const PUBLIC = resolve(HERE, '../../../../../public');
  await context.route(/\/app\/.+\.[a-z0-9]+(?:\?.*)?$/i, async (route) => {
    const file = resolve(PUBLIC, `.${decodeURIComponent(new URL(route.request().url()).pathname)}`);
    if (existsSync(file) && statSync(file).isFile()) await route.fulfill({ path: file }).catch(() => route.continue());
    else await route.continue();
  });
  const page = await context.newPage();
  const guard = await installGuard(page, options);
  return { page, context, guard, vp, options };
}

/** opens a guarded context, runs `fn`, always closes it and stamps the ledger */
export async function withPage(browser, vpName, options, fn) {
  const opened = await openFix(browser, vpName, options);
  try {
    return await fn(opened);
  } finally {
    opened.guard.finalize();
    await opened.context.close().catch(() => undefined);
  }
}

/** waits until no request is in flight, then a fixed time (the app's own 250 ms retry and re-renders) */
export async function quiet(page, guard, extra = 1500) {
  for (let i = 0; i < 160 && guard.inFlight() > 0; i++) await page.waitForTimeout(250);
  await page.waitForTimeout(extra);
}

const noise = /notifications|lookups|chat\/poll|broadcasts/;

/** forwarded API requests from a ledger position: "GET /path?search → status" */
export function reqs(guard, from, filter = () => true) {
  return guard.ledger
    .slice(from)
    .filter((e) => String(e.kind).startsWith('forward') && !String(e.path).startsWith('/app/') && !noise.test(String(e.path)))
    .map((e) => `${e.method} ${e.path}${e.search} → ${e.status ?? '—'}`)
    .filter((line) => filter(line));
}

export function save(name, data) {
  const file = resolve(FIX_OUT, 'data', `${name}.json`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 1));
  return file;
}

export async function shot(page, name, fullPage = false) {
  const file = resolve(FIX_OUT, 'shots', `${name}.png`);
  mkdirSync(dirname(file), { recursive: true });
  await page.screenshot({ path: file, fullPage }).catch(() => undefined);
  return file;
}

/** what the table shows: the pager's own report, the page it marks, the rows and the first / last one */
export async function pagerState(page) {
  return page.evaluate(() => {
    const t = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const rows = [...document.querySelectorAll('main .p-datatable-tbody > tr')].filter((tr) => tr.querySelectorAll('td').length >= 2 && !tr.querySelector('.skeleton'));
    const pager = document.querySelector('main .p-paginator');
    return {
      report: t(pager?.querySelector('.p-paginator-current') ?? null) || null,
      currentPage: t(document.querySelector('main .p-paginator-page[aria-current="page"]')) || null,
      rows: rows.length,
      firstRow: t(rows[0] ?? null).slice(0, 120),
      lastRow: t(rows[rows.length - 1] ?? null).slice(0, 120),
    };
  });
}

const EASTERN = '٠١٢٣٤٥٦٧٨٩';
/** matches an option label whatever digits the locale prints (Arabic-Indic today, Western from W10) */
export const digitsRe = (n) => new RegExp(`^\\s*(?:${n}|${String(n).split('').map((d) => EASTERN[Number(d)]).join('')})\\s*$`);

export async function chooseRowsPerPage(page, size) {
  await page.locator('main .p-paginator .p-select').first().click();
  await page.waitForTimeout(400);
  const options = await page.locator('.p-select-option').allInnerTexts().catch(() => []);
  await page.locator('.p-select-option').filter({ hasText: digitsRe(size) }).first().click();
  return options;
}

/** every write the guard answered (method, path, body) — for the report's guard section */
export const writeLedger = (guard) => guard.writes.map((w) => ({ method: w.method, path: w.path, body: w.body.slice(0, 300) }));

export const done = (name, out, checks) => {
  const file = save(name, { ...out, checks });
  const bad = checks.filter((c) => !c.ok);
  console.log(`[${name}] ${checks.length - bad.length}/${checks.length} checks pass${bad.length ? ' — FAILED: ' + bad.map((c) => c.name).join('; ') : ''}`);
  for (const c of checks) console.log(`  ${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? `  — ${c.detail}` : ''}`);
  console.log(`  saved ${file}`);
  return bad.length;
};
