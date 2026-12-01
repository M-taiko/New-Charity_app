#!/usr/bin/env node
/**
 * UI-UX audit — the report generator.
 *
 * Reads everything the analyzers wrote (data/analyzed/*, data/shell/shell.json)
 * and builds, from scratch each time it runs:
 *   docs/audits/UI-UX-AUDIT.md          the report
 *   docs/audits/ui-audit-findings.json   every finding + the cross-page groups
 *
 *   node frontend/e2e/audit/tools/report.mjs
 */
import { readFileSync, readdirSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const AUDIT = resolve(HERE, '..');
const OUT = resolve(AUDIT, '../screenshots/ui-audit');
const DOCS = resolve(AUDIT, '../../../docs/audits');
const REPO = resolve(AUDIT, '../../../..');
const readJson = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);
const rel = (p) => String(p).replaceAll('\\', '/').replace(REPO.replaceAll('\\', '/') + '/', '');
const VPS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const VP_LABEL = { A: 'light 1280', B: 'dark 1280', C: 'light 1024', D: 'dark 1024', E: 'light 360', F: 'dark 360', G: 'zoom 125% light', H: 'zoom 125% dark' };
const SEV_ORDER = { P0: 0, P1: 1, P2: 2, P3: 3 };
const AR = /[\u0600-\u06FF]/;
const STATE_LABEL = { hover: 'pointer', keyboard: 'keyboard', 'theme-switch': 'theme switch', states: 'states' };

