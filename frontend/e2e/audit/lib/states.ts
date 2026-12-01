import type { Page, Route } from '@playwright/test';
import { BASE, OUT } from './env';
import { settle, installMeasureRuntime } from './runner';
import { enumerateTargets, overlaysNow, dialogNow, measurePage } from './measure';
import { prepTarget } from './interact-inpage';

/**
 * Pass 2 helpers: the states the real data does not have, produced from the
 * test side of the request guard (brief §2: "answer the list/detail GET from
 * the test side instead of creating anything").
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

/** API GETs that are the shell's own and are never replaced by a state mock */
export const SHELL_GET = /^\/(me|lookups|notifications\/poll|chat\/poll|dashboard\/layout)$/;

// ── /me with abilities set to false (brief §4, state 11) ─────────────────────
export interface Profile {
  readonly roles: string[];
  readonly permissions: string[];
  readonly on: string[];
}
const ALL = ['may_spend', 'may_manage_treasury', 'may_approve_custody', 'may_create_custody', 'may_transfer_custody', 'may_direct_spend', 'may_manage_expense_items', 'may_view_all_records', 'may_view_all_expenses', 'may_manage_users', 'may_manage_settings', 'may_manage_social_cases', 'may_review_social_case', 'may_add_comments', 'owns_custody', 'is_supervisor', 'is_agent', 'is_manager', 'is_accountant', 'is_researcher'];
export const PROFILES: Record<string, Profile> = {
  allFalse: { roles: [], permissions: [], on: [] },
  agent: { roles: ['مندوب'], permissions: ['spend_money', 'add_comments'], on: ['may_spend', 'may_add_comments', 'owns_custody', 'is_agent'] },
  researcher: { roles: ['باحث اجتماعي'], permissions: ['add_comments', 'view_reports'], on: ['may_add_comments', 'may_manage_social_cases', 'is_researcher'] },
  accountant: { roles: ['محاسب'], permissions: ['manage_treasury', 'approve_custody', 'approve_custody_transfer', 'view_reports', 'view_all_records', 'view_all_expenses'], on: ['may_manage_treasury', 'may_approve_custody', 'may_transfer_custody', 'may_view_all_records', 'may_view_all_expenses', 'is_accountant'] },
};

/** answers GET /me with the profile's abilities — every other request passes */
export const meOverride = (profile: Profile) => async (route: Route, path: string): Promise<boolean> => {
  if (path !== '/me') return false;
  const real = await route.fetch();
  const json = (await real.json()) as Any;
  json.data.abilities = Object.fromEntries(ALL.map((k) => [k, profile.on.includes(k)]));
  json.data.roles = profile.roles;
  json.data.permissions = profile.permissions;
  await route.fulfill({ response: real, json });
  return true;
};

// ── list / detail GETs, answered from the test side ──────────────────────────
/** every array in the payload emptied — "no record at all" */
export const emptyJson = (json: Any): void => {
  if (!json || typeof json !== 'object') return;
  if (Array.isArray(json.data)) {
    json.data = [];
    if (json.meta) json.meta = { ...json.meta, total: 0, last_page: 1, from: null, to: null, summary: undefined };
    return;
  }
  const walk = (o: Any, depth: number): void => {
    if (!o || typeof o !== 'object' || depth > 3) return;
    for (const [k, v] of Object.entries(o)) {
      if (Array.isArray(v)) {
        if (v.length && typeof v[0] === 'object') o[k] = [];
      } else if (v && typeof v === 'object') walk(v, depth + 1);
    }
  };
  walk(json.data, 0);
  if (json.meta) json.meta = { ...json.meta, total: 0, last_page: 1, from: null, to: null, summary: undefined };
};

/**
 * A GET hook that rewrites list / detail answers. `edit` returns false to let
 * the real answer through untouched. Only requests whose answer is an object
 * or array are touched; `SHELL_GET` never is.
 */
export const listOverride = (edit: (json: Any, path: string) => boolean | void, match: (path: string) => boolean = () => true) => async (route: Route, path: string): Promise<boolean> => {
  if (SHELL_GET.test(path) || !match(path)) return false;
  let real;
  try {
    real = await route.fetch();
  } catch {
    return false;
  }
  if (!(real.headers()['content-type'] ?? '').includes('json')) {
    await route.fulfill({ response: real });
    return true;
  }
  const json = await real.json();
  if (!json || typeof json !== 'object') {
    await route.fulfill({ response: real, json });
    return true;
  }
  const changed = edit(json, path);
  if (changed === false) {
    await route.fulfill({ response: real });
    return true;
  }
  await route.fulfill({ response: real, json });
  return true;
};

/** the server failing: every non-shell API GET answers 500 while armed */
export const failApi = (): { handler: (route: Route, path: string) => Promise<boolean>; disarm: () => void; hits: string[] } => {
  let armed = true;
  const hits: string[] = [];
  return {
    hits,
    disarm: () => {
      armed = false;
    },
    handler: async (route, path) => {
      if (!armed || SHELL_GET.test(path)) return false;
      hits.push(path);
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'محاكاة خطأ في الخادم (تدقيق الواجهة)' }) });
      return true;
    },
  };
};

