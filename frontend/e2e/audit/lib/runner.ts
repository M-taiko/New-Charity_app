import type { Browser, BrowserContext, ConsoleMessage, Page, Request, Response } from '@playwright/test';
import { writeFileSync, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { BASE, OUT, THEME_KEY, type Viewport } from './env';
import { installGuard, loginAndStore, type Guard, type GuardOptions } from './guard';
import { installRuntime } from './runtime';
import { measurePage } from './measure';
import { measurePhoneTables } from '../../gates';

/**
 * One visit = one FRESH browser context (no cache, no storage from an earlier
 * page), the theme seeded through the storage the app restores from, the
 * request guard installed before the first request, a per-frame recorder and
 * (optionally) a screencast running from before navigation starts.
 */

export const CONTENT_SELECTOR =
  'app-page-header, .error-state, .empty-state, .stat-tile, .form-section, .chat, .ledger-table, .chart-card, .card-hero, .key-value-list, .auth, form, .login, .error-page';

let stateFile = '';
let stateAt = 0;

export const ensureSession = async (browser: Browser): Promise<string> => {
  if (stateFile && Date.now() - stateAt < 6 * 60 * 60 * 1000) return stateFile;
  stateFile = await loginAndStore(browser);
  stateAt = Date.now();
  return stateFile;
};

/** if a visit bounced to /login the session died: sign in again (the brief's exception) and say so */
export const relogin = async (browser: Browser): Promise<string> => {
  stateFile = '';
  stateAt = 0;
  return ensureSession(browser);
};

/** the theme goes in through localStorage BEFORE any app script runs (what the app restores) */
export function seedThemeInit(): void {
  // the key is inlined: a page function cannot see this module's constants
  const theme = sessionStorage.getItem('ui-audit.theme');
  if (theme === 'light' || theme === 'dark') {
    localStorage.setItem('naguib-selim.theme', theme);
  }
}

/**
 * Per-frame recorder, installed at document start. On every animation frame
 * until it is stopped it writes what the page shows: theme attribute, the
 * size of main's text, the root's child count, whether a raw translation key
 * is on screen, skeletons, error states, main's box, the document's height.
 * Also collects the browser's own layout-shift entries.
 */
export function recorderInit(): void {
  const w = window as unknown as { __rec?: Record<string, unknown> };
  if (w.__rec) return;
  const frames: Record<string, unknown>[] = [];
  const shifts: Record<string, unknown>[] = [];
  const RAW = /[a-z_]+\.[a-z0-9_]+(?:\.[a-z0-9_]+)+/;
  let lastText = '';
  let raw = false;
  let lastPath = '';
  const rec: Record<string, unknown> = { frames, shifts, stop: false };
  w.__rec = rec;
  const tick = (): void => {
    if (rec.stop === true) return;
    try {
      const main = document.querySelector('main') as HTMLElement | null;
      const text = main && main.innerText ? main.innerText : '';
      if (text !== lastText) {
        raw = RAW.test(text.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, ''));
        lastText = text;
      }
      const path = location.pathname + location.search;
      if (path !== lastPath) lastPath = path;
      const root = document.querySelector('app-root');
      const links = document.querySelectorAll('link[rel="stylesheet"]');
      let sheets = 0;
      links.forEach((l) => { if ((l as HTMLLinkElement).sheet) sheets++; });
      const mr = main ? main.getBoundingClientRect() : null;
      frames.push({
        t: Math.round(performance.now()),
        theme: document.documentElement.getAttribute('data-theme'),
        rs: document.readyState,
        root: root ? root.children.length : -1,
        sheets,
        sheetsTotal: links.length,
        len: text.length,
        head: text.replace(/\s+/g, ' ').slice(0, 48),
        raw,
        sk: document.querySelectorAll('.skeleton').length,
        err: document.querySelectorAll('.error-state').length,
        path,
        mainTop: mr ? Math.round(mr.top * 10) / 10 : null,
        mainH: mr ? Math.round(mr.height * 10) / 10 : null,
        docH: document.documentElement.scrollHeight,
        scrollY: Math.round(window.scrollY),
        progress: !!document.querySelector('.topbar__progress--active'),
        overlays: document.querySelectorAll('.p-dialog, .p-menu, .p-select-overlay, [role="dialog"]').length,
      });
    } catch {
      /* the document is being replaced */
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  try {
    const po = new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { startTime: number; value: number; sources?: { node?: Element | null }[] }[]) {
        shifts.push({
          t: Math.round(e.startTime),
          v: Math.round(e.value * 100000) / 100000,
          hadRecentInput: (e as { hadRecentInput?: boolean }).hadRecentInput ?? false,
          src: (e.sources ?? []).slice(0, 3).map((s) => (s.node && s.node.tagName ? `${s.node.tagName.toLowerCase()}.${[...(s.node as Element).classList].slice(0, 2).join('.')}` : '?')),
        });
      }
    });
    po.observe({ type: 'layout-shift', buffered: true });
  } catch {
    /* no Layout Shift API */
  }
}