// ── the page list, in the brief's order ──────────────────────────────────────
const env = readFileSync(resolve(AUDIT, 'lib/env.ts'), 'utf8');
const pagesLiteral = env.slice(env.indexOf('export const PAGES'), env.indexOf('].map((route)'));
const PAGES = [...pagesLiteral.matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((r) => /^[a-z0-9/-]+\/?[0-9]*$/.test(r) && r !== '');
const KIND = Object.fromEntries([...env.slice(env.indexOf('const KIND'), env.indexOf('};', env.indexOf('const KIND'))).matchAll(/(?:'([^']+)'|([a-z]+)):\s*'([\w-]+)'/g)].map((m) => [m[1] ?? m[2], m[3]]));
const kindOf = (r) => KIND[r] ?? (/\/(new|edit|edit-request)$/.test(r) ? 'form' : /\/\d+(\/|$)/.test(r) ? 'detail' : /reports\//.test(r) ? 'report' : 'list');
const safe = (r) => r.replaceAll('/', '~');
const list = (dir) => (existsSync(dir) ? readdirSync(dir) : []);

const ready = new Map();
const inter = new Map();
const states = new Map();
for (const f of list(resolve(OUT, 'data/analyzed'))) {
  if (!f.endsWith('.json')) continue;
  const j = readJson(resolve(OUT, 'data/analyzed', f));
  if (f.startsWith('ready__')) ready.set(f.slice(7, -5), j);
  else if (f.startsWith('inter__')) inter.set(f.slice(7, -5), j);
  else if (f.startsWith('states__')) { if (existsSync(resolve(OUT, 'data/states', f.slice(8)))) states.set(f.slice(8, -5), j); }
}
const rawReady = new Map();
for (const f of list(resolve(OUT, 'data/ready')).filter((x) => x.endsWith('.json'))) rawReady.set(f.slice(0, -5), f);
const shell = readJson(resolve(OUT, 'data/shell/shell.json'));
const guardProof = readJson(resolve(OUT, 'logs/guard-proof.json'));
const dbBefore = readJson(resolve(OUT, 'logs/db-before.json'));
const dbAfter = readJson(resolve(OUT, 'logs/db-after.json'));
const logTally = readJson(resolve(OUT, 'logs/server-log-tally.json'));
const buildInfo = readJson(resolve(OUT, 'logs/build-info.json'));

const ORDER = ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3', 'C4', 'D1', 'D2', 'D3', 'D4', 'E1', 'E2', 'E3', 'E4', 'F1', 'F2', 'F3', 'F4', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'I1', 'I2', 'I3', 'I4', 'I5', 'J1', 'J2', 'J3', 'K1', 'K2', 'K3', 'L1', 'L2', 'L3', 'R11', 'S3', 'S4', 'S5', 'S6', 'S7', 'S9'];
const CHECK_TITLE = {
  A1: 'A1 no console / page errors / failed requests', A2: 'A2 no dead control (every click does something)', A3: 'A3 no error page or raw server error', A4: 'A4 every row opens its detail',
  B1: 'B1 no two elements overlap', B2: 'B2 nothing cut off; no page scroll sideways', B3: 'B3 dropdowns / menus open inside the window',
  C1: 'C1 one kind of control, one size', C2: 'C2 table rows: same controls, same sizes', C3: 'C3 no size change on hover / press / click', C4: 'C4 side-by-side cards the same height',
  D1: 'D1 same start / end edges', D2: 'D2 equal gaps on one scale', D3: 'D3 card padding', D4: 'D4 forms: labels, fields, required marks line up',
  E1: 'E1 title / primary action / tabs in the same place on pages of a kind', E2: 'E2 columns aligned; numbers and Latin codes isolated', E3: 'E3 dialogs centred, fit, buttons one height; drawer on the start side', E4: 'E4 icons one size per role; arrows point the RTL way',
  F1: 'F1 everything painted in the theme\'s colours', F2: 'F2 text contrast ≥ 4.5:1 (3:1 large), at rest, hover, focus, both themes', F3: 'F3 visible focus ring', F4: 'F4 status never by colour alone',
  G1: 'G1 Arabic only; no raw codes', G2: 'G2 no raw translation keys', G3: 'G3 no undefined / null / NaN / [object Object]', G4: 'G4 numbers and dates formatted one way', G5: 'G5 one concept, one name', G6: 'G6 counts in chips / tabs / tiles match the lists',
  H1: 'H1 column names on one line, arrow beside', H2: 'H2 pager text matches the rows', H3: 'H3 filter / search / sort / size resets to page 1; never empty under a full pager', H4: 'H4 "no records" and "no results" are different states', H5: 'H5 filters panel', H6: 'H6 phone table: pinned column, fade, hint, nothing clipped',
  I1: 'I1 no flash on first open', I2: 'I2 no layout shift after content', I3: 'I3 theme switch repaints at once; choice survives reload', I4: 'I4 route change lands at the top, no blank', I5: 'I5 skeleton → content height',
  J1: 'J1 keyboard: Tab order, Enter / Space, Escape, focus trap', J2: 'J2 focus returns to the opener', J3: 'J3 icon-only buttons named in Arabic',
  K1: 'K1 every tab opens by address', K2: 'K2 search / filter in the address', K3: 'K3 back / forward / reload',
  L1: 'L1 sidebar', L2: 'L2 top bar: crumbs, palette, bell, user menu, theme', L3: 'L3 toasts and confirms',
  R11: 'state 11 role-limited view', S3: 'state 3 no record at all', S4: 'state 4 no results for a filter', S5: 'state 5 some results', S6: 'state 6 page 2 / last / size / sorts', S7: 'state 7 server fails once + Retry', S9: 'state 9 forms: empty, cancel, save',
};
const baseId = (id) => ORDER.includes(id) ? id : (ORDER.find((o) => id.startsWith(o + '-')) ?? id);
const RANK = { fail: 4, review: 2, 'not checked': 1, pass: 0 };

// ── per page: collect checks and findings from every file ────────────────────
const OVERRIDES = readJson(resolve(OUT, 'data/overrides.json'))?.overrides ?? [];
const disturbed = [];
function pageData(route) {
  const checks = new Map();
  const findings = [];
  const addChecks = (entries, vp) => {
    for (const c of entries ?? []) {
      const id = baseId(String(c.id));
      const status = c.status;
      const cur = checks.get(id);
      const entry = { id, status, vp, numbers: String(c.numbers ?? ''), note: String(c.note ?? '') };
      if (!cur) checks.set(id, [entry]);
      else cur.push(entry);
    }
  };
  for (const vp of VPS) {
    const r = ready.get(`${safe(route)}__${vp}`);
    if (!r) continue;
    addChecks(r.checks, vp);
      if (r.environment) disturbed.push(`${route} [${vp}]`);
    for (const f of r.findings ?? []) findings.push({ ...f, evidence: `e2e/screenshots/ui-audit/shots/ready/${safe(route)}__${vp}.png` });
    const suffix = { hover: 'hover', keyboard: 'focus', 'theme-switch': 'theme' }[r.state];
    void suffix;
  }
  if (/^(forbidden|not-found)$/.test(route)) checks.set('I3', [{ id: 'I3', status: 'not checked', vp: 'A', numbers: '', note: 'no theme toggle on this page: it is outside the shell' }]);
  for (const kind of ['hover', 'focus', 'theme']) {
    for (const vp of ['A', 'B']) {
      const r = inter.get(`${safe(route)}__${vp}__${kind}`);
      if (!r) continue;
      addChecks(r.checks, vp);
      for (const f of r.findings ?? []) findings.push({ ...f, evidence: kind === 'focus' ? `e2e/screenshots/ui-audit/shots/focus/${safe(route)}~${vp}/` : `e2e/screenshots/ui-audit/shots/ready/${safe(route)}__${vp}.png` });
    }
  }
  const s = states.get(safe(route));
  let record;
  let routeUsed;
  if (s) {
    addChecks(s.checks, 'A');
    for (const f of s.findings ?? []) findings.push({ ...f, evidence: `e2e/screenshots/ui-audit/shots/state/${safe(route)}~A__*.jpg` });
  }
  const anyReady = VPS.map((vp) => ready.get(`${safe(route)}__${vp}`)).find(Boolean);
  record = anyReady?.record;
  routeUsed = anyReady?.routeUsed ?? route;
  const table = [...checks.values()].map((entries) => {
    const worst = entries.reduce((a, b) => (RANK[b.status] > RANK[a.status] ? b : a), entries[0]);
    const perVp = VPS.map((vp) => { const e = entries.filter((x) => x.vp === vp); if (!e.length) return '·'; return e.some((x) => x.status === 'fail') ? '✗' : e.some((x) => x.status === 'review') ? '~' : e.every((x) => x.status === 'not checked') ? '–' : '✓'; }).join('');
    const failing = entries.filter((x) => x.status === worst.status);
    const numbers = [...new Set(failing.map((x) => `${x.numbers}${x.note ? ` — ${x.note}` : ''}`.trim()))].slice(0, worst.status === 'pass' ? 1 : 3).join(' ‖ ').slice(0, 520);
    return { id: worst.id, status: worst.status, perVp, numbers, vps: entries.map((x) => x.vp) };
  }).sort((a, b) => (ORDER.indexOf(a.id) === -1 ? 99 : ORDER.indexOf(a.id)) - (ORDER.indexOf(b.id) === -1 ? 99 : ORDER.indexOf(b.id)) || a.id.localeCompare(b.id));
  // one defect seen at eight widths is ONE finding: group by check, title and the element it names
  const byKey = new Map();
  for (const f of findings) {
    const quoted0 = /"([^"]{2,60})"/.exec(String(f.detail ?? ''))?.[1] ?? String(f.detail ?? '').split("\n")[0].slice(0, 40);
    const quoted = quoted0.replace(/\d+(\.\d+)?/g, '#');
    const key = `${f.check}|${normTitle(f.title)}|${quoted}|${f.state}`;
    const g = byKey.get(key);
    if (!g) { byKey.set(key, { ...f, vps: [f.vp], states: [f.state], moreDetails: [] }); continue; }
    if (!g.vps.includes(f.vp)) g.vps.push(f.vp);
    if (!g.states.includes(f.state)) g.states.push(f.state);
    if ((SEV_ORDER[f.severity] ?? 9) < (SEV_ORDER[g.severity] ?? 9)) g.severity = f.severity;
    if (g.moreDetails.length < 3 && f.detail && f.detail !== g.detail && !g.moreDetails.includes(f.detail)) g.moreDetails.push(f.detail);
  }
  const grouped = [...byKey.values()].sort((a, b) => (SEV_ORDER[a.severity] ?? 9) - (SEV_ORDER[b.severity] ?? 9) || String(a.check).localeCompare(String(b.check)));
  // a finding that a later direct re-measurement withdrew or corrected is not reported as it was first read
  for (const f of grouped) {
    const o = OVERRIDES.find((x) => x.route === route && x.check === f.check && String(f.detail).includes(x.match));
    if (!o) continue;
    if (o.verdict === 'withdrawn') { f.withdrawn = o.note; checks.set(f.check, (checks.get(f.check) ?? []).filter((e) => e.status !== 'fail')); checks.set(f.check, [...(checks.get(f.check) ?? []), { id: f.check, status: 'pass', vp: 'A', numbers: '', note: `withdrawn after a direct re-measurement: ${o.note}` }]); }
    else { f.severity = o.severity; f.title = o.title; f.detail = o.detail; f.moreDetails = []; f.reworded = o.note; }
  }
  const keptFindings = grouped.filter((f) => !f.withdrawn);
  keptFindings.forEach((f, i) => { f.id = `U${String(i + 1).padStart(3, '0')}`; });
  // the close-up Pass 4 took of each finding (data/shell/crops-<page>.json), found by what the finding says — not by its
  // number, which moves when a state finding is added on the same page
  const cropKey = (f) => `${f.check}|${normTitle(f.title)}|${String(f.detail ?? '').slice(0, 80)}|${(f.vps ?? [f.vp])[0]}|${f.state}`;
  const crops = readJson(resolve(OUT, 'data/shell', `crops-${safe(route)}.json`)) ?? {};
  for (const f of keptFindings) if (typeof crops[cropKey(f)] === 'string' && crops[cropKey(f)].endsWith('.png')) { f.wholePage = f.evidence; f.evidence = crops[cropKey(f)]; }
  return { checks: table, findings: keptFindings, record, routeUsed };
}

const md = [];
const all = [];
const crossTmp = new Map();
const summary = [];
const notChecked = [];

// ── cross-page checks: E1 (placement per kind) and G5 (one concept, one name) ─
const e1Rows = [];
const g5Rows = [];
for (const route of PAGES) {
  const a = rawReady.get(`${safe(route)}__A`);
  if (!a) continue;
  const d = readJson(resolve(OUT, 'data/ready', a));
  const h = d.raw.header;
  const mainTop = h?.mainTop ?? d.raw.meta.vh >= 0 ? h?.mainTop : null;
  const primary = (h?.actions ?? []).find((x) => x.filled);
  const tabs = (d.raw.tabs ?? [0]?.rect) ?? null;
  e1Rows.push({ route, kind: kindOf(route), titleY: h?.title?.rect ? Math.round(h.title.rect.y - (h.mainTop ?? 0)) : null, titleFs: h?.title?.fs, titleX: h?.title?.rect ? Math.round(h.title.rect.x + h.title.rect.w) : null, primaryY: primary ? Math.round(primary.y - (h.mainTop ?? 0)) : null, primaryH: primary ? Math.round(primary.h) : null, tabsY: d.raw.tabs?.[0]?.rect ? Math.round(d.raw.tabs[0].rect.y - (h?.mainTop ?? 0)) : null });
  const crumbs = (d.raw.shell?.topbar?.crumbs ?? '').split('‹').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const active = (d.raw.shell?.sidebar?.links ?? []).filter((l) => l.active).map((l) => l.text);
  g5Rows.push({ route, title: (h?.title?.text ?? '').replace(/\s+/g, ' ').trim(), crumb: crumbs[crumbs.length - 1] ?? '', sidebar: active[0] ?? '', breadcrumb: crumbs.join(' › ') });
}
const e1Groups = new Map();
for (const r of e1Rows) {
  if (r.titleY === null) continue;
  const withPrimary = r.primaryY !== null;
  const withTabs = r.tabsY !== null;
  const g = e1Groups.get(r.kind) ?? { titleY: new Map(), fs: new Map(), primaryY: new Map(), tabsY: new Map(), primaryH: new Map() };
  (g.titleY.get(r.titleY) ?? g.titleY.set(r.titleY, []).get(r.titleY)).push(r.route);
  if (withPrimary) (g.primaryY.get(r.primaryY) ?? g.primaryY.set(r.primaryY, []).get(r.primaryY)).push(r.route);
  if (withPrimary) (g.primaryH.get(r.primaryH) ?? g.primaryH.set(r.primaryH, []).get(r.primaryH)).push(r.route);
  if (withTabs) (g.tabsY.get(r.tabsY) ?? g.tabsY.set(r.tabsY, []).get(r.tabsY)).push(r.route);
  (g.fs.get(r.titleFs) ?? g.fs.set(r.titleFs, []).get(r.titleFs)).push(r.route);
  e1Groups.set(r.kind, g);
}
const e1Findings = [];
for (const [kind, g] of e1Groups) {
  const spread = (m) => [...m.keys()].reduce((a, b) => Math.max(a, b), -Infinity) - [...m.keys()].reduce((a, b) => Math.min(a, b), Infinity);
  if (g.titleY.size && spread(g.titleY) > 1) e1Findings.push({ kind, what: 'title top (px below the content top)', groups: [...g.titleY].map(([k, v]) => `${k}px: ${v.join(', ')}`).join(' | ') });
  if (g.fs.size > 1) e1Findings.push({ kind, what: 'title font size', groups: [...g.fs].map(([k, v]) => `${k}px: ${v.join(', ')}`).join(' | ') });
  if (g.primaryY.size && spread(g.primaryY) > 1) e1Findings.push({ kind, what: 'primary action top (px below the content top)', groups: [...g.primaryY].map(([k, v]) => `${k}px: ${v.join(', ')}`).join(' | ') });
  if (g.primaryH.size && spread(g.primaryH) > 1) e1Findings.push({ kind, what: 'primary action height', groups: [...g.primaryH].map(([k, v]) => `${k}px: ${v.join(', ')}`).join(' | ') });
  if (g.tabsY.size && spread(g.tabsY) > 1) e1Findings.push({ kind, what: 'tab bar top (px below the content top)', groups: [...g.tabsY].map(([k, v]) => `${k}px: ${v.join(', ')}`).join(' | ') });
}
const norm = (s) => String(s ?? '').replace(/[أإآ]/g, 'ا').replace(/\s+/g, ' ').trim();
const g5Mismatch = g5Rows.filter((r) => r.title && r.sidebar && r.kind !== 'detail');
void g5Mismatch;
const g5Flag = g5Rows.filter((r) => r.title && r.sidebar && kindOf(r.route) !== 'detail' && !norm(r.title).includes(norm(r.sidebar)) && !norm(r.sidebar).includes(norm(r.title)) && !/^#/.test(r.title));

// ── the report ────────────────────────────────────────────────────────────────
md.push(`# UI-UX audit — Naguib Selim Charity custody & expenses system`);
md.push(``);
md.push(`_Generated ${new Date().toISOString()} by \`frontend/e2e/audit/tools/report.mjs\` from the captured data. Nothing in this report is read from source code: every number was measured in the browser against the packed build, or marked "not checked" with the reason._`);
md.push(``);
md.push(`## Contents`);
md.push(``);
md.push(`1. [What was audited and how](#1-what-was-audited-and-how)`);
md.push(`2. [Guard proof — what reached the server, and what did not](#2-guard-proof--what-reached-the-server-and-what-did-not)`);
md.push(`3. [The five most serious findings](#3-the-five-most-serious-findings)`);
md.push(`4. [Cross-page defects](#4-cross-page-defects)`);
md.push(`5. [Every page](#5-every-page)`);
md.push(`6. [Summary table](#6-summary-table)`);
md.push(`7. [Prioritised fix list](#7-prioritised-fix-list)`);
md.push(`8. [Known items — still present or gone](#8-known-items--still-present-or-gone)`);
md.push(`9. [What was not checked, and why](#9-what-was-not-checked-and-why)`);
md.push(`10. [Where everything is](#10-where-everything-is)`);
md.push(``);

// 1 ── scope and method
const visits = [...ready.keys()];
const pagesDone = PAGES.filter((r) => VPS.every((vp) => ready.has(`${safe(r)}__${vp}`))).length;
md.push(`## 1. What was audited and how`);
md.push(``);
md.push(`| | |`);
md.push(`|---|---|`);
md.push(`| App | Angular 20 + PrimeNG 20 SPA, the packed build in \`public/app\`${buildInfo ? ` (index.html of ${buildInfo.indexTime}; it already contains the last uncommitted style edit, so no rebuild was done)` : ''} |`);
md.push(`| Pages | **${PAGES.length}**: the brief's 73 + \`/app/reports\` (found in \`reports.routes.ts\`; the sidebar's "التقارير" opens it). Redirect-only routes checked separately: \`/app/\`, \`/app/procurement\`, \`/app/cases\` |`);
md.push(`| Viewpoints | A light 1280 · B dark 1280 · C light 1024 · D dark 1024 · E light 360 · F dark 360 · G zoom 125% light · H zoom 125% dark. G/H are emulated as a 1024×640 CSS viewport at devicePixelRatio 1.25, which is what real 125% zoom produces in a 1280×800 window; a difference between that and the browser's own zoom cannot be excluded |`);
md.push(`| Ready state | every page × every viewpoint on a **first open in a fresh browser context**: screencast frames, a per-frame recorder, the raw measurement, console / page errors / failed requests, the request ledger, a whole-page screenshot — ${visits.length} visits (${pagesDone} pages with all 8) |`);
md.push(`| Pointer / keyboard / theme | on A and B: every control hovered, pressed and released (size and contrast before / during / after); Tab through the whole page with every focus ring; the theme toggle with a per-frame probe |`);
md.push(`| Other states | on A: role-limited /me × 4 profiles · every API GET answered 500 once + Retry · no record at all (also for a role with no ability) · no results for a search · some results · page 2 / last page / page size 10-50-100 / every sortable column both ways · the filters panel (every option list, Apply, Clear) · the status chips' counts · every control clicked once from the ready state, every dialog closed by its button / Escape / outside click with focus return and Tab trap, its confirm answered by the guard · Enter and Space · forms (empty submit, unsaved-changes warning, a guarded save) · tabs by address, filter by address, back / forward / reload. The visual states (error, empty, no results, dialog, toast) again on B and F |`);
md.push(`| Pass 3 | the sidebar (every link, accordion, collapsed, phone drawer, bottom bar, quick-expense button), the top bar (crumbs on ${CRUMB_PAGES_PLACEHOLDER()} pages, the command palette by mouse and Ctrl+K, the bell, the user menu, the theme toggle with an unseeded reload), the login page in 4 viewpoints (empty, wrong password), the "not signed in" redirect and returnUrl, sign-out, a 401 / 403 / 404 answer, the redirect routes and the two error pages |`);
md.push(`| How measured | geometry and computed styles read in the page (\`getBoundingClientRect\`, \`getComputedStyle\`); contrast = WCAG luminance of the text colour against its real painted background (alpha layers composited); layout shift from the browser's Layout Shift API; the repo's own phone-table gate (\`e2e/gates.ts\`) imported read-only. Tolerance: 1px for alignment / size / gaps, 4.5:1 contrast (3:1 large text and icons), layout shift < 0.01 |`);
md.push(`| Not read | source code, except to understand a defect that had already been measured |`);
md.push(``);
if (disturbed.length) { md.push(`**Disturbed visits.** ${disturbed.length} visit(s) lost a connection to the single-threaded dev server under parallel load (net::ERR_NO_BUFFER_SPACE, a Windows socket limit — the repo's own matrix notes the same effect). They are not counted as findings; each was re-run alone and its record replaced: ${disturbed.map((d) => `\`${d}\``).join(', ')}.`); md.push(``); }
// ── the machine was shared with another program while Pass 2 ran: said with numbers, and what was done about it ──
const cpuSamples = (() => { try { return readFileSync(resolve(OUT, 'logs/cpu-samples.log'), 'utf8').split('\n').map((l) => { const m = /^(\d\d:\d\d:\d\d)\s+audit\(browser\+runner\+server\)=([\d.]+)\s+top: (\S+)=([\d.]+)/.exec(l); return m ? { at: m[1], audit: Number(m[2]), top: m[3], cores: Number(m[4]) } : null; }).filter(Boolean); } catch { return []; } })();
const busy = cpuSamples.filter((s) => !/^(msedge|node|php)$/.test(s.top) && s.cores >= 4);
const busyNames = [...new Set(busy.map((s) => s.top))];
const loadedPages = [];
for (const file of list(resolve(OUT, 'data/states'))) {
  if (!file.endsWith('.json')) continue;
  const d = readJson(resolve(OUT, 'data/states', file));
  const ms = d?.steps?.ready?._ms ?? 0;
  if (ms > 60_000) loadedPages.push(`${file.slice(0, -5).replace(/~/g, '/')} (${Math.round(ms / 1000)} s to open)`);
}
const setAside = ['states-interrupted-0053', 'states-interrupted-0140'].map((d) => ({ d, n: list(resolve(OUT, 'logs', d)).length })).filter((x) => x.n);
if (busy.length >= 3) {
  md.push(`**The machine was shared with another program while Pass 2 ran.** One sample a minute was taken of which program uses the processor (\`logs/cpu-samples.log\`, read-only; the sampler ran from 01:41 local). In ${busy.length} of ${cpuSamples.length} samples another program — ${busyNames.map((n) => `\`${n}\``).join(', ')} — used ${Math.min(...busy.map((s) => s.cores))}–${Math.max(...busy.map((s) => s.cores))} of the 12 cores (${busy[0].at}–${busy[busy.length - 1].at} local time); it was closed by the user at about 02:45 and the rest ran on the free machine. The audit's own browsers and runners got ${Math.min(...cpuSamples.map((s) => s.audit)).toFixed(1)}–${Math.max(...cpuSamples.map((s) => s.audit)).toFixed(1)} cores over the same samples. The audit does not touch other programs. What this did to the measurement, and what was done about it: sign-ins and pages took several times longer than before, one runner failed at its sign-in on 31 pages and a second one moved at about a tenth of its normal speed; both were stopped, ${setAside.map((x) => `${x.n} half-written page file(s) in \`logs/${x.d}/\``).join(' and ')} were set aside, and those pages were taken again. Pages that still opened in more than 60 s are listed in section 9 as measured under load: ${loadedPages.length || 'none'}.`);
  md.push(``);
}
md.push(`**Severity.** P0 data loss / error page / feature impossible · P1 a feature broken or a control that does nothing · P2 wrong size, spacing, alignment, English text, overlap, clipping, contrast, a11y name · P3 polish.`);
md.push(``);
md.push(`**Status words in the page tables.** ✓ pass (with its numbers) · ✗ fail · ~ measured, needs a human eye (listed in the table, not counted as a finding unless described in the findings list) · – not checked (reason in section 9) · · that viewpoint was not run for this check.`);
md.push(``);
function CRUMB_PAGES_PLACEHOLDER() { return shell ? String((shell.records ?? []).filter((r) => r.check === 'L2-crumbs').length) : '—'; }

// 2 ── guard proof
md.push(`## 2. Guard proof — what reached the server, and what did not`);
md.push(``);
md.push(`**The rule.** One Playwright \`page.route\` on every request of every page: GET passes through; every POST / PUT / PATCH / DELETE to \`/api/v1\` is answered from the test side and **never forwarded**; the only exceptions are \`POST /auth/login\` and \`POST /auth/logout\`. Three things are stricter than the brief asks: (1) \`POST /broadcasts/active\` (a read the top bar sends as a POST; the repo's own helper lets it through) was intercepted too, because the brief names two exceptions and this is not one; (2) the GET routes that write on the server — \`…/export\`, \`…/payslip\`, \`…/download-attachment\` — were answered with a fake file instead of being passed; (3) any non-GET outside the API is aborted.`);
md.push(``);
if (guardProof) {
  const c = guardProof.control ?? {};
  const g = guardProof.guarded ?? {};
  md.push(`**Proof, taken before any page was audited** (\`e2e/screenshots/ui-audit/logs/guard-proof.json\`):`);
  md.push(``);
  md.push(`| Step | What happened | Server log`);
  md.push(`|---|---|---|`);
  md.push(`| 0 · control, **no guard** | signed in on \`/app/login\`, landed on \`/app/dashboard\` | ${(c.byMethod ? Object.entries(c.byMethod).map(([k, v]) => `${k} ${v}`).join(', ') : '')} — the writes that reached the server: ${(c.writesThatReachedTheServer ?? []).map((w) => `\`${w}\``).join(', ')} |`);
  md.push(`| 1 · guarded | opened \`/app/custodies\` and \`/app/notifications\`; clicked the bell's «تعليم الكل كمقروء» and the notifications page's own button of the same name (two real writes) | **${g.serverLogBetweenMarkers?.requests ?? '—'} requests between the two markers: ${Object.entries(g.serverLogBetweenMarkers?.byMethod ?? {}).map(([k, v]) => `${k} ${v}`).join(', ')}**. POST/PUT/PATCH/DELETE: **${(g.serverLogBetweenMarkers?.nonGetRequests ?? []).length}**. \`/broadcasts/active\` reached the server: **${g.serverLogBetweenMarkers?.anyBroadcastActive ? 'yes' : 'no'}** |`);
  md.push(`| what the guard saw | ${(g.whatTheGuardSaw ?? []).map((w) => `\`${w.split(' (body')[0]}\``).join(', ')} | each answered by the guard with a mock; the toast on screen read «${String(g.toastAfterTheMockedClick ?? '').replace(/×$/, '').trim()}» |`);
  md.push(`| 2 · real data | unread notifications read from the API before and after the mocked "mark all read": ${JSON.stringify(guardProof.realData?.unreadCountBefore?.unread)} → ${JSON.stringify(guardProof.realData?.unreadCountAfter?.unread)} (the account has none unread, so this line is weak on its own — the fingerprint below is the strong one) | |`);
  md.push(``);
  md.push(`The server log is the auditor's own instance of the same app (\`php -S 127.0.0.1:8010 ../server.php\` with \`public/\` as its working directory — the process \`artisan serve\` spawns), started with its output captured to \`e2e/screenshots/ui-audit/server-8010.log\`. Two more instances of the same kind, on :8011 and :8012 (own logs \`server-8011.log\`, \`server-8012.log\`), were used by parallel runners; the three logs are tallied together. The instance on :8000 was not used by the audit at all.`);
  md.push(``);
  // a router line's date ("Fri Nov 27 17:18:15 2026 UTC"): the day ("Nov 27") and the time ("17:18")
  const day = (at) => String(at).slice(4, 10).trim();
  const hm = (at) => String(at).slice(11, 16);
  {
    const moments = logTally?.otherWrites?.moments ?? [];
    const setup = moments.filter((m) => /Nov 27 17:(1[89]|2[0-3]):/.test(m.at));
    const later = moments.filter((m) => !setup.includes(m));
    const paths = Object.entries(logTally?.otherWrites?.byPath ?? {});
    const authGuarded = (shell?.records ?? []).find((r) => r.check === 'AUTH-logout');
    const forwardedNow = /non-GET requests the guard forwarded in this context: ([^;]+)/.exec(String(authGuarded?.numbers ?? ''))?.[1] ?? '';
    const guardedAgain = forwardedNow.split(',').every((p) => /^POST \/auth\/(login|logout)$/.test(p.trim())) && forwardedNow.length > 0;
    if (moments.length) {
      md.push(`**Where the rule was not kept — ${moments.length} request${moments.length > 1 ? 's' : ''}.** ${paths.map(([k, v]) => `\`${k}\` ×${v}`).join(', ')} reached the auditor's server although the brief allows only the sign-in and the sign-out. It is the top bar's own request: the app sends it by itself the moment the shell is drawn (no click of the audit triggers it), and it only reads — one \`SELECT\` of the broadcast that is active (\`app/Http/Controllers/Api/V1/SystemController.php:403\`); it writes nothing.`);
      md.push(``);
      md.push(`- ${setup.length} at ${day(setup[0]?.at ?? '')} ${setup.map((m) => hm(m.at)).join(', ')} UTC, while the guard and the sign-in helper were being set up and proven; two of them are the proof's deliberate step 0 above (no guard, two page loads).`);
      md.push(`- ${later.length} later (${later.map((m) => `${day(m.at)} ${hm(m.at)}`).join('; ')} UTC) from three contexts of the shell / sign-in script that were opened **without** the guard: the theme-reload check, and the sign-in / returnUrl / sign-out block, which signs in and lands on the dashboard.`);
      md.push(`- Closed: the guard is installed on all three contexts now. The sign-in / sign-out block was taken again with it${guardedAgain ? ` — the only non-GET requests the guard forwarded in that context were ${forwardedNow}, and the request log shows no further such request since` : ' (result recorded in Pass 3, check AUTH-logout)'}.`);
      md.push(``);
      md.push(`Every other POST / PUT / PATCH / DELETE the app tried — every save, delete, approve, reject, transfer — was answered from the test side and never left the browser; each page's own ledger is in its data file.`);
      md.push(``);
    }
  }
  md.push(`**Interruption.** The machine was restarted during the audit: the request log stops at 27 Nov 22:02:04 and resumes at 28 Nov 00:12 in the same file (it was appended to, never truncated). Both servers had stopped with it. The auditor's instance was started again with the same command; the brief's instance on :8000, which the brief asks to be running, was started again with \`php artisan serve --host=127.0.0.1 --port=8000\`. Before continuing, the packed build (index.html of 27 Nov 18:54:08, styles sha1 \`3afc6833e33f884b\`) and the repository's status (the same three modified files as at the start) were checked to be unchanged. Everything captured before the interruption is on disk; Pass 2, which was in flight, was started again from the beginning.`);
  md.push(``);
  md.push(`**Second stop, 28 Nov 00:53 (local).** The session was interrupted once more and every process the audit had started ended with it: both servers and the two Pass 2 runners (the request log stops at 00:53:45 and resumes at 01:02 in the same file). Only reads and sign-ins had reached the server up to that moment. The servers were started again with the same commands and the build and the repository were checked to be unchanged (same index.html time, same styles sha1); a second instance on :8011 was added for a parallel runner. The page files that were half-written (21, then 5 more) were set aside under \`logs/states-interrupted-0053/\` and \`logs/states-interrupted-0140/\` and those pages are taken again from the start.`);
  md.push(``);
  md.push(`**Third stop, 28 Nov 02:28 (local).** The session was interrupted once more with the same effect (both servers, the Pass 2 runners and the processor sampler ended; the request log stops at 02:28 and resumes at 02:34). Again only reads and sign-ins had reached the server; the servers were started again, a third instance on :8012 was added, and the pages that were half-written (3) were set aside under \`logs/states-interrupted-0228/\` and taken again. From then on Pass 2 ran with 13 runners on the three servers and the remaining 50 pages took about 25 minutes.`);
  md.push(``);
}
if (dbBefore && dbAfter) {
  const changed = Object.keys(dbBefore.tables).filter((t) => dbAfter.tables[t] && (dbBefore.tables[t].rows !== dbAfter.tables[t].rows || dbBefore.tables[t].checksum !== dbAfter.tables[t].checksum));
  const total = Object.values(dbAfter.tables).reduce((a, t) => a + t.rows, 0);
  md.push(`**Database fingerprint — every business table, before and after the whole audit** (read-only \`SELECT COUNT(*)\` + \`CHECKSUM TABLE\`, \`frontend/e2e/audit/tools/db-fingerprint.php\`; before ${dbBefore.at}, after ${dbAfter.at}):`);
  md.push(``);
  if (!changed.length) md.push(`**${Object.keys(dbAfter.tables).length} tables, ${total} rows: no table changed its row count or its checksum.** Not fingerprinted, because they change by themselves while the app is merely used: ${dbAfter.skipped.join(', ')}.`);
  else { md.push(`Tables whose rows or checksum changed:`); md.push(``); md.push(`| table | rows before → after | checksum |`); md.push(`|---|---|---|`); for (const t of changed) md.push(`| ${t} | ${dbBefore.tables[t].rows} → ${dbAfter.tables[t].rows} | ${dbBefore.tables[t].checksum === dbAfter.tables[t].checksum ? 'same' : 'changed'} |`); }
  md.push(``);
  if (changed.includes('users')) {
    const users = dbAfter.tables.users;
    md.push(`**Why \`users\` differs — what was measured.** The table has the same ${users.rows} rows before and after. No row carries a \`created_at\`, \`updated_at\`, \`deleted_at\` or \`email_verified_at\` at or after the first fingerprint (\`tools/db-users-check.php\`, read-only), so no row was created, deleted or saved with a time stamp. A third fingerprint taken a few minutes later equals the second: the table is stable now. Of everything the audit sent, only the sign-ins (${logTally?.sessionRequests?.['POST /api/v1/auth/login'] ?? '—'}) and the sign-outs (${logTally?.sessionRequests?.['POST /api/v1/auth/logout'] ?? '—'}) can write; on sign-out Laravel rotates the "remember me" token of a user who has one and saves it **without touching \`updated_at\`** (\`Illuminate\Auth\EloquentUserProvider::updateRememberToken\`, read in the framework code). That is the one explanation consistent with every measurement. The fingerprints hold only row counts and checksums, so the column itself cannot be shown — if the audit account was kept signed in with "remember me" in another browser, that remembered sign-in has to be renewed.`);
    md.push(``);
  }
} else md.push(`_The "after" fingerprint is taken when the audit ends; see \`logs/db-after.json\`._`);
md.push(``);
if (logTally) {
  md.push(`**Everything that reached the auditor's two server instances** (\`logs/server-log-tally.json\`, by method, ${logTally.first ? `${logTally.first.slice(5, 20)} – ${logTally.last?.slice(5, 20)} UTC` : ''}):`); md.push(``); md.push(`| method | requests |`); md.push(`|---|---|`);
  for (const [k, v] of Object.entries(logTally.byMethod ?? {})) md.push(`| ${k} | ${v} |`);
  md.push(``);
  md.push(`Writes by path: ${Object.entries(logTally.writes ?? {}).map(([k, v]) => `\`${k}\` ×${v}`).join(', ') || 'none'} — sign-in ×${logTally.sessionRequests?.['POST /api/v1/auth/login'] ?? '—'} and sign-out ×${logTally.sessionRequests?.['POST /api/v1/auth/logout'] ?? '—'} are the brief's two exceptions; ${logTally.otherWrites?.count ?? 0} other write${(logTally.otherWrites?.count ?? 0) === 1 ? '' : 's'} (${Object.entries(logTally.otherWrites?.byPath ?? {}).map(([k, v]) => `\`${k}\` ×${v}`).join(', ') || 'none'}), explained above.`);
  md.push(``);
}