// ── what the page shows right now ────────────────────────────────────────────
export interface Snap {
  url: string;
  hash: number;
  len: number;
  rows: number;
  pager: string | null;
  report: string | null;
  overlays: Any[];
  toasts: string[];
  empty: string[];
  errors: string[];
  active: string;
  expanded: Record<string, string | null>;
  checked: Record<string, boolean>;
  chips: string[];
  statusChip: string | null;
  title: string | null;
}
export const snap = async (page: Page): Promise<Snap> => {
  await installMeasureRuntime(page);
  const s = (await page.evaluate(() => {
    const main = document.querySelector('main');
    const text = (main?.innerText ?? '').replace(/\s+/g, ' ');
    let h = 0;
    for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
    const A = (window as Any).__uiAudit;
    const expanded: Record<string, string | null> = {};
    const checked: Record<string, boolean> = {};
    for (const el of document.querySelectorAll('[aria-expanded]')) expanded[A.desc(el)] = el.getAttribute('aria-expanded');
    for (const el of document.querySelectorAll('input[type=checkbox], input[type=radio]')) checked[A.desc(el)] = (el as HTMLInputElement).checked;
    const pager = document.querySelector('.p-paginator');
    const report = pager?.querySelector('.p-paginator-current');
    return {
      url: location.pathname + location.search,
      hash: h,
      len: text.length,
      rows: [...document.querySelectorAll('.p-datatable-tbody > tr')].filter((tr) => tr.querySelectorAll('td').length >= 4).length,
      pager: pager ? (pager.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) : null,
      report: report ? (report.textContent ?? '').replace(/\s+/g, ' ').trim() : null,
      toasts: [...document.querySelectorAll('.toast-host__item')].map((t) => (t.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 120)),
      empty: [...document.querySelectorAll('main .empty-state')].map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)),
      errors: [...document.querySelectorAll('main .error-state, .error-state--page')].map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)),
      active: document.activeElement && document.activeElement !== document.body ? A.desc(document.activeElement) : 'body',
      expanded,
      checked,
      chips: [...document.querySelectorAll('.table-filters__chip')].map((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim()),
      statusChip: [...document.querySelectorAll('.filter-chips__chip--active')].map((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim())[0] ?? null,
      title: (document.querySelector('main .page-header__title')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80),
    };
  })) as Omit<Snap, 'overlays'>;
  return { ...s, overlays: (await page.evaluate(overlaysNow)) as Any[] };
};

/** the difference between two snapshots, in words */
export const diff = (a: Snap, b: Snap): string[] => {
  const out: string[] = [];
  if (a.url !== b.url) out.push(`address → ${b.url}`);
  if (a.rows !== b.rows) out.push(`rows ${a.rows} → ${b.rows}`);
  if (a.pager !== b.pager) out.push(`pager "${a.pager}" → "${b.pager}"`);
  if (a.title !== b.title) out.push(`title "${a.title}" → "${b.title}"`);
  if (JSON.stringify(a.expanded) !== JSON.stringify(b.expanded)) out.push(`aria-expanded changed: ${Object.entries({ ...a.expanded, ...b.expanded }).filter(([k, v]) => b.expanded[k] !== v || a.expanded[k] !== b.expanded[k]).map(([k]) => `${k}: ${a.expanded[k]} → ${b.expanded[k]}`).join('; ')}`);
  if (JSON.stringify(a.checked) !== JSON.stringify(b.checked)) out.push('a checkbox / radio changed');
  if (JSON.stringify(a.chips) !== JSON.stringify(b.chips)) out.push(`filter chips ${JSON.stringify(a.chips)} → ${JSON.stringify(b.chips)}`);
  if (a.statusChip !== b.statusChip) out.push(`status chip "${a.statusChip}" → "${b.statusChip}"`);
  for (const t of b.toasts) if (!a.toasts.includes(t)) out.push(`toast "${t}"`);
  for (const e of b.empty) if (!a.empty.includes(e)) out.push(`empty state "${e.slice(0, 80)}"`);
  for (const e of b.errors) if (!a.errors.includes(e)) out.push(`error state "${e.slice(0, 80)}"`);
  const oa = a.overlays.map((o) => `${o.type}:${o.el}`);
  const ob = b.overlays.map((o) => `${o.type}:${o.el}`);
  if (JSON.stringify(oa) !== JSON.stringify(ob)) out.push(`overlays [${oa.join(', ')}] → [${ob.join(', ')}]`);
  if (a.hash !== b.hash && !out.some((x) => /^(rows|pager|overlays|empty state|error state|address)/.test(x))) out.push(`main text changed (${a.len} → ${b.len} chars)`);
  return out;
};

