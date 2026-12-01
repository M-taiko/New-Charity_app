import type { Browser, Page, Route } from '@playwright/test';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import { BASE, EMAIL, OUT, PASSWORD } from './env';

/**
 * THE REQUEST GUARD (brief §2). One handler for every request the page makes.
 *
 *   GET / HEAD / OPTIONS .......... forwarded (the brief: "GET requests pass
 *                                   through") — except the GET routes that
 *                                   write an audit row or produce a file
 *                                   server-side (…/export, …/payslip,
 *                                   …/download-attachment): answered here
 *                                   with a fake file, never forwarded.
 *   POST /api/v1/auth/login        forwarded — the brief's only two
 *   POST /api/v1/auth/logout       exceptions.
 *   EVERYTHING ELSE non-GET ........ NEVER forwarded. Answered from the test
 *                                   side with a mock (or by the test's own
 *                                   handler). That includes
 *                                   POST /broadcasts/active: the repo's own
 *                                   helper lets it through because it only
 *                                   reads, but the brief names two exceptions
 *                                   and this is not one of them.
 *   non-GET outside the API ....... aborted.
 *
 * Every decision is written to a ledger that the audit stores with each visit.
 */

export interface LedgerEntry {
  readonly seq: number;
  readonly at: number;
  readonly method: string;
  readonly url: string;
  /** path after /api/v1 (or the raw path when it is not an API call) */
  readonly path: string;
  readonly search: string;
  readonly kind: 'forward' | 'forward-session' | 'mock' | 'blocked';
  readonly status?: number;
  readonly note?: string;
}

export interface WriteAttempt {
  readonly method: string;
  readonly path: string;
  readonly body: string;
  readonly at: number;
}

export interface GuardOptions {
  /** what POST /broadcasts/active is answered with (default: no broadcast) */
  readonly activeBroadcast?: unknown;
  /**
   * A GET the test wants to answer itself. Return true after fulfilling it.
   * Return false (or nothing) and the guard forwards it.
   */
  readonly onGet?: (route: Route, path: string, search: string) => Promise<boolean>;
  /**
   * A write the test wants to answer itself. If it throws or does not fulfil
   * the route, the guard still fulfils it with the generic mock — a write can
   * never fall through to the network.
   */
  readonly onWrite?: (route: Route, write: WriteAttempt) => Promise<void>;
}

export interface Guard {
  readonly ledger: LedgerEntry[];
  readonly writes: WriteAttempt[];
  /** API GETs in flight right now (forwarded, not yet answered) */
  inFlight(): number;
  /** JSON bodies of answered API GETs, by path+search — the real shapes the
   *  mocks for empty / changed states are built from */
  readonly responses: Map<string, unknown>;
  /** last list `meta` by path */
  readonly metas: Map<string, unknown>;
  dispose(): void;
}

/** GET routes that write on the server (an audit-log row) or stream a file */
const SIDE_EFFECT_GET = /\/(export|payslip|download-attachment|print)(\?|$)/;

/** what every intercepted write is answered with, unless the test says otherwise */
export const MOCK_MESSAGE = 'استجابة محاكاة من المدقّق — لم يصل أي طلب إلى الخادم';

export const genericWriteAnswer = (): string =>
  JSON.stringify({ data: null, message: MOCK_MESSAGE, level: 'success' });

let seq = 0;