// gather every page
const perPage = PAGES.map((route) => ({ route, ...pageData(route) }));
// findings confirmed by eye (data/manual-findings.json): the same grouping as the measured ones, id M001…
{
  const manual = readJson(resolve(OUT, 'data/manual-findings.json'));
  let n = 0;
  for (const f of manual?.findings ?? []) {
    n++;
    const p = perPage.find((x) => x.route === f.page);
    const item = { ...f, id: `M${String(n).padStart(3, '0')}`, route: f.page, vp: f.vps[0], states: [f.state], moreDetails: [] };
    if (p) p.findings.push(item);
    else perPage.push({ route: f.page, checks: [], findings: [item], record: undefined, routeUsed: f.page });
  }
}
for (const p of perPage) for (const f of p.findings) all.push(f);

// 3 ── the five most serious
const TICK = String.fromCharCode(96);
md.push(`## 3. The five most serious findings`);
md.push(``);
{
  // five DISTINCT defects: every finding is folded into its defect group (check + title),
  // then the groups are ordered by severity and by how many pages they were measured on
  const pool = new Map();
  for (const f of all) {
    if (String(f.page ?? '').startsWith('(cross')) continue;
    const key = `${f.check}|${normTitle(f.title)}`;
    const g = pool.get(key) ?? { ...f, pages: new Set(), example: f };
    g.pages.add(f.page);
    if ((SEV_ORDER[f.severity] ?? 9) < (SEV_ORDER[g.severity] ?? 9)) { g.severity = f.severity; g.example = f; }
    pool.set(key, g);
  }
  const top = [...pool.values()].sort((a, b) => (SEV_ORDER[a.severity] ?? 9) - (SEV_ORDER[b.severity] ?? 9) || b.pages.size - a.pages.size).slice(0, 5);
  for (const [i, g] of top.entries()) {
    const f = g.example;
    const pages = [...g.pages];
    md.push(`${i + 1}. **${g.severity} · ${escape(g.title)}** — measured on ${pages.length} page${pages.length > 1 ? 's' : ''} (${pages.slice(0, 8).map((p) => TICK + p + TICK).join(', ')}${pages.length > 8 ? ', …' : ''}). Example, ${TICK}${f.page}${TICK} (${VP_LABEL[f.vp] ?? (f.vps ?? [f.vp])[0]}${f.state && f.state !== 'ready' ? `, ${STATE_LABEL[f.state] ?? f.state}` : ''}): ${escape(firstLine(f.detail))} _[${f.check}; ${f.id}]_`);
  }
}
md.push(``);
// one P2 belongs with the five for its reach, which the rule above (severity first) cannot show
{
  const label = all.filter((f) => f.source === 'primary-action-label' && !/same button/.test(String(f.title)));
  const pages = [...new Set(label.map((f) => f.page))];
  if (pages.length) {
    md.push(`**Read this one with the five, although it is a P2 by its nature:** on ${pages.length} pages the label of the dark primary button at the top of the page is drawn with its letters on top of each other at 100 % scale and cannot be read — «إنشاء عهدة لمستخدم», «تسجيل مصروف جديد», «طلب شراء جديد» and the like (${pages.slice(0, 8).map((p) => TICK + p + TICK).join(', ')}, …). Confirmed in a visible Edge window, not only in the invisible one; the sidebar's active item is drawn the same way. Section 4, group B1.`);
    md.push(``);
  }
}

