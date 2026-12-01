import { expect, test, type Page } from '@playwright/test';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { BASE, EMAIL, OUT, THEME_KEY } from './lib/env';
import { installGuard, loginAndStore } from './lib/guard';
import { grouped, isWrite, mark, sinceMarker, tally } from './lib/serverlog';

/**
 * Brief §2: "Prove the guard before auditing: trigger one POST from the page,
 * show that it was intercepted and that the server log shows nothing."
 *
 *  0. CONTROL — the same flow with NO guard installed: the sign-in (the brief's
 *     exception) and the top bar's own POST /broadcasts/active (a read sent as
 *     a POST) must appear in the server log. A log that never shows a POST
 *     would prove nothing about the guarded run.
 *  1. GUARDED — the app's POST does not reach the server; two real writes
 *     triggered from the page ("mark all read" on the bell and on the
 *     notifications page) are answered by the guard; between the two markers
 *     the server log holds no POST / PUT / PATCH / DELETE at all.
 *  2. REAL DATA — (a) the unread count read from the API before and after the
 *     mocked "mark all read"; (b) a checksum fingerprint of every business
 *     table, taken before the audit and again when it ends (tools/db-fingerprint.php).
 *
 * Writes OUT/logs/guard-proof.json; the report quotes it.
 */

const unreadCount = async (cookie: string): Promise<unknown> => {
  const response = await fetch(`${BASE}/api/v1/notifications/poll`, { headers: { cookie } });
  const json = (await response.json()) as Record<string, unknown>;
  return { status: response.status, unread: json.unread ?? json.unread_count ?? json };
};

// taken once, before the audit: step 0 opens a context WITHOUT the guard on purpose (it must not be repeated)
test.skip(process.env.AUDIT_GUARD_PROOF !== '1', 'the proof was taken once before the audit and is on disk (logs/guard-proof.json); set AUDIT_GUARD_PROOF=1 to take it again');

