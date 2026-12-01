// FIX ROUND / W7 — sign-in redirects (F-129, F-187). Plain Node, the audit's guard.
//   node e2e/audit/fix/w7-signin.mjs
// Done when (the plan): sign out, open /app/custodies, sign in → you land on /app/custodies;
// signed in, open /app/login → the dashboard.
// The only writes are the session's own (POST /auth/login, /auth/logout) — the guard forwards those.
import { launch, withPage, quiet, done } from './lib/fix.mjs';

const browser = await launch();
const out = {};
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail ?? '' });
const urlOf = (page) => page.url().replace(/^https?:\/\/[^/]+/, '');
const signIn = async (page) => {
  await page.locator('input[type="email"]').waitFor({ state: 'visible', timeout: 60_000 });
  await page.fill('input[type="email"]', process.env.AUDIT_EMAIL ?? 'donia.a5ra2019@gmail.com');
  await page.fill('input[type="password"]', process.env.AUDIT_PASSWORD ?? '123456789');
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 60_000 });
  await page.locator('.sidebar__link, main').first().waitFor({ state: 'visible', timeout: 60_000 });
  await quiet(page, guardOf(page), 800);
};
// the guard of a page is reached through the helper's return value; for signIn a tiny wait is enough
const guardOf = () => ({ inFlight: () => 0 });

// ── 1. nobody signed in: /app/custodies → the login page remembers the address → back to /app/custodies ──
await withPage(browser, 'A', { signedOut: true }, async ({ page, guard }) => {
  const r = { forward: [] };
  try {
    page.on('dialog', (d) => d.dismiss().catch(() => undefined));
    await page.goto('/app/custodies', { waitUntil: 'commit' });
    await page.locator('input[type="email"]').waitFor({ state: 'visible', timeout: 60_000 });
    await quiet(page, guard, 800);
    r.addressOnLogin = urlOf(page);
    check('signed out, /app/custodies → the login page, and the address names where the user was going', r.addressOnLogin.startsWith('/app/login?returnUrl=') && decodeURIComponent(r.addressOnLogin).includes('returnUrl=/custodies'), r.addressOnLogin);
    r.meRequests = guard.ledger.filter((e) => e.path === '/me').map((e) => `${e.method} ${e.path} → ${e.status}`);
    await page.fill('input[type="email"]', process.env.AUDIT_EMAIL ?? 'donia.a5ra2019@gmail.com');
    await page.fill('input[type="password"]', process.env.AUDIT_PASSWORD ?? '123456789');
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 60_000 });
    await page.locator('main').waitFor({ state: 'visible', timeout: 60_000 });
    await quiet(page, guard, 1200);
    r.afterSignIn = urlOf(page);
    r.listShown = await page.locator('main app-data-table').count();
    check('…sign in → you land on /app/custodies (the list on screen)', r.afterSignIn.startsWith('/app/custodies') && r.listShown === 1, `${r.afterSignIn}; tables on screen ${r.listShown}`);
    r.forward = guard.ledger.filter((e) => e.kind === 'forward-session').map((e) => `${e.method} ${e.path} → ${e.status}`);
  } catch (error) {
    r.error = String(error).slice(0, 400);
    check('signed-out flow: ran without error', false, r.error);
  }
  out.signedOut = r;
});

// ── 2. signed in, /app/login on a full page load → the dashboard ─────────────────────────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  const r = {};
  try {
    await page.goto('/app/login', { waitUntil: 'commit' });
    await quiet(page, guard, 2500);
    r.address = urlOf(page);
    r.loginForm = await page.locator('input[type="password"]').count();
    check('signed in, /app/login on a full page load → the dashboard', r.address.startsWith('/app/dashboard') && r.loginForm === 0, `${r.address}; login forms on screen ${r.loginForm}`);
    // and inside the app (a navigation)
    await page.evaluate(() => window.history.pushState({}, '', '/app/dashboard'));
    r.inner = await page.evaluate(async () => { const ng = window.ng; return ng ? 'debug' : 'no-debug-api'; });
  } catch (error) {
    r.error = String(error).slice(0, 400);
    check('signed-in /login: ran without error', false, r.error);
  }
  out.signedInLogin = r;
});

