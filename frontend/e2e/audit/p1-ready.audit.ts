import { test, type Browser } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { OUT, fileSafe, routesFromEnv, vpsFromEnv, type PageSpec, type Viewport } from './lib/env';
import { visit, settle, saveJson } from './lib/runner';
import { hoverSet, tabThrough, themeToggle } from './lib/interact';

/**
 * PASS 1 — every page, every viewpoint A–H, the READY state on a first open,
 * plus (on A and B) the pointer and keyboard passes and the theme switch.
 *
 * One test = one page. For each viewpoint a FRESH context: screencast frames
 * of the first open, the per-frame recorder, the raw measurement, console /
 * page errors / failed requests, the request ledger, a whole-page screenshot.
 * Then, on A (light 1280) and B (dark 1280):
 *   hover + press + release of every control        → data/inter/<p>__<vp>__hover.json
 *   Tab through the whole page with each focus ring  → data/inter/<p>__<vp>__focus.json
 *   the theme toggle, then a reload that is not seeded → data/inter/<p>__<vp>__theme.json
 *
 *   AUDIT_ROUTES=custodies,custodies/1 AUDIT_VPS=A,F AUDIT_SKIP_EXISTING=1 \
 *   npx playwright test -c e2e/audit/playwright.config.ts p1-ready
 */

const LIST_API: Record<string, string> = {
  treasury: 'treasury',
  custodies: 'custodies',
  transfers: 'custody-transfers',
  expenses: 'expenses',
  'expenses/edit-requests': 'expenses/edit-requests',
  'social-cases': 'social-cases',
  'hr/employees': 'hr/employees',
  'hr/salaries': 'hr/salaries',
  'procurement/purchase': 'purchase-requests',
  'procurement/maintenance': 'maintenance-requests',
  tasks: 'tasks',
  users: 'users',
};

/** the first id the list really has (GET only) — for when record 1 is missing */
const firstId = async (browserPage: import('@playwright/test').Page, route: string): Promise<string | null> => {
  const api = Object.keys(LIST_API)
    .sort((a, b) => b.length - a.length)
    .find((k) => route === k || route.startsWith(k + '/'));
  if (!api) return null;
  const response = await browserPage.request.get(`/api/v1/${LIST_API[api]}?per_page=3&sort=id&sort_dir=asc`);
  if (!response.ok()) return null;
  const json = (await response.json()) as { data?: { id?: number }[] };
  return json.data?.[0]?.id ? String(json.data[0].id) : null;
};