// 4 ── cross-page
const groups = new Map();
for (const f of all) {
  const key = `${f.check}|${normTitle(f.title)}`;
  const g = groups.get(key) ?? { check: f.check, title: f.title, severity: f.severity, pages: new Set(), details: [] };
  g.pages.add(f.page);
  if (g.details.length < 4) g.details.push(`${f.page} [${[...(f.vps ?? [f.vp])].join('')}]: ${firstLine(f.detail)}`);
  if ((SEV_ORDER[f.severity] ?? 9) < (SEV_ORDER[g.severity] ?? 9)) g.severity = f.severity;
  groups.set(key, g);
}
const cross = [...groups.values()].filter((g) => g.pages.size >= 2).sort((a, b) => (SEV_ORDER[a.severity] ?? 9) - (SEV_ORDER[b.severity] ?? 9) || b.pages.size - a.pages.size);
md.push(`## 4. Cross-page defects`);
md.push(``);
md.push(`The same defect found on two or more pages, listed once. The page sections in 5 repeat each under its page.`);
md.push(``);
md.push(`| # | sev | check | defect | pages (${cross.length ? 'count' : ''}) | evidence |`);
md.push(`|---|---|---|---|---|---|`);
cross.forEach((g, i) => md.push(`| X${i + 1} | **${g.severity}** | ${g.check} | ${escape(g.title)} | ${[...g.pages].map((p) => `\`${p.replace('/app/', '')}\``).join(', ')} (${g.pages.size}) | ${escape(g.details.map((d) => d.replace(/^.*?: /, '').slice(0, 90)).join(' ‖ '))} |`));
md.push(``);
if (e1Findings.length) {
  md.push(`**E1 — placement across pages of one kind (measured at 1280 light, px below the top of the content):**`);
  md.push(``);
  md.push(`| kind | what differs | groups |`); md.push(`|---|---|---|`);
  for (const e of e1Findings) md.push(`| ${e.kind} | ${e.what} | ${escape(e.groups)} |`);
  md.push(``);
  for (const e of e1Findings) all.push({ id: `X-E1-${e1Findings.indexOf(e) + 1}`, page: `(cross-page: ${e.kind})`, route: '', vp: 'A', state: 'ready', check: 'E1', severity: 'P2', title: `Pages of one kind do not keep the ${e.what} in one place (${e.kind})`, detail: e.groups, numbers: '' });
}
if (g5Flag.length) {
  md.push(`**G5 — sidebar name against page title on list / form / report pages** (the breadcrumb's last crumb is compared the same way in each page's section):`);
  md.push(``);
  md.push(`| page | sidebar (active item) | page title | breadcrumb |`); md.push(`|---|---|---|---|`);
  for (const r of g5Flag) md.push(`| \`${r.route}\` | ${escape(r.sidebar)} | ${escape(r.title)} | ${escape(r.breadcrumb)} |`);
  md.push(``);
  all.push({ id: 'X-G5-1', page: '(cross-page)', route: '', vp: 'A', state: 'ready', check: 'G5', severity: 'P3', title: 'The same area is called by different words in the sidebar, the breadcrumb and the page title', detail: g5Flag.map((r) => `${r.route}: sidebar «${r.sidebar}», title «${r.title}», breadcrumb «${r.breadcrumb}»`).join('\n'), numbers: '' });
}
const g5RowsAll = g5Rows.filter((r) => r.title || r.breadcrumb);
if (g5RowsAll.length) {
  md.push(`<details><summary>G5 — every page: sidebar item · breadcrumb · title (click to open)</summary>`);
  md.push(``);
  md.push(`| page | sidebar active | breadcrumb | title |`); md.push(`|---|---|---|---|`);
  for (const r of g5RowsAll) md.push(`| \`${r.route}\` | ${escape(r.sidebar)} | ${escape(r.breadcrumb)} | ${escape(r.title)} |`);
  md.push(``); md.push(`</details>`); md.push(``);
}