export const readRecorder = (page: Page): Promise<{ frames: Record<string, unknown>[]; shifts: Record<string, unknown>[] }> =>
  page.evaluate(() => {
    const rec = (window as unknown as { __rec?: { frames: Record<string, unknown>[]; shifts: Record<string, unknown>[]; stop: boolean } }).__rec;
    if (!rec) return { frames: [], shifts: [] };
    rec.stop = true;
    return { frames: rec.frames, shifts: rec.shifts };
  });

export interface VisitEvents {
  console: { type: string; text: string; at: number }[];
  pageErrors: string[];
  failed: { url: string; error: string; method: string }[];
  badResponses: { url: string; status: number; method: string }[];
}

const collect = (page: Page): VisitEvents => {
  const events: VisitEvents = { console: [], pageErrors: [], failed: [], badResponses: [] };
  const started = Date.now();
  page.on('console', (m: ConsoleMessage) => {
    if (m.type() === 'error' || m.type() === 'warning') events.console.push({ type: m.type(), text: m.text().slice(0, 400), at: Date.now() - started });
  });
  page.on('pageerror', (e: Error) => events.pageErrors.push(String(e?.stack ?? e).slice(0, 600)));
  page.on('requestfailed', (r: Request) => events.failed.push({ url: r.url().replace(BASE, ''), error: r.failure()?.errorText ?? '', method: r.method() }));
  page.on('response', (r: Response) => {
    if (r.status() >= 400) events.badResponses.push({ url: r.url().replace(BASE, ''), status: r.status(), method: r.request().method() });
  });
  return events;
};

/** a screencast frame every ~80 ms from before navigation until stopped */
async function startScreencast(context: BrowserContext, page: Page, dir: string, everyMs = 80): Promise<{ stop: () => Promise<{ files: string[]; first: number; last: number }> }> {
  const { mkdirSync, writeFileSync: wf } = await import('node:fs');
  mkdirSync(dir, { recursive: true });
  const cdp = await context.newCDPSession(page);
  const files: string[] = [];
  let last = 0;
  let first = 0;
  let n = 0;
  cdp.on('Page.screencastFrame', (ev: { data: string; sessionId: number; metadata: { timestamp: number } }) => {
    const now = Date.now();
    if (!first) first = now;
    if (now - last >= everyMs) {
      last = now;
      n++;
      const file = resolve(dir, `f${String(n).padStart(3, '0')}_${now}.jpg`);
      wf(file, Buffer.from(ev.data, 'base64'));
      files.push(file);
    }
    void cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }).catch(() => undefined);
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 55, everyNthFrame: 1 });
  return {
    stop: async () => {
      await cdp.send('Page.stopScreencast').catch(() => undefined);
      return { files, first, last };
    },
  };
}

export interface VisitResult {
  page: Page;
  context: BrowserContext;
  guard: Guard;
  events: VisitEvents;
  raw: Record<string, unknown>;
  recorder: { frames: Record<string, unknown>[]; shifts: Record<string, unknown>[] };
  timing: { navStart: number; contentAt: number; settledAt: number; measuredAt: number };
  url: string;
  shot?: string;
  screencast?: { files: string[]; first: number; last: number };
}

export interface VisitOptions extends GuardOptions {
  /** query string to append to /app/<route> */
  query?: string;
  /** capture a screencast of the first open */
  frames?: boolean;
  /** whole-page screenshot path (PNG); omitted = no screenshot */
  shot?: string;
  framesDir?: string;
  /** extra settle time after quiet, ms */
  extra?: number;
  /** internal: this visit already retried after a bounced session */
  _retried?: boolean;
}

export const settle = async (page: Page, guard: Guard): Promise<{ contentAt: number; timedOut: boolean }> => {
  const start = Date.now();
  let seen = false;
  for (let attempt = 0; attempt < 2 && !seen; attempt++) {
    try {
      await page.locator(CONTENT_SELECTOR).first().waitFor({ state: 'attached', timeout: 25_000 });
      seen = true;
    } catch {
      if (attempt === 0) await page.waitForTimeout(2_000);
    }
  }
  // API quiet: nothing in flight for 450 ms (bounded)
  const deadline = Date.now() + 9_000;
  let quietSince = 0;
  while (Date.now() < deadline) {
    if (guard.inFlight() === 0) {
      if (!quietSince) quietSince = Date.now();
      if (Date.now() - quietSince > 450) break;
    } else {
      quietSince = 0;
    }
    await page.waitForTimeout(90);
  }
  await page.evaluate(() => document.fonts.ready).catch(() => undefined);
  await page.waitForTimeout(450);
  return { contentAt: start, timedOut: !seen };
};

export const installMeasureRuntime = (page: Page): Promise<void> => page.evaluate(installRuntime).then(() => undefined);

