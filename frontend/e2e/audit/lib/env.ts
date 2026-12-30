import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * UI-UX audit (2026-11-27) — shared constants.
 *
 * Everything the audit writes goes under OUT (frontend/e2e/screenshots is
 * already git-ignored, so no existing file and no tracked path is touched).
 * The scripts in this folder are named *.audit.ts on purpose: the repo's own
 * Playwright config (testDir e2e/) does not match them, so `npm run e2e`
 * never runs the audit by accident. Run them with:
 *   cd frontend && npx playwright test -c e2e/audit/playwright.config.ts
 */

/** the app under audit. NOT :8000 — see the report's guard section: the :8000
 *  instance was started by an earlier agent session and its request log is
 *  not readable; the audit runs against the auditor's own instance of the
 *  same repo / same database / same packed build, whose log IS captured. */
export const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:8010';

export const AUDIT_DIR = resolve(__dirname, '..');
export const FRONTEND = resolve(__dirname, '../../..');
export const OUT = resolve(FRONTEND, 'e2e/screenshots/ui-audit');
export const DOCS_AUDITS = resolve(FRONTEND, '../docs/audits');
export const REPORT_MD = resolve(DOCS_AUDITS, 'UI-UX-AUDIT.md');
export const FINDINGS_JSON = resolve(DOCS_AUDITS, 'ui-audit-findings.json');
export const PROGRESS_MD = resolve(DOCS_AUDITS, 'UI-UX-AUDIT-PROGRESS.md');

for (const dir of ['data/ready', 'data/inter', 'data/states', 'data/shell', 'data/analyzed', 'shots/ready', 'shots/state', 'shots/shell', 'shots/findings', 'frames', 'logs', 'auth', 'pw']) {
  mkdirSync(resolve(OUT, dir), { recursive: true });
}

export const SERVER_LOG = resolve(OUT, 'server-8010.log');

export type Theme = 'light' | 'dark';

export interface Viewpoint {
  readonly name: string;
  readonly theme: Theme;
  readonly width: number;
  readonly height: number;
  readonly dpr: number;
  /** one line for the report */
  readonly label: string;
}

/**
 * A–G of the brief. C/D keep the 800px height of A/B so that only the width
 * differs. G (browser zoom 125% in a 1280×800 window) is what the browser
 * itself does at that zoom: a 1024×640 CSS viewport at devicePixelRatio 1.25.
 */
export const VIEWPOINTS: readonly Viewpoint[] = [
  { name: 'A', theme: 'light', width: 1280, height: 800, dpr: 1, label: 'light 1280' },
  { name: 'B', theme: 'dark', width: 1280, height: 800, dpr: 1, label: 'dark 1280' },
  { name: 'C', theme: 'light', width: 1024, height: 800, dpr: 1, label: 'light 1024' },
  { name: 'D', theme: 'dark', width: 1024, height: 800, dpr: 1, label: 'dark 1024' },
  { name: 'E', theme: 'light', width: 360, height: 800, dpr: 1, label: 'light 360' },
  { name: 'F', theme: 'dark', width: 360, height: 800, dpr: 1, label: 'dark 360' },
  { name: 'G', theme: 'light', width: 1024, height: 640, dpr: 1.25, label: 'zoom 125% light' },
  { name: 'H', theme: 'dark', width: 1024, height: 640, dpr: 1.25, label: 'zoom 125% dark' },
];

export const vpByName = (name: string): Viewpoint => {
  const vp = VIEWPOINTS.find((v) => v.name === name);
  if (!vp) throw new Error(`no viewpoint ${name}`);
  return vp;
};

export type PageKind = 'list' | 'detail' | 'form' | 'report' | 'dashboard' | 'other' | 'error';

export interface PageSpec {
  /** without the /app/ prefix */
  readonly route: string;
  readonly kind: PageKind;
  /** the id the route shows, when it is a record page (":id" → the number used) */
  readonly record?: string;
  /** not in the brief's list — found by re-reading the route files */
  readonly extra?: boolean;
}

const KIND: Record<string, PageKind> = {
  dashboard: 'dashboard',
  treasury: 'list', 'treasury/new': 'form', 'treasury/transfer': 'form',
  custodies: 'list', 'custodies/new': 'form', 'custodies/mine': 'list', 'custodies/mine/movements': 'list',
  'custodies/movements': 'list', 'custodies/return-requests': 'list', 'custodies/tracking': 'list',
  transfers: 'list', 'transfers/new': 'form',
  expenses: 'list', 'expenses/new': 'form', 'expenses/mine': 'list', 'expenses/edit-requests': 'list',
  directions: 'list',
  'social-cases': 'list', 'social-cases/new': 'form', 'social-cases/mine': 'list',
  hr: 'dashboard', 'hr/employees': 'list', 'hr/employees/new': 'form', 'hr/attendance': 'list',
  'hr/kpi': 'form', 'hr/salaries': 'list', 'hr/salary-history': 'list',
  'procurement/purchase': 'list', 'procurement/purchase/new': 'form', 'procurement/maintenance': 'list',
  'procurement/maintenance/new': 'form', 'procurement/suppliers': 'list',
  tasks: 'list', 'tasks/new': 'form',
  chat: 'other', notifications: 'list', broadcasts: 'list', activity: 'list', 'activity/mine': 'list',
  users: 'list', 'users/new': 'form', settings: 'form', profile: 'form',
  forbidden: 'error', 'not-found': 'error',
  reports: 'dashboard',
};