export async function installGuard(page: Page, options: GuardOptions = {}): Promise<Guard> {
  const ledger: LedgerEntry[] = [];
  const writes: WriteAttempt[] = [];
  const responses = new Map<string, unknown>();
  const metas = new Map<string, unknown>();
  let inFlight = 0;

  const apiPathOf = (url: URL): string => url.pathname.replace(/^\/api\/v1/, '');

  await page.route('**/*', async (route: Route) => {
    const request = route.request();
    const method = request.method();
    const url = new URL(request.url());
    const isApi = url.pathname.startsWith('/api/');
    const path = apiPathOf(url);
    const entry = (kind: LedgerEntry['kind'], note?: string): LedgerEntry => ({
      seq: ++seq,
      at: Date.now(),
      method,
      url: `${url.pathname}${url.search}`,
      path,
      search: url.search,
      kind,
      note,
    });

    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      if (isApi && SIDE_EFFECT_GET.test(url.pathname)) {
        // never reaches the server: a small fake file
        ledger.push(entry('mock', 'GET with a server-side side effect (export / payslip / download)'));
        await route
          .fulfill({ status: 200, contentType: 'text/plain', headers: { 'content-disposition': 'attachment; filename="ui-audit-mock.txt"' }, body: 'UI audit mock export — nothing was requested from the server.\n' })
          .catch(() => undefined);
        return;
      }
      if (isApi && options.onGet) {
        try {
          if (await options.onGet(route, path, url.search)) {
            ledger.push(entry('mock', 'answered by the test'));
            return;
          }
        } catch (error) {
          // a broken test handler must not open a hole: answer, never forward
          ledger.push(entry('mock', `the test's GET handler threw (${String(error).slice(0, 80)})`));
          await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'ui-audit: test handler failed' }) }).catch(() => undefined);
          return;
        }
      }
      inFlight++;
      ledger.push(entry('forward'));
      void route.continue().catch(() => undefined);
      return;
    }

    // ── everything below is a WRITE ────────────────────────────────────────
    if (isApi && (path === '/auth/login' || path === '/auth/logout')) {
      ledger.push(entry('forward-session', 'the brief\'s exception: the session'));
      await route.continue().catch(() => undefined);
      return;
    }
    if (!isApi) {
      ledger.push(entry('blocked', 'a non-GET request outside the API — aborted'));
      await route.abort('blockedbyclient').catch(() => undefined);
      return;
    }

    const write: WriteAttempt = { method, path, body: request.postData() ?? '', at: Date.now() };
    writes.push(write);

    if (path === '/broadcasts/active') {
      ledger.push(entry('mock', 'a read sent as POST — answered from the test side, not forwarded'));
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: options.activeBroadcast ?? null }) }).catch(() => undefined);
      return;
    }

    if (options.onWrite) {
      try {
        await options.onWrite(route, write);
        ledger.push(entry('mock', 'answered by the test'));
        return;
      } catch (error) {
        ledger.push(entry('mock', `the test's write handler threw (${String(error).slice(0, 80)}) — generic mock sent`));
        await route.fulfill({ status: 200, contentType: 'application/json', body: genericWriteAnswer() }).catch(() => undefined);
        return;
      }
    }
    ledger.push(entry('mock', 'write intercepted — generic mock sent'));
    await route.fulfill({ status: 200, contentType: 'application/json', body: genericWriteAnswer() }).catch(() => undefined);
  });

  const onResponse = (response: import('@playwright/test').Response): void => {
    const request = response.request();
    const method = request.method();
    const url = new URL(response.url());
    const key = `${url.pathname.replace(/^\/api\/v1/, '')}${url.search}`;
    // the ledger line of this request (writes and mocks are answered, only forwarded ones get a response)
    const entry = ledger.find((e) => e.method === method && `${e.path}${e.search}` === key && e.status === undefined && (e.kind === 'forward' || e.kind === 'forward-session'));
    if (entry) {
      (entry as { status?: number }).status = response.status();
    }
    // every GET counts, static files included: inFlight is "requests the page is waiting for"
    if (method !== 'GET') return;
    inFlight = Math.max(0, inFlight - 1);
    if (!response.url().includes('/api/')) return;
    void response
      .json()
      .then((json) => {
        responses.set(`${key}#${responses.size}`, json);
        if (json && typeof json === 'object' && 'meta' in json) {
          metas.set(`${url.pathname.replace(/^\/api\/v1/, '')}${url.search}`, (json as { meta: unknown }).meta);
        }
      })
      .catch(() => undefined);
  };
  const onRequestFailed = (request: import('@playwright/test').Request): void => {
    const url = new URL(request.url());
    const key = `${url.pathname.replace(/^\/api\/v1/, '')}${url.search}`;
    const entry = ledger.find((e) => e.method === request.method() && `${e.path}${e.search}` === key && e.status === undefined && (e.kind === 'forward' || e.kind === 'forward-session'));
    if (entry) {
      // never answered (the page closed, the connection dropped): status 0, never "unknown"
      (entry as { status?: number }).status = 0;
      (entry as { note?: string }).note = `not answered: ${request.failure()?.errorText ?? 'failed'}`;
    }
    if (request.method() === 'GET') {
      inFlight = Math.max(0, inFlight - 1);
    }
  };
  page.on('response', onResponse);
  page.on('requestfailed', onRequestFailed);

  return {
    ledger,
    writes,
    responses,
    metas,
    inFlight: () => inFlight,
    /** call right before the ledger is read: a forwarded request with no answer yet is stamped, never left "unknown" */
    finalize: () => {
      for (const e of ledger) {
        if ((e.kind === 'forward' || e.kind === 'forward-session') && e.status === undefined) {
          (e as { status?: number }).status = 0;
          (e as { note?: string }).note = 'never answered before the page closed';
        }
      }
    },
    dispose: () => {
      page.removeListener('response', onResponse);
      page.removeListener('requestfailed', onRequestFailed);
    },
  };
}

/** logs in through the real form (the one POST the brief allows) and stores the session */
export async function loginAndStore(browser: Browser): Promise<string> {
  const dir = resolve(OUT, 'auth');
  mkdirSync(dir, { recursive: true });
  const file = resolve(dir, `state-${process.pid}.json`);
  const context = await browser.newContext({ baseURL: BASE, locale: 'ar-EG' });
  // the audit shares the machine with whatever else runs on it: a slow machine must not turn into a failed sign-in
  // (and into another sign-in request on the retry)
  context.setDefaultTimeout(120_000);
  context.setDefaultNavigationTimeout(180_000);
  const page = await context.newPage();
  const guard = await installGuard(page);
  await page.goto('/app/login', { waitUntil: 'domcontentloaded' });
  await page.locator('input[type="email"]').waitFor({ state: 'visible', timeout: 120_000 });
  await page.fill('input[type="email"]', EMAIL);
  await page.fill('input[type="password"]', PASSWORD);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/dashboard/, { timeout: 180_000 });
  await page.locator('.sidebar__link').first().waitFor({ state: 'visible', timeout: 180_000 });
  await context.storageState({ path: file });
  const sessionWrites = guard.ledger.filter((e) => e.kind === 'forward-session');
  await context.close();
  console.log(`[session] signed in as ${EMAIL}; forwarded session requests: ${sessionWrites.map((e) => `${e.method} ${e.path}`).join(', ')}`);
  return file;
}