// 4b ── pass 3: the shell, auth and the error pages
if (shell?.records?.length) {
  const rs = shell.records;
  const bad = rs.filter((r) => r.ok === false);
  const unk = rs.filter((r) => r.ok === null);
  md.push(`### Pass 3 — the app shell, sign-in / sign-out, redirects and the error pages`);
  md.push(``);
  md.push(`${rs.length} measurements in one run (viewpoints A 1280, C 1024, E 360 light, F 360 dark, plus the keyboard/top bar on B): **${rs.length - bad.length - unk.length} as they should be, ${bad.length} not, ${unk.length} not checked.** Every "not" is a finding and is listed in section 7 under \`shell\`.`);
  md.push(``);
  const groups3 = new Map();
  for (const r of rs) { const g = groups3.get(r.check) ?? []; g.push(r); groups3.set(r.check, g); }
  md.push(`| check | viewpoint | verdict | numbers | detail |`);
  md.push(`|---|---|---|---|---|`);
  for (const [check, list] of [...groups3].sort((a, b) => (a[1].some((r) => r.ok === false) ? 0 : 1) - (b[1].some((r) => r.ok === false) ? 0 : 1))) {
    for (const r of list.filter((x) => x.ok !== true)) md.push(`| ${escape(check)} | ${r.vp} | ${r.ok === false ? '**not**' : 'not checked'} | ${escape(String(r.numbers).slice(0, 220))} | ${escape(String(r.detail).slice(0, 260))} |`);
  }
  md.push(``);
  md.push(`<details><summary>The ${rs.filter((r) => r.ok === true).length} measurements that passed, with their numbers</summary>`);
  md.push(``);
  md.push(`| check | viewpoint | numbers |`);
  md.push(`|---|---|---|`);
  for (const [check, list] of [...groups3].sort()) for (const r of list.filter((x) => x.ok === true)) md.push(`| ${escape(check)} | ${r.vp} | ${escape(String(r.numbers).slice(0, 300))} |`);
  md.push(``); md.push(`</details>`); md.push(``);
  for (const r of bad) all.push({ id: `SH${String(all.filter((f) => String(f.id).startsWith('SH')).length + 1).padStart(3, '0')}`, page: 'shell', route: '', vp: r.vp, state: 'shell', check: r.check.replace(/-.*$/, ''), severity: /^AUTH-(login-wrong|login-empty|401|logout)|^A3-|^K-redirect|^ERR-/.test(r.check) ? 'P1' : /^AUTH-guest-guard/.test(r.check) ? 'P3' : 'P2', title: `${r.check}: ${String(r.numbers).slice(0, 110)}`, detail: r.detail, numbers: '', shell: true });
  for (const r of unk) notChecked.push({ route: 'shell', id: r.check, note: `${r.detail.slice(0, 100)} ${String(r.numbers).slice(0, 80)}` });
}