/** the brief's 73 routes, in its order, plus what the route files add */
export const PAGES: readonly PageSpec[] = [
  'dashboard',
  'treasury', 'treasury/new', 'treasury/transfer', 'treasury/1', 'treasury/1/edit',
  'custodies', 'custodies/new', 'custodies/mine', 'custodies/mine/movements',
  'custodies/movements', 'custodies/return-requests', 'custodies/tracking',
  'custodies/1', 'custodies/1/edit',
  'transfers', 'transfers/new', 'transfers/1',
  'expenses', 'expenses/new', 'expenses/mine', 'expenses/1', 'expenses/1/edit',
  'expenses/edit-requests', 'expenses/edit-requests/1', 'expenses/1/edit-request',
  'directions',
  'reports/agents-balance', 'reports/case-expenses', 'reports/directions',
  'reports/governorates', 'reports/items', 'reports/reconciliation', 'reports/researchers',
  'social-cases', 'social-cases/new', 'social-cases/mine', 'social-cases/1', 'social-cases/1/edit',
  'hr', 'hr/employees', 'hr/employees/new', 'hr/employees/1/edit', 'hr/employees/1/salaries',
  'hr/attendance', 'hr/kpi', 'hr/salaries', 'hr/salaries/1', 'hr/salaries/1/edit', 'hr/salary-history',
  'procurement/purchase', 'procurement/purchase/new', 'procurement/purchase/1',
  'procurement/maintenance', 'procurement/maintenance/new', 'procurement/maintenance/1',
  'procurement/suppliers',
  'tasks', 'tasks/new', 'tasks/1',
  'chat', 'notifications', 'broadcasts', 'activity', 'activity/mine',
  'users', 'users/new', 'users/1', 'users/1/edit',
  'settings', 'profile',
  'forbidden', 'not-found',
  // ── NOT in the brief's list ──────────────────────────────────────────
  // reports.routes.ts: `{ path: '', ReportsDashboardPage }` — the sidebar's
  // "التقارير" link points here; the brief lists only its seven children.
  'reports',
].map((route) => {
  const isRecord = /\/\d+(\/|$)/.test(route);
  const kind: PageKind = KIND[route] ?? (/\/(new|edit|edit-request)$/.test(route) ? 'form' : isRecord ? 'detail' : /reports\//.test(route) ? 'report' : 'list');
  return { route, kind, record: isRecord ? '1' : undefined, extra: route === 'reports' } satisfies PageSpec;
});

/** routes that only redirect (no page of their own) — checked, not audited as pages */
export const REDIRECTS: readonly (readonly [string, string])[] = [
  ['', 'dashboard'],
  ['procurement', 'procurement/purchase'],
  ['cases', 'social-cases'],
];

export const EMAIL = 'donia.a5ra2019@gmail.com';
export const PASSWORD = '123456789';

/** the storage key the app restores its theme from (core/theme/theme.service.ts) */
export const THEME_KEY = 'naguib-selim.theme';

export const fileSafe = (route: string): string => (route === '' ? '_root' : route.replaceAll('/', '~'));

export const routesFromEnv = (): readonly PageSpec[] => {
  const filter = process.env.AUDIT_ROUTES?.trim();
  if (!filter) return PAGES;
  const wanted = new Set(filter.split(',').map((r) => r.trim()).filter(Boolean));
  return PAGES.filter((p) => wanted.has(p.route));
};

export const vpsFromEnv = (fallback: readonly string[]): readonly Viewpoint[] => {
  const names = (process.env.AUDIT_VPS?.trim() || fallback.join(',')).split(',').map((s) => s.trim()).filter(Boolean);
  return names.map(vpByName);
};

/** the Zad UI pattern's icon glyphs (PrimeIcons) — the icon gate's source of truth */
export const spriteIds = (): ReadonlySet<string> => {
  const css = readFileSync(resolve(FRONTEND, 'src/styles/zad/icons/primeicons.css'), 'utf8');
  return new Set([...css.matchAll(/^\.pi-([a-z0-9-]+)::before/gm)].map((m) => m[1] ?? ''));
};

export const exists = existsSync;