async function capture(browser: Browser, specIn: PageSpec, vp: Viewport, extras: boolean): Promise<void> {
  const base = `${fileSafe(specIn.route)}__${vp.name}`;
  const dataPath = resolve(OUT, 'data/ready', `${base}.json`);
  if (process.env.AUDIT_SKIP_EXISTING === '1' && existsSync(dataPath)) return;
  const shotPath = resolve(OUT, 'shots/ready', `${base}.png`);
  const started = Date.now();
  let spec = specIn;
  let result = await visit(browser, spec.route, vp, { frames: true, shot: shotPath });
  let fallback: unknown = null;
  // record 1 missing → the first id the list has (said in the report)
  if (spec.record) {
    const errorLocator = result.page.locator('main .error-state');
    const errorText = (await errorLocator.count()) ? await errorLocator.first().innerText().catch(() => '') : '';
    if (errorText) {
      const alt = await firstId(result.page, spec.route);
      await result.context.close();
      if (!alt) throw new Error(`${spec.route}: the page shows an error state and the list has no id to use instead`);
      spec = { ...spec, route: spec.route.replace(/\/1(?=\/|$)/, `/${alt}`), record: alt };
      result = await visit(browser, spec.route, vp, { frames: true, shot: shotPath });
      fallback = { tried: specIn.route, used: spec.route, errorSeen: errorText.slice(0, 200) };
    }
  }
  const { guard, events } = result;
  for (let i = 0; i < 15 && guard.inFlight() > 0; i++) await result.page.waitForTimeout(200);
  guard.finalize();
  const data = {
    route: specIn.route,
    routeUsed: spec.route,
    record: spec.record,
    recordFallback: fallback,
    kind: spec.kind,
    vp: { name: vp.name, theme: vp.theme, width: vp.width, height: vp.height, dpr: vp.dpr, label: vp.label },
    url: result.url,
    timing: { ...result.timing, total: Date.now() - started },
    events,
    // the request ledger: every API call by name; the static files only as a count (and any that failed)
    ledger: guard.ledger.filter((e) => !e.path.startsWith('/app/')).map((e) => ({ m: e.method, p: e.path + e.search, k: e.kind, s: e.status, n: e.note })),
    staticRequests: {
      total: guard.ledger.filter((e) => e.path.startsWith('/app/')).length,
      notOk: guard.ledger.filter((e) => e.path.startsWith('/app/') && (e.kind !== 'forward' || e.status !== 200)).map((e) => ({ m: e.method, p: e.path, k: e.kind, s: e.status, n: e.note })),
    },
    writes: guard.writes,
    recorder: result.recorder,
    screencast: result.screencast ? { frames: result.screencast.files.length, first: result.screencast.first, last: result.screencast.last, dir: resolve(OUT, 'frames', `${fileSafe(spec.route)}~${vp.name}`) } : null,
    shot: result.shot,
    raw: result.raw,
  };
  saveJson(dataPath, data);
  const m = result.raw.meta as Record<string, unknown>;
  const line = `[ready] ${(spec.route || '/').padEnd(32)} [${vp.name}] ${String(m.theme).padEnd(5)} ${String(m.docW)}×${String(m.docH)} console:${events.console.length} pageErr:${events.pageErrors.length} failed:${events.failed.length} bad:${events.badResponses.length} writes:${guard.writes.length} ${data.timing.total}ms${fallback ? ` (record → ${(fallback as { used: string }).used})` : ''}`;
  const extrasLog: string[] = [];
  if (extras) {
    const t1 = Date.now();
    const hover = await hoverSet(result.page, {});
    saveJson(resolve(OUT, 'data/inter', `${base}__hover.json`), { route: spec.route, vp: vp.name, theme: vp.theme, url: result.url, ...hover });
    extrasLog.push(`hover ${hover.rows.length}/${hover.total} in ${Date.now() - t1}ms`);
    const t2 = Date.now();
    const focusDir = resolve(OUT, 'shots/focus', `${fileSafe(spec.route)}~${vp.name}`);
    mkdirSync(focusDir, { recursive: true });
    const tabs = await tabThrough(result.page, { cropDir: focusDir });
    saveJson(resolve(OUT, 'data/inter', `${base}__focus.json`), { route: spec.route, vp: vp.name, theme: vp.theme, ...tabs });
    extrasLog.push(`tab ${tabs.steps.length} stops (wrapped ${tabs.wrapped}) in ${Date.now() - t2}ms`);
    const t3 = Date.now();
    const theme = await themeToggle(result.page, result.guard);
    saveJson(resolve(OUT, 'data/inter', `${base}__theme.json`), { route: spec.route, vp: vp.name, theme: vp.theme, ...theme });
    extrasLog.push(`theme → ${theme.to}, stored ${String(theme.stored)} in ${Date.now() - t3}ms`);
  }
  console.log(`${line}  ${extrasLog.join(' | ')}`);
  guard.dispose();
  await settle(result.page, guard).catch(() => undefined);
  await result.context.close();
}

test.describe('pass 1 — ready state, every viewpoint', () => {
  for (const spec of routesFromEnv()) {
    for (const vp of vpsFromEnv(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'])) {
      test(`P1 ${spec.route || '/'} [${vp.name}]`, async ({ browser }) => {
        await capture(browser, spec, vp, vp.name === 'A' || vp.name === 'B');
      });
    }
  }
});