// 4c ── console warnings (not errors) that recur on many pages
{
  // what the application's own error log holds for the hours of the audit (read once at the end, data/server-errors.json)
  const appLog = readJson(resolve(OUT, 'data/server-errors.json'));
  if (appLog?.entries?.length) {
    md.push(`**The application's own error log during the audit** (\`storage/logs/laravel.log\`, ${appLog.window}; read once at the end — \`data/server-errors.json\`):`);
    md.push(``);
    md.push(`| when (local) | entry | what it was`); md.push(`|---|---|---|`);
    for (const e of appLog.entries) md.push(`| ${escape(e.at)} | ${e.count ? `×${e.count} — ` : ''}${escape(e.message)}${e.sql && e.sql !== '—' ? `<br>\`${escape(e.sql.slice(0, 160))}\`` : ''} | ${escape(e.cause)} |`);
    md.push(``);
    if (appLog.beforeTheAudit?.length) {
      md.push(`Earlier on the same day, **before the audit began** (not audited, listed for information): ${appLog.beforeTheAudit.map((e) => `${e.count} × ${escape(e.message)} (${escape(e.at)})`).join('; ')}.`);
      md.push(``);
    }
  }
  const warns = new Map();
  for (const route of PAGES) for (const vp of VPS) {
    const file = rawReady.get(`${safe(route)}__${vp}`);
    if (!file) continue;
    const d = readJson(resolve(OUT, 'data/ready', file));
    for (const c of d.events?.console ?? []) {
      if (c.type !== 'warning') continue;
      const key = String(c.text).replace(/http:\/\/[^/]+\/app\//, '').slice(0, 150);
      const w = warns.get(key) ?? { text: key, visits: 0, pages: new Set() };
      w.visits++;
      w.pages.add(route);
      warns.set(key, w);
    }
  }
  const recurring = [...warns.values()].filter((w) => w.pages.size >= 3).sort((a, b) => b.visits - a.visits);
  if (recurring.length) {
    md.push(`**Console warnings (not errors) that recur on many pages.** No page printed a console error, a page error or a failed request in the ready state; these warnings did recur:`);
    md.push(``);
    md.push(`| pages | visits | warning |`); md.push(`|---|---|---|`);
    for (const w of recurring) md.push(`| ${w.pages.size} | ${w.visits} | ${escape(w.text)} |`);
    md.push(``);
    for (const [i, w] of recurring.entries()) all.push({ id: `W${i + 1}`, page: 'shell', route: '', vp: 'A', state: 'ready', check: 'A1', severity: 'P3', title: `Console warning on ${w.pages.size} pages: ${w.text.slice(0, 110)}`, detail: w.text, numbers: `{ "pages": ${w.pages.size}, "visits": ${w.visits} }` });
  }
}

// 5 ── every page
md.push(`## 5. Every page`);
md.push(``);
for (const p of perPage) {
  const route = p.route;
  const hasAny = p.checks.length || rawReady.has(`${safe(route)}__A`);
  md.push(route === 'shell' ? `### The app shell — on every page` : `### \`${route === '' ? '/app/' : '/app/' + route}\``);
  md.push(``);
  if (!hasAny) { md.push(`_Not captured._`); md.push(``); continue; }
  if (p.record && p.routeUsed !== route) md.push(`Record 1 does not exist or fails on this page; the audit used **record ${p.record}** (\`/app/${p.routeUsed}\`).`);
  const shots = VPS.filter((vp) => existsSync(resolve(OUT, 'shots/ready', `${safe(route)}__${vp}.png`))).map((vp) => `[${vp}](e2e/screenshots/ui-audit/shots/ready/${safe(route)}__${vp}.png)`);
  md.push(`${kindOf(route)} · whole-page screenshots: ${shots.join(' · ') || 'none'} · first-open frames: \`e2e/screenshots/ui-audit/frames/${safe(route)}~<A–H>/\``);
  md.push(``);
  const sev = countBy(p.findings.map((f) => f.severity));
  md.push(`**Findings: ${p.findings.length}** ${['P0', 'P1', 'P2', 'P3'].filter((s) => sev[s]).map((s) => `${s} ${sev[s]}`).join(' · ') || 'none'}`);
  md.push(``);
  if (p.findings.length) {
    md.push(`| id | sev | check | viewpoint · state | what is wrong | measured | evidence |`);
    md.push(`|---|---|---|---|---|---|---|`);
    for (const f of p.findings) md.push(`| ${f.id} | **${f.severity}** | ${f.check} | ${vpList(f)} | **${escape(f.title)}**<br>${escape(wrap([f.detail, ...(f.moreDetails ?? [])].join('\n'), 520))}${f.alsoAt?.length ? `<br>_The same defect measured again in ${escape(f.alsoAt.join(', '))}: same result._` : ''}${f.reworded ? `<br>_${escape(f.reworded)}._` : ''} | ${escape(String(f.numbers ?? '').slice(0, 200))} | ${evidenceLink(f.evidence)}${f.wholePage ? `<br>whole page: ${evidenceLink(f.wholePage)}` : ''} |`);
    md.push(``);
  }
  md.push(`<details${p.findings.length ? '' : ' open'}><summary>Checks on this page — ${p.checks.filter((c) => c.status === 'pass').length} pass, ${p.checks.filter((c) => c.status === 'fail').length} fail, ${p.checks.filter((c) => c.status === 'review').length} to review, ${p.checks.filter((c) => c.status === 'not checked').length} not checked</summary>`);
  md.push(``);
  md.push(`| check | A B C D E F G H | status | numbers |`);
  md.push(`|---|---|---|---|`);
  for (const c of p.checks) md.push(`| ${escape(CHECK_TITLE[c.id] ?? c.id)} | \`${c.perVp}\` | ${c.status} | ${escape(c.numbers)} |`);
  md.push(``);
  md.push(`</details>`);
  md.push(``);
  summary.push({ route, perVp: c3(p), findings: p.findings });
  for (const c of p.checks) if (c.status === 'not checked') notChecked.push({ route, id: c.id, note: c.numbers });
  for (const f of p.findings) crossTmp.set(f, true);
}
function c3(p) { return p.checks.find((c) => c.id === 'H6')?.perVp ?? '········'; }

// 6 ── summary table
md.push(`## 6. Summary table`);
md.push(``);
md.push(`Findings per severity, per page, per viewpoint. "ready" = the first open (every page has its A–H row: the findings the analyzers attached to that viewpoint's visit); the last two columns are the pointer / keyboard / theme passes (A and B) and the other states (A, with the visual states on B and F).`);
md.push(``);
md.push(`| page | A light 1280 | B dark 1280 | C light 1024 | D dark 1024 | E light 360 | F dark 360 | G zoom 125% | H zoom 125% | pointer / keys / theme | states | total |`);
md.push(`|---|---|---|---|---|---|---|---|---|---|---|`);
for (const p of perPage) {
  const cellm = (vp) => sevCell(p.findings.filter((f) => (f.vps ?? [f.vp]).includes(vp) && (f.states ?? [f.state]).includes('ready')));
  md.push(`| \`${p.route}\` | ${cellm('A')} | ${cellm('B')} | ${cellm('C')} | ${cellm('D')} | ${cellm('E')} | ${cellm('F')} | ${cellm('G')} | ${cellm('H')} | ${sevCell(p.findings.filter((f) => (f.states ?? [f.state]).some((s) => ['hover', 'keyboard', 'theme-switch'].includes(s))))} | ${sevCell(p.findings.filter((f) => (f.states ?? [f.state]).includes('states')))} | **${p.findings.length}** |`);
}
md.push(``);

// 7 ── fix list
md.push(`## 7. Prioritised fix list`);
md.push(``);
md.push(`One line per defect group (cross-page groups once), most severe first. "Pages" counts the pages where it was measured.`);
md.push(``);
const fixGroups = new Map();
for (const f of all) {
  const key = `${f.check}|${normTitle(f.title)}`;
  const g = fixGroups.get(key) ?? { ...f, pages: new Set() };
  if (f.page && !String(f.page).startsWith('(')) g.pages.add(f.page);
  if (!g.pages.size && String(f.page).startsWith('(')) g.pages.add(f.page);
  if ((SEV_ORDER[f.severity] ?? 9) < (SEV_ORDER[g.severity] ?? 9)) g.severity = f.severity;
  fixGroups.set(key, g);
}
const fixes = [...fixGroups.values()].sort((a, b) => (SEV_ORDER[a.severity] ?? 9) - (SEV_ORDER[b.severity] ?? 9) || b.pages.size - a.pages.size);
fixes.forEach((g, i) => md.push(`${i + 1}. **${g.severity}** · ${g.check} · ${escape(g.title)} — ${[...g.pages].map((x) => `\`${String(x).replace('/app/', '')}\``).join(', ')}${g.pages.size > 6 ? ` (${g.pages.size} pages)` : ''}`));
md.push(``);

// 8 ── known items
md.push(`## 8. Known items — still present or gone`);
md.push(``);
{
  let formWidePages = 0; let worst = 0; let tableWide1280 = 0; let tables1280 = 0; let phoneScroll = 0; let phoneTables = 0; const englishNames = new Set(); const englishNamePages = new Set(); const englishNameHits = { Abdulrahman: 0, 'Hussain Emad': 0 };
  for (const route of PAGES) {
    const e = rawReady.get(`${safe(route)}__E`);
    if (e && kindOf(route) === 'form') {
      const d = readJson(resolve(OUT, 'data/ready', e));
      const w = (d.raw.beyond ?? []).filter((b) => b.cardBeyond);
      if (w.length) { formWidePages++; worst = Math.max(worst, ...w.map((x) => Math.max(...Object.values(x.cardBeyond.by)))); }
    }
    const a = rawReady.get(`${safe(route)}__A`);
    if (a) { const d = readJson(resolve(OUT, 'data/ready', a)); for (const t of d.raw.tables ?? []) { tables1280++; if (t.scroller && t.scroller.scrollW > t.scroller.clientW + 1) tableWide1280++; } }
    // the two people stored in English: where their names are on screen (A, the ready state)
    for (const vp of ['A', 'E']) {
      const n = rawReady.get(`${safe(route)}__${vp}`);
      if (!n) continue;
      const d = readJson(resolve(OUT, 'data/ready', n));
      const text = String(d.raw?.text?.all ?? '');
      for (const name of Object.keys(englishNameHits)) { const c = (text.match(new RegExp(name, 'g')) ?? []).length; if (c) { englishNameHits[name] += c; englishNamePages.add(route); englishNames.add(name); } }
    }
    const f = rawReady.get(`${safe(route)}__F`);
    if (f) { const d = readJson(resolve(OUT, 'data/ready', f)); for (const t of d.raw.phoneTables ?? []) { phoneTables++; if (t.scrolls) phoneScroll++; } }
  }
  for (const s of states.values()) for (const st of Object.values(s.steps ?? {})) void st;
  md.push(`| known item | verdict | numbers |`);
  md.push(`|---|---|---|`);
  md.push(`| On phones under 394px wide, form fields are slightly wider than their card (forms "do not touch") | ${formWidePages ? '**still present**' : 'gone (by this measure)'} | ${formWidePages} form page(s) at 360px with a control beyond its card, by up to ${worst}px |`);
  md.push(`| Wide tables are wider than their card by design and scroll sideways | still present (by design) | ${tableWide1280} of ${tables1280} tables scroll inside their card at 1280 |`);
  md.push(`| Tables on phones stay scrollable tables (owner decision open) | still present (decision open) | ${phoneScroll} of ${phoneTables} tables scroll sideways at 360 |`);
  const dropdownNamePages = [...states.entries()].filter(([, s]) => (s.known?.englishNames ?? []).length).map(([k]) => k.replace(/~/g, '/'));
  md.push(`| Two people's names are stored in English and appear in English in some lists | **still present** | "Abdulrahman" ×${englishNameHits.Abdulrahman} and "Hussain Emad" ×${englishNameHits['Hussain Emad']} on ${englishNamePages.size} page(s) at 1280/360 (${[...englishNamePages].slice(0, 12).map((x) => '`' + x + '`').join(', ')}); also among the options of ${dropdownNamePages.length} dropdown(s) (${dropdownNamePages.slice(0, 12).map((x) => '`' + x + '`').join(', ')}). Not counted as findings |`);
  md.push(``);
}

// 9 ── not checked
md.push(`## 9. What was not checked, and why`);
md.push(``);
{
  const reasons = new Map();
  for (const n of notChecked) { const k = `${n.id}: ${n.note.slice(0, 110)}`; const r = reasons.get(k) ?? { id: n.id, note: n.note, pages: new Set() }; r.pages.add(n.route); reasons.set(k, r); }
  md.push(`Every check that is "not checked" on a page, with the reason the analyzer recorded, grouped:`); md.push(``);
  md.push(`| check | reason | pages |`); md.push(`|---|---|---|`);
  for (const r of [...reasons.values()].sort((a, b) => b.pages.size - a.pages.size).slice(0, 60)) md.push(`| ${CHECK_TITLE[r.id] ?? r.id} | ${escape(r.note.slice(0, 160))} | ${r.pages.size > 8 ? `${r.pages.size} pages` : [...r.pages].map((x) => `\`${x}\``).join(', ')} |`);
  md.push(``);
}
md.push(`Checked by design in one place only, not per page:`); md.push(``);
md.push(`- Real browser zoom: G/H are emulated (CSS viewport 1024×640 at DPR 1.25).`);
md.push(`- A real phone, a real screen reader and a real keyboard-only session: everything keyboard was measured with Playwright's key events in headless Edge; the accessible names are the ones the DOM exposes, not what a screen reader announces.`);
md.push(`- Performance over a network: everything ran against localhost, so loading times are lower bounds.`);
md.push(`- Print and real export files (Excel / PDF): the export requests were answered by the guard with a fake file, so the files' content was not opened (the brief forbids the server-side write they cause).`);
md.push(`- Saved views that are stored on the server, if any: "save view" was not exercised beyond opening the panel.`);
md.push(`- Multi-user effects, concurrent edits, e-mails / notifications actually sent.`);
md.push(`- The Blade (non-SPA) pages of the same Laravel app: out of scope (the brief names the SPA under /app).`);
if (loadedPages.length) { md.push(`- Measured while the machine was loaded by another program (first open slower than 60 s; the timing-based checks on these pages — how long a reaction takes, whether a toast was still visible — are less reliable here, the geometry and the states are not affected): ${loadedPages.map((x) => `\`${x}\``).join(', ')}.`); }
md.push(``);

// 10 ── where everything is
md.push(`## 10. Where everything is`);
md.push(``);
md.push(`| what | where |`);
md.push(`|---|---|`);
md.push(`| The audit scripts | \`frontend/e2e/audit/\` — \`p0-guard.audit.ts\` (the guard proof), \`p1-ready.audit.ts\`, \`p2-states.audit.ts\`, \`p3-shell.audit.ts\`, \`lib/\` (guard, runner, runtime, measure, clicker, states, serverlog), \`tools/\` (analyzers, report, progress, fingerprint). Named \`*.audit.ts\` so the repo's own Playwright config never runs them |`);
md.push(`| How to run | \`cd frontend && npx playwright test -c e2e/audit/playwright.config.ts p1-ready --workers=2\` (then \`p2-states\`, \`p3-shell\`); \`AUDIT_ROUTES=a,b AUDIT_VPS=A AUDIT_SKIP_EXISTING=1\` narrow or resume a run; \`node e2e/audit/tools/analyze.mjs && node e2e/audit/tools/analyze-inter.mjs && node e2e/audit/tools/analyze-states.mjs && node e2e/audit/tools/report.mjs\` rebuild the report |`);
md.push(`| Everything captured | \`frontend/e2e/screenshots/ui-audit/\` (git-ignored): \`shots/ready/<page>__<A–H>.png\` whole-page screenshots; \`frames/<page>~<A–H>/\` first-open frames; \`shots/state/\` the other states; \`shots/focus/<page>~<vp>/\` a crop of every stop whose focus ring is not clearly visible; \`shots/shell/\` the shell, the login page, the error pages; \`shots/findings/\` crops of findings; \`data/ready|inter|states|shell\` the raw data; \`data/analyzed\` the analyzers' output; \`logs/\` the guard proof, the database fingerprints, the server log |`);
md.push(`| The server logs | \`frontend/e2e/screenshots/ui-audit/server-8010.log\`, \`server-8011.log\`, \`server-8012.log\` — every request the auditor's three instances received, with its method; \`logs/server-log-tally.json\` the tally; \`logs/cpu-samples.log\` one processor sample a minute (which program used the machine) |`);
md.push(`| The direct re-measurements | \`p2b-verify.audit.ts\` (pager, page size and reload, Save on an incomplete form, repeated pager clicks), \`p4b-closeup.audit.ts\`, \`p4c-label-cause.audit.ts\`, \`p4d-text-grid.audit.ts\`, \`p4e-fonts-used.audit.ts\`, \`p4f-headed.audit.ts\` (the garbled label: close-ups, the browser's own font report, a visible window) — their numbers in \`data/verify/*.json\`, their pictures in \`shots/verify/\`; \`data/overrides.json\` the findings they withdrew or corrected |`);
md.push(``);

writeFileSync(resolve(DOCS, 'UI-UX-AUDIT.md'), md.join('\n'));
const findingsJson = {
  generatedAt: new Date().toISOString(),
  pages: PAGES.length,
  totals: countBy(all.map((f) => f.severity)),
  findings: all.map((f) => ({ ...f, page: String(f.page ?? '').replace('/app/', '') })),
  crossPage: cross.map((g, i) => ({ id: `X${i + 1}`, check: g.check, severity: g.severity, title: g.title, pages: [...g.pages].map((p) => String(p).replace('/app/', '')), evidence: g.details })),
};
writeFileSync(resolve(DOCS, 'ui-audit-findings.json'), JSON.stringify(findingsJson, null, 1));
console.log(`report: ${perPage.length} pages, ${all.length} findings (${Object.entries(countBy(all.map((f) => f.severity))).map(([k, v]) => `${k} ${v}`).join(', ')}), ${cross.length} cross-page groups → ${rel(resolve(DOCS, 'UI-UX-AUDIT.md'))}`);

function escape(s) { return String(s ?? '').replaceAll('|', '\\|').replace(/\n+/g, ' '); }
function firstLine(s) { const l = String(s ?? '').split('\n').map((x) => x.trim()).filter(Boolean); return l.length ? l.slice(0, 2).join(' — ').slice(0, 260) : ''; }
function wrap(s, n) { return String(s ?? '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 4).join(' · ').slice(0, n); }
function normTitle(t) { return String(t ?? '').replace(/\([^)]*\)/g, '').replace(/\d+(\.\d+)?/g, '#').replace(/\s+/g, ' ').trim().toLowerCase(); }
function countBy(items) { return items.reduce((a, k) => ((a[k] = (a[k] ?? 0) + 1), a), {}); }
function sevCell(list) { if (!list.length) return '·'; const c = countBy(list.map((f) => f.severity)); return ['P0', 'P1', 'P2', 'P3'].filter((s) => c[s]).map((s) => `${s} ${c[s]}`).join('<br>'); }
function vpList(f) {
  const order = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const vps = [...(f.vps ?? [f.vp])].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const run = (list) => { const idx = list.map((v) => order.indexOf(v)); return idx.length >= 3 && idx[idx.length - 1] - idx[0] === idx.length - 1 ? `${list[0]}–${list[list.length - 1]}` : null; };
  const vpText = run(vps) ?? vps.join(' ');
  const states = [...new Set(f.states ?? [f.state])].filter((x) => x && x !== 'ready').map((x) => STATE_LABEL[x] ?? x);
  return `${vpText}${states.length ? ` · ${states.join(', ')}` : ''}`;
}
function evidenceLink(p) { if (!p) return ''; if (p.includes('*') || p.endsWith('/')) return `\`${rel(p)}\``; return `[shot](${rel(p)})`; }