// ── driving ──────────────────────────────────────────────────────────────────
export interface Hit {
  cx: number;
  cy: number;
  self: boolean;
  hit: string | null;
  vh: number;
  vw: number;
}
export const aim = async (page: Page, target: number | { id?: number; path?: string; el?: string }): Promise<Hit | null> => {
  const id = typeof target === 'number' ? target : (target.id ?? 0);
  // a document that was loaded by a fast reset has no runtime yet
  await installMeasureRuntime(page);
  return (await page.evaluate(prepTarget, typeof target === 'number' ? target : { id: target.id, path: target.path, el: target.el })) as Hit | null;
};

export const shootJpeg = async (page: Page, path: string): Promise<void> => {
  await page.screenshot({ path, type: 'jpeg', quality: 55 }).catch(() => undefined);
};

/** content on screen and the API quiet — what a reset between two clicks needs (the full settle also waits for fonts) */
export const settleFast = async (page: Page, guard: { inFlight(): number }): Promise<void> => {
  try {
    await page.locator('app-page-header, .error-state, .empty-state, .ledger-table, .form-section, .stat-tile, .chat, form').first().waitFor({ state: 'attached', timeout: 20_000 });
  } catch {
    await page.waitForTimeout(500);
  }
  const deadline = Date.now() + 6000;
  let quiet = 0;
  while (Date.now() < deadline) {
    quiet = guard.inFlight() === 0 ? quiet + 50 : 0;
    if (quiet >= 250) break;
    await page.waitForTimeout(50);
  }
  await page.waitForTimeout(120);
};

export const gotoSettle = async (page: Page, url: string, guard: { inFlight(): number }): Promise<void> => {
  // accepts "/app/custodies", "custodies?tab=x" or an absolute address
  const target = url.startsWith('http') ? url : url.startsWith('/app/') ? `${BASE}${url}` : `${BASE}/app/${url}`;
  await page.goto(target, { waitUntil: 'commit' });
  await settle(page, guard);
  await installMeasureRuntime(page);
};

/** every overlay closed: Escape, then a click on a free spot, twice */
export const closeAll = async (page: Page): Promise<void> => {
  for (let i = 0; i < 4; i++) {
    const open = (await page.evaluate(overlaysNow)) as Any[];
    if (!open.some((o) => o.type !== 'tooltip')) return;
    const panel = open.find((o) => o.type === 'panel');
    if (panel) {
      // the filters panel, the views panel and the bell panel close by their own button, else by a click elsewhere
      const toggles = ['app-table-filters button.p-button', 'app-table-views button.p-button', '.notification-bell > button'];
      let closed = false;
      for (const sel of toggles) {
        const b = page.locator(sel).first();
        if ((await b.count()) && (await b.getAttribute('aria-expanded')) !== null) { await b.click({ timeout: 1200 }).catch(() => undefined); closed = true; break; }
      }
      await page.waitForTimeout(250);
      if (!closed || ((await page.evaluate(overlaysNow)) as Any[]).some((o) => o.type === 'panel')) {
        await page.mouse.click(3, 70).catch(() => undefined);
        await page.waitForTimeout(250);
      }
      continue;
    }
    if (open.some((o) => o.type === 'dialog')) {
      const close = open.find((o) => o.type === 'dialog' && o.close)?.close;
      if (close) {
        await page.mouse.click(close.x + close.w / 2, close.y + close.h / 2).catch(() => undefined);
      } else {
        await page.keyboard.press('Escape');
      }
    } else {
      await page.keyboard.press('Escape');
    }
    await page.waitForTimeout(250);
    const still = (await page.evaluate(overlaysNow)) as Any[];
    if (still.some((o) => o.type !== 'tooltip')) {
      await page.mouse.click(3, 3).catch(() => undefined);
      await page.waitForTimeout(250);
    }
  }
};

/** the interactive controls of the page's content, sampled like the pointer pass (first two and last of a repeated kind) */
export const sampledTargets = async (page: Page, root?: string): Promise<Any[]> => {
  await installMeasureRuntime(page);
  const all = (await page.evaluate(enumerateTargets, { root })) as Any[];
  const strip = (el: string): string => String(el).replace(/\[\d+\]/g, '').replace(/#\w[\w-]*/g, '');
  const bySig = new Map<string, Any[]>();
  for (const t of all) bySig.set(`${strip(t.el)}|${t.kind}`, [...(bySig.get(`${strip(t.el)}|${t.kind}`) ?? []), t]);
  const picked: Any[] = [];
  for (const list of bySig.values()) picked.push(...(list.length > 3 ? [list[0], list[1], list[list.length - 1]] : list));
  picked.sort((a, b) => a.y - b.y || a.x - b.x);
  return picked;
};

export const measureAll = async (page: Page, theme: string): Promise<Any> => (await page.evaluate(measurePage, { theme })) as Any;

export const dialogInfo = async (page: Page): Promise<Any> => (await page.evaluate(dialogNow)) as Any;

export { OUT };