export async function visit(browser: Browser, route: string, vp: Viewpoint, options: VisitOptions = {}): Promise<VisitResult> {
  const state = await ensureSession(browser);
  const context = await browser.newContext({
    baseURL: BASE,
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
    // the STRING form, measured: `storageState: { path }` left this context
    // without cookies in Playwright 1.55.1 → every visit was anonymous → 401
    storageState: state,
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.dpr,
    colorScheme: vp.theme,
    reducedMotion: 'no-preference',
    serviceWorkers: 'block',
  });
  // the theme travels through sessionStorage (read at document start, before the app)
  await context.addInitScript((t) => sessionStorage.setItem('ui-audit.theme', t), vp.theme);
  await context.addInitScript(seedThemeInit);
  await context.addInitScript(recorderInit);
  const page = await context.newPage();
  const events = collect(page);
  const guard = await installGuard(page, options);
  const framesDir = options.framesDir ?? resolve(OUT, 'frames', `${route.replaceAll('/', '~') || '_root'}~${vp.name}`);
  const screencastHandle = options.frames ? await startScreencast(context, page, framesDir) : undefined;
  const navStart = Date.now();
  await page.goto(`/app/${route}${options.query ?? ''}`, { waitUntil: 'commit' });
  const settled = await settle(page, guard);
  if (page.url().includes('/login')) {
    await context.close();
    // the session died mid-run: sign in again and repeat this visit ONCE — never a loop
    if ((options as { _retried?: boolean })._retried) {
      throw new Error(`visit(${route}): bounced to /login twice — the session does not stick on ${page.url()}`);
    }
    console.log(`[session] ${route} bounced to ${page.url().replace(BASE, '')} → signing in again`);
    await relogin(browser);
    return visit(browser, route, vp, { ...options, _retried: true });
  }
  await installMeasureRuntime(page);
  const recorder = await readRecorder(page);
  const raw = (await page.evaluate(measurePage, { theme: vp.theme })) as Record<string, unknown>;
  // the repo's own gate (e2e/gates.ts, imported read-only): pinned column, fades, hint, phone column order
  raw.phoneTables = await page.evaluate(measurePhoneTables).catch(() => null);
  let shot: string | undefined;
  let screencast: VisitResult['screencast'];
  if (options.frames && screencastHandle) screencast = await screencastHandle.stop();
  if (options.shot) {
    await wholePageShot(page, vp, options.shot);
    shot = options.shot;
  }
  return { page, context, guard, events, raw, recorder, timing: { navStart, contentAt: settled.contentAt, settledAt: Date.now(), measuredAt: Date.now() }, url: page.url(), shot, screencast };
}

export const saveJson = (path: string, data: unknown): void => {
  writeFileSync(path, JSON.stringify(data));
};

/** whole page, the way the browser really laid it out: the viewport grows to the document's height */
export async function wholePageShot(page: Page, vp: Viewport, path: string, maxHeight = 9000): Promise<{ height: number; capped: boolean }> {
  await page.evaluate(() => document.fonts.ready).catch(() => undefined);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const h = Math.min(Math.max(vp.height, height), maxHeight);
  await page.setViewportSize({ width: vp.width, height: h });
  await page.waitForTimeout(450);
  await page.screenshot({ path, fullPage: false });
  await page.setViewportSize({ width: vp.width, height: vp.height });
  await page.waitForTimeout(150);
  return { height, capped: height > maxHeight };
}

/** a fresh context with the theme seeded and the guard installed, BEFORE any navigation (pass 2 drives many states through one context) */
export interface OpenOptions extends GuardOptions {
  /**
   * Serve the packed build's static files (chunks, styles, fonts, the sprite)
   * from public/app on the disk instead of through the dev server: the same
   * bytes, but no socket per file. Pass 1 does NOT use it — its first opens
   * go through the server like a user's would. The later passes reload pages
   * hundreds of times; on Windows the single-threaded server then runs out of
   * sockets (net::ERR_NO_BUFFER_SPACE, measured in Pass 1 under two workers).
   */
  staticFromDisk?: boolean;
}

export async function openContext(browser: Browser, vp: Viewpoint, options: OpenOptions = {}) {
  const state = await ensureSession(browser);
  const context = await browser.newContext({
    baseURL: BASE,
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
    storageState: state,
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.dpr,
    colorScheme: vp.theme,
    reducedMotion: 'no-preference',
    serviceWorkers: 'block',
  });
  await context.addInitScript((t) => sessionStorage.setItem('ui-audit.theme', t), vp.theme);
  await context.addInitScript(seedThemeInit);
  await context.addInitScript(recorderInit);
  if (options.staticFromDisk) {
    // only files that exist in the packed build; the /app/<route> documents still come from the server
    const PUBLIC = resolve(__dirname, '../../../public');
    await context.route(/\/app\/.+\.[a-z0-9]+(?:\?.*)?$/i, async (route) => {
      const file = resolve(PUBLIC, `.${decodeURIComponent(new URL(route.request().url()).pathname)}`);
      if (existsSync(file) && statSync(file).isFile()) await route.fulfill({ path: file }).catch(() => route.continue());
      else await route.continue();
    });
  }
  const page = await context.newPage();
  const events = collect(page);
  const guard = await installGuard(page, options);
  return { page, context, guard, events, hooks: options };
}