test('guard proof — control, guarded run, real data', async ({ browser }) => {
  const out: Record<string, unknown> = { at: new Date().toISOString(), base: BASE };

  // ── 0. CONTROL: no guard ───────────────────────────────────────────────────
  const controlBefore = mark('proof0-before');
  const control = await browser.newContext({ baseURL: BASE, locale: 'ar-EG' });
  const controlPage = await control.newPage();
  await controlPage.goto('/app/login', { waitUntil: 'domcontentloaded' });
  await controlPage.fill('input[type="email"]', EMAIL);
  await controlPage.fill('input[type="password"]', '123456789');
  await controlPage.locator('button[type="submit"]').click();
  await controlPage.waitForURL(/dashboard/, { timeout: 30_000 });
  await controlPage.locator('.sidebar__link').first().waitFor({ state: 'visible', timeout: 30_000 });
  await controlPage.waitForTimeout(2_000);
  await control.close();
  const controlAfter = mark('proof0-after');
  const controlReqs = await sinceMarker(controlBefore);
  const controlTally = tally(controlReqs);
  out.control = {
    note: "signed in on /app/login with NO guard installed, landed on /app/dashboard: every request reached the server (the sign-in is the brief's exception; /broadcasts/active only reads)",
    byMethod: controlTally.byMethod,
    writesThatReachedTheServer: controlTally.writes.map((w) => `${w.method} ${w.path}`),
  };

  // ── sign in for the audit (the brief's exception) ──────────────────────────
  const state = await loginAndStore(browser);
  const cookies = JSON.parse(readFileSync(state, 'utf8')).cookies as { name: string; value: string }[];
  const cookie = cookies.map((c) => `${c.name}=${c.value}`).join('; ');
  out.session = { cookieNames: cookies.map((c) => c.name) };

  const before = await unreadCount(cookie);

  // ── 1. GUARDED ─────────────────────────────────────────────────────────────
  const guardedBefore = mark('proof1-before');
  const context = await browser.newContext({ baseURL: BASE, locale: 'ar-EG', storageState: state, viewport: { width: 1280, height: 800 } });
  await context.addInitScript((key) => localStorage.setItem(key, 'light'), THEME_KEY);
  const page: Page = await context.newPage();
  const guard = await installGuard(page, { activeBroadcast: null });

  await page.goto('/app/custodies', { waitUntil: 'domcontentloaded' });
  await page.locator('app-data-table').first().waitFor({ state: 'visible', timeout: 30_000 });
  await page.waitForTimeout(1_200);

  // write 1 — the bell's "mark all read"
  await page.locator('.notification-bell > button').first().click();
  await page.locator('.notification-bell__panel').waitFor({ state: 'visible' });
  const markAll = page.locator('.notification-bell__panel .p-button').first();
  const markAllLabel = ((await markAll.innerText()) || '').trim();
  await markAll.click();
  await page.waitForTimeout(1_200);
  mkdirSync(resolve(OUT, 'shots/findings'), { recursive: true });
  await page.screenshot({ path: resolve(OUT, 'shots/findings/guard-proof-mark-all-read.png') });
  await page.keyboard.press('Escape').catch(() => undefined);
  await page.mouse.click(640, 760);
  const afterFirstClick = await unreadCount(cookie);

  // write 2 — the notifications page's own "mark all read"
  await page.goto('/app/notifications', { waitUntil: 'domcontentloaded' });
  await page.locator('app-page-header').first().waitFor({ state: 'visible', timeout: 30_000 });
  await page.waitForTimeout(1_200);
  const headerButton = page.locator('.page-header__actions button').first();
  const headerLabel = ((await headerButton.count()) ? ((await headerButton.innerText()) || '').trim() : '(none)').slice(0, 40);
  if (await headerButton.count()) {
    await headerButton.click({ timeout: 5_000 }).catch(() => undefined);
    await page.waitForTimeout(1_200);
  }

  const toastText = ((await page.locator('.toast-host__item').allInnerTexts()).join(' | ')).slice(0, 300);
  for (let i = 0; i < 20 && guard.inFlight() > 0; i++) await page.waitForTimeout(200);
  await context.close();
  guard.finalize();
  const guardedAfter = mark('proof1-after');
  const guardedReqs = await sinceMarker(guardedBefore);
  const stop = guardedReqs.findIndex((r) => r.path.includes(`/__ui_audit_marker/${guardedAfter}`));
  const between = stop > 0 ? guardedReqs.slice(0, stop) : guardedReqs;
  const guardedTally = tally(between);

  out.guarded = {
    pagesOpened: ['/app/custodies', '/app/notifications'],
    writesTriggeredFromThePage: [
      `custodies → bell → "${markAllLabel}" → POST /api/v1/notifications/mark-all-read`,
      `notifications → header → "${headerLabel}" → POST /api/v1/notifications/mark-all-read`,
      'the top bar\'s own POST /api/v1/broadcasts/active on each of the 2 page loads',
    ],
    whatTheGuardSaw: guard.writes.map((w) => `${w.method} ${w.path} (body ${w.body.slice(0, 40) || '—'}) → answered by the guard, not forwarded`),
    toastAfterTheMockedClick: toastText,
    serverLogBetweenMarkers: {
      requests: guardedTally.total,
      byMethod: guardedTally.byMethod,
      viaApp: guardedTally.appRequests,
      viaStatic: guardedTally.staticRequests,
      nonGetRequests: guardedTally.writes.map((w) => `${w.method} ${w.path}`),
      anyBroadcastActive: between.some((r) => r.path.includes('/broadcasts/active')),
    },
  };

  // ── 2. REAL DATA ───────────────────────────────────────────────────────────
  const after = await unreadCount(cookie);
  out.realData = {
    unreadCountBefore: before,
    unreadCountAfterFirstMockedClick: afterFirstClick,
    unreadCountAfter: after,
    same: JSON.stringify(before) === JSON.stringify(after),
    fingerprint: 'logs/db-before.json now; logs/db-after.json at the end of the audit (tools/db-fingerprint.php)',
  };

  const whole = tally((await import('./lib/serverlog')).parseLog((await import('./lib/serverlog')).readLogText()));
  out.wholeServerLogSoFar = { requests: whole.total, byMethod: whole.byMethod, writes: grouped(whole.writes) };

  writeFileSync(resolve(OUT, 'logs/guard-proof.json'), JSON.stringify(out, null, 2));

  // ── the proof must hold, or the audit does not start ───────────────────────
  const controlWrites = controlTally.writes.map((w) => `${w.method} ${w.path}`);
  expect(controlWrites, 'CONTROL: without the guard the log shows the sign-in').toContain('POST /api/v1/auth/login');
  expect(controlWrites, 'CONTROL: without the guard the log shows the top bar\'s POST').toContain('POST /api/v1/broadcasts/active');
  expect(guard.writes.filter((w) => w.path === '/notifications/mark-all-read').length, 'GUARDED: both "mark all read" writes were seen and answered by the guard').toBe(2);
  expect(guard.ledger.filter((e) => e.kind === 'forward-session'), 'GUARDED: no sign-in/out happened inside the guarded run').toEqual([]);
  expect(guardedTally.writes, 'GUARDED: no POST/PUT/PATCH/DELETE reached the server between the markers').toEqual([]);
  expect((out.guarded as { serverLogBetweenMarkers: { anyBroadcastActive: boolean } }).serverLogBetweenMarkers.anyBroadcastActive, "the app's own POST did not reach the server").toBe(false);
  expect(out.realData, 'REAL DATA: unread count unchanged').toMatchObject({ same: true });
  for (const e of guard.ledger.filter((x) => x.kind === 'forward')) {
    expect(e.method, 'every forwarded request is a GET').toBe('GET');
    // 0 = the page closed before the answer arrived (the guard stamps it); 2xx/3xx = answered
    expect(e.status === 0 || (e.status !== undefined && e.status < 400), `GET ${e.path} → status ${e.status}${e.note ? ` (${e.note})` : ''}`).toBe(true);
  }
});

test('login still works with the brief\'s account', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: BASE, locale: 'ar-EG' });
  const page = await context.newPage();
  const guard = await installGuard(page);
  await page.goto('/app/login', { waitUntil: 'domcontentloaded' });
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', '123456789');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/dashboard/, { timeout: 30_000 });
  // the sign-in answer carries the user (AuthService.login → setMe): the app
  // does not call GET /me again while it is signed in
  const signIn = guard.ledger.filter((e) => e.path === '/auth/login');
  expect(signIn.length, 'one sign-in POST, the brief\'s exception').toBe(1);
  expect(signIn[0].status, 'the sign-in answered').toBe(200);
  expect(guard.writes, 'nothing else was written from the login page').toEqual([]);
  const name = await page.locator('.user-chip__name').first().innerText().catch(() => '');
  console.log(`[session] signed in; user chip shows "${name}"; roles tooltip: ${await page.locator('.user-chip').first().getAttribute('title')}`);
  await context.close();
});