// ── 3. sign out through the menu, open /app/custodies, sign in → /app/custodies ──────────────────
await withPage(browser, 'A', {}, async ({ page, guard }) => {
  const r = {};
  try {
    page.on('dialog', (d) => d.dismiss().catch(() => undefined));
    await page.goto('/app/custodies', { waitUntil: 'commit' });
    await quiet(page, guard, 1500);
    r.start = urlOf(page);
    await page.locator('button.user-chip').first().click();
    await quiet(page, guard, 500);
    await page.locator('.p-menu-overlay .p-menuitem, .p-menu-overlay li[role="menuitem"]').filter({ hasText: /خروج/ }).first().click();
    await page.waitForURL((u) => u.pathname.endsWith('/login'), { timeout: 30_000 });
    await quiet(page, guard, 800);
    r.afterSignOut = urlOf(page);
    await page.goto('/app/custodies', { waitUntil: 'commit' });
    await page.locator('input[type="email"]').waitFor({ state: 'visible', timeout: 60_000 });
    await quiet(page, guard, 800);
    r.addressOnLogin = urlOf(page);
    await page.fill('input[type="email"]', process.env.AUDIT_EMAIL ?? 'donia.a5ra2019@gmail.com');
    await page.fill('input[type="password"]', process.env.AUDIT_PASSWORD ?? '123456789');
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 60_000 });
    await page.locator('main').waitFor({ state: 'visible', timeout: 60_000 });
    await quiet(page, guard, 1200);
    r.afterSignIn = urlOf(page);
    check('sign out → /app/custodies → sign in → /app/custodies', r.addressOnLogin.includes('returnUrl=%2Fcustodies') && r.afterSignIn.startsWith('/app/custodies'), `after sign-out ${r.afterSignOut}; on login ${r.addressOnLogin}; after sign-in ${r.afterSignIn}`);
    r.forward = guard.ledger.filter((e) => e.kind === 'forward-session').map((e) => `${e.method} ${e.path} → ${e.status}`);
  } catch (error) {
    r.error = String(error).slice(0, 400);
    check('sign-out flow: ran without error', false, r.error);
  }
  out.signOut = r;
});

// ── 4. the session dies while the app is open: the next list request is answered 401 by the guard ────
let expire = true;
await withPage(browser, 'A', {
  onGet: async (route, path, search) => {
    if (expire && path === '/custodies') { await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ message: 'ui-audit: session expired' }) }); return true; }
    return false;
  },
}, async ({ page, guard }) => {
  const r = {};
  try {
    await page.goto('/app/custodies', { waitUntil: 'commit' });
    await page.locator('input[type="email"]').waitFor({ state: 'visible', timeout: 60_000 });
    await quiet(page, guard, 1200);
    r.address = urlOf(page);
    r.loginForm = await page.locator('input[type="password"]').count();
    check('a 401 from the server mid-use → the login page, with the address the user was on', r.address.includes('returnUrl=%2Fcustodies') && r.loginForm === 1, r.address);
    // the new session is a good one: the list answers again
    expire = false;
    await page.fill('input[type="email"]', process.env.AUDIT_EMAIL ?? 'donia.a5ra2019@gmail.com');
    await page.fill('input[type="password"]', process.env.AUDIT_PASSWORD ?? '123456789');
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 60_000 });
    await quiet(page, guard, 1500);
    r.afterSignIn = urlOf(page);
    check('…sign in again → back on /app/custodies', r.afterSignIn.startsWith('/app/custodies'), r.afterSignIn);
  } catch (error) {
    r.error = String(error).slice(0, 400);
    check('expired-session flow: ran without error', false, r.error);
  }
  out.expired = r;
});

const code = done('w7-signin', out, checks);
await browser.close();
process.exit(code ? 1 : 0);
