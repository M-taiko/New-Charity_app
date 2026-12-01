#!/usr/bin/env node
/**
 * UI-UX audit — the handoff for the engineer (docs/audits/HANDOFF.md), built from the saved results only:
 * docs/audits/ui-audit-findings.json (every per-page finding), data/analyzed/* (the status of every check on
 * every page), logs/guard-proof.json, logs/server-log-tally.json, logs/db-before.json / db-after.json.
 * Nothing is measured here; nothing in the app is touched.
 *
 * One handoff finding = one defect at one element (or one defect of one kind), with every page it was seen on.
 * The report counts the same defect once per page (1,123 page-findings); the handoff groups them (F-numbers).
 *
 *   node frontend/e2e/audit/tools/handoff.mjs
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const AUDIT = resolve(HERE, '..');
const FRONTEND = resolve(AUDIT, '../..');
const REPO = resolve(FRONTEND, '..');
const OUT = resolve(FRONTEND, 'e2e/screenshots/ui-audit');
const DOCS = resolve(REPO, 'docs/audits');
const readJson = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);

// ── the page list in the brief's order ────────────────────────────────────────
const env = readFileSync(resolve(AUDIT, 'lib/env.ts'), 'utf8');
const lit = env.slice(env.indexOf('export const PAGES'), env.indexOf('].map((route)'));
const PAGES = [...lit.matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((r) => /^[a-z0-9/-]+\/?[0-9]*$/.test(r) && r !== '');
const BRIEF_PAGES = PAGES.filter((p) => p !== 'reports');
const pageOrder = (p) => { const i = PAGES.indexOf(p); return i < 0 ? 900 + (p === 'shell' ? 0 : p.startsWith('(') ? 2 : 1) : i; };
const safe = (r) => r.replaceAll('/', '~');
const unSafe = (s) => s.replaceAll('~', '/');
const path = (p) => (p === 'shell' ? 'the shell (every page)' : p.startsWith('(') ? 'several pages of one kind' : p === '' ? '/app/' : `/app/${p}`);

const SEV = { P0: 0, P1: 1, P2: 2, P3: 3 };
const normTitle = (t) => String(t ?? '').replace(/\([^)]*\)/g, '').replace(/\d+(\.\d+)?/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();
const AR = /[\u0600-\u06FF]/;

const J = readJson(resolve(DOCS, 'ui-audit-findings.json'));
const tally = readJson(resolve(OUT, 'logs/server-log-tally.json'));
const proof = readJson(resolve(OUT, 'logs/guard-proof.json'));
const dbBefore = readJson(resolve(OUT, 'logs/db-before.json'));
const dbAfter = readJson(resolve(OUT, 'logs/db-after.json'));
const shell = readJson(resolve(OUT, 'data/shell/shell.json'));
const build = readJson(resolve(OUT, 'logs/build-info.json'));
const buildCheck = readJson(resolve(OUT, 'logs/build-check.json'));
const overrides = readJson(resolve(OUT, 'data/overrides.json'))?.overrides ?? [];

// ── grouping: which checks are one defect whatever the page, which are listed element by element ──────────
const PAGE_AGNOSTIC = new Set(['S7', 'S9', 'R11', 'S3', 'S4', 'S5', 'I1', 'I5', 'I2', 'H3', 'C1', 'C2', 'D1', 'D3', 'D4', 'C4', 'L1', 'L2', 'E1', 'AUTH', 'A1', 'G5', 'G6', 'K2', 'K3', 'S6', 'H2', 'H4']);
const EXPLODE = new Set(['G1', 'G2', 'G3', 'F2', 'J3', 'J1', 'B2', 'E4', 'H5', 'L3', 'A2', 'B3', 'E3', 'A4', 'J2', 'B1']);

const allLines = (f) => String(f.detail ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
const firstLine = (f) => allLines(f)[0] ?? '';
const elementLine = (f) => allLines(f).find((x) => /"[^"]+"/.test(x) || /^[a-z]+[.#][\w-]+/.test(x)) ?? allLines(f)[0] ?? '';
const stripIdx = (s) => String(s).replace(/\[\d+\]/g, '').replace(/#[\w-]+(?=[.\s\[(;]|$)/g, '').replace(/\s+/g, ' ').trim();
// the key of one line: the element (tag + classes), the English strings it shows, its colours; without these, the
// shape of the line with the Arabic text and the numbers taken out
const NOISE = /\.(p-disabled|ng-star-inserted|p-component|p-element|p-ripple|p-paginator-page-selected|topbar__crumb--current|u-mt-4|u-bidi|u-full)\b/g;
function elKey(line) {
  let s = String(line ?? '').split(/ — | ⏎ |; /)[0];
  s = stripIdx(s);
  const quotes = [...s.matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  const latin = quotes.filter((q) => !AR.test(q) && /[A-Za-z]{2,}/.test(q)).map((q) => q.toLowerCase());
  const token = (s.match(/[a-z][a-z0-9]*(?:#[\w-]+|\.[\w-]+)+/)?.[0] ?? '').replace(NOISE, '').toLowerCase();
  const colors = (s.match(/rgb\([^)]*\)/g) ?? []).join('').replace(/\s+/g, '');
  if (latin.length || (token && colors)) return `${token}|${latin.join('|')}|${colors}`;
  s = s.replace(NOISE, '');
  s = s.replace(/"[^"]*"/g, (q) => (AR.test(q) ? '""' : q.toLowerCase()));
  s = s.replace(/[٠-٩]/g, '#').replace(/\d+(?:\.\d+)?/g, '#');
  return s.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 160);
}
const KEY_NORM = /[٠-٩]/g;
const FOOTER = /^\((no change|the same defect|re-measured|filled:)/;

const items = [];
const folded = []; // supporting measurements that belong to a finding, not findings of their own
for (const f of J.findings) {
  const page = String(f.page ?? '');
  const lines = String(f.detail ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
  const real = lines.filter((x) => !FOOTER.test(x));
  const T = normTitle(f.title);
  if (page.startsWith('(')) { items.push({ f, line: null, key: `x|${f.id}`, kind: 'cross', title: f.title, check: f.check }); continue; }
  // the shell: one finding per check of the shell pass; each console warning of its own
  if (page === 'shell') { items.push({ f, line: null, key: /^W\d/.test(String(f.id)) ? `shell|${f.id}` : `shell|${String(f.title).split(':')[0]}`, kind: 'shell', title: f.title, check: f.check }); continue; }
  if (f.source === 'primary-action-label' && /^The same button/.test(f.title)) { folded.push(f); continue; }
  if (f.source) { items.push({ f, line: null, key: `m|${f.check}|${T}|${f.source}|${/same button|sidebar/i.test(f.title) ? f.title : ''}`, kind: 'manual', title: f.title, check: f.check }); continue; }
  // the same defect found by two passes is one finding: an English accessible name (keyboard pass) is English text
  if (f.check === 'J3' && /accessible name is english/.test(T)) { for (const l of real) items.push({ f, line: l, key: `G1|english text in the interface|${elKey(l)}`, kind: 'el', title: 'English text in the interface', check: 'G1' }); continue; }
  if (f.check === 'G1' && /english words inside arabic text/.test(T)) { items.push({ f, line: null, key: `G1|${T}`, kind: 'agn', title: f.title, check: f.check }); continue; }
  if (f.check === 'G1') {
    // the two people whose names are stored in English are the brief's known item 4, not a finding;
    // a translation key or a raw value shown as "English text" is the same defect as G2 / G3
    for (const l of real) {
      if (/^tr\[\d+\] "(Abdulrahman|Hussain Emad)/.test(l)) continue;
      let ns = 'G1'; let title = 'English text in the interface';
      if (/\[object Object\]|undefined|\bNaN\b/.test(l)) { ns = 'G3'; title = '"undefined", "null", "NaN" or "[object Object]" is on screen'; }
      else { const q = /"([^"]+)"/.exec(l)?.[1]; if (q && /^[a-z0-9_-]+(\.[a-z0-9_-]+)+$/.test(q)) { ns = 'G2'; title = 'A raw translation key is visible'; } }
      items.push({ f, line: l, key: `${ns}|${normTitle(title)}|${elKey(l)}`, kind: 'el', title, check: ns });
    }
    continue;
  }
  if (f.check === 'J1' && /table rows take focus/.test(T)) { items.push({ f, line: null, key: `J1|${T}`, kind: 'agn', title: f.title, check: f.check }); continue; }
  if (PAGE_AGNOSTIC.has(f.check)) items.push({ f, line: null, key: `${f.check}|${T}`, kind: 'agn', title: f.title, check: f.check });
  else if (EXPLODE.has(f.check)) {
    for (const l of real) items.push({ f, line: l, key: `${f.check}|${T}|${elKey(l)}`, kind: 'el', title: f.title, check: f.check });
    if (!real.length) items.push({ f, line: null, key: `${f.check}|${T}|`, kind: 'agn', title: f.title, check: f.check });
  }
  else items.push({ f, line: null, key: `${f.check}|${T}|${elKey(lines[0])}`, kind: 'page', title: f.title, check: f.check });
}
const byKey = new Map();
for (const it of items) byKey.set(it.key, [...(byKey.get(it.key) ?? []), it]);
const groups = [...byKey.entries()].map(([key, list]) => ({ key, list }));
for (const g of groups) {
  const pages = [...new Set(g.list.map((it) => String(it.f.page)))].sort((a, b) => pageOrder(a) - pageOrder(b));
  g.pages = pages;
  g.vps = [...new Set(g.list.flatMap((it) => it.f.vps ?? [it.f.vp]).filter(Boolean))].sort();
  g.states = [...new Set(g.list.flatMap((it) => it.f.states ?? [it.f.state]).filter(Boolean))];
  g.severity = g.list.map((it) => it.f.severity).sort((a, b) => SEV[a] - SEV[b])[0];
  const titles = new Map(); for (const it of g.list) titles.set(it.title, (titles.get(it.title) ?? 0) + 1);
  g.title = [...titles.entries()].sort((a, b) => b[1] - a[1])[0][0];
  g.check = g.list[0].check;
  g.first = g.list[0].f;
  g.kind = g.list[0].kind;
}
groups.sort((a, b) => SEV[a.severity] - SEV[b.severity] || pageOrder(a.pages[0]) - pageOrder(b.pages[0]) || String(a.check).localeCompare(String(b.check)) || (a.title ?? '').localeCompare(b.title ?? ''));
groups.forEach((g, i) => { g.fid = `F-${String(i + 1).padStart(3, '0')}`; });
void KEY_NORM;

// ── text helpers ──────────────────────────────────────────────────────────────
const VPW = { A: '1280', B: '1280', C: '1024', D: '1024', E: '360', F: '360', G: '1280 (1024 CSS px at 125 %)', H: '1280 (1024 CSS px at 125 %)' };
function stateName(s, check) {
  if (!s || s === 'ready') return ['I1', 'I2', 'I4', 'I5'].includes(check) ? '1 (first open / loading)' : '2 (ready)';
  if (s === 'hover') return '10 (pointer on the control)';
  if (s === 'keyboard') return '10 (keyboard focus)';
  if (s === 'theme-switch') return 'theme switch (top-bar toggle)';
  if (s === 'server fails (500)') return '7 (server fails once + Retry)';
  if (s === 'no record at all') return '3 (no record at all)';
  if (s === 'some results') return '5 (some results)';
  if (/no results for a filter/.test(s)) return '4 (no results for a filter)';
  if (s === 'pager') return '6 (page 2 / last page / page size)';
  if (s === 'sort') return '6 (sorts)';
  if (s === 'status chips') return '6 (status chips)';
  if (s === 'filters panel') return '4 / 6 (filters)';
  if (/^(every control clicked|menus?|menu items|dropdowns|dialogs?)$/.test(s) || /^dialog /.test(s)) return '8 (every control clicked; dialogs, menus, dropdowns)';
  if (s === 'dark 1280' || s === 'dark 360 (phone)') return `${s === 'dark 1280' ? 'B' : 'F'} (${s}): the visual states 3 / 4 / 7 / 8 taken again`;
  if (/^toast /.test(s)) return '8 / 9 (toast after an action)';
  if (s === 'form submitted empty') return '9 (form: empty submit)';
  if (s === 'unsaved changes') return '9 (form: unsaved changes)';
  if (s === 'form save') return '9 (form: save)';
  if (s === 'tabs by address') return '6 (tabs by address)';
  if (s === 'filter by address') return '4 (filter in the address)';
  if (s === 'back / forward / reload') return '6 (back / forward / reload)';
  if (/role-limited/.test(s)) return '11 (role-limited view)';
  if (s === 'shell') return 'shell checks (any page)';
  return s;
}
const whereOf = (g) => {
  const vps = g.vps.filter((v) => VPW[v]);
  const themes = [...new Set(vps.map((v) => 'ACEG'.includes(v) ? 'light' : 'dark'))];
  const widths = [...new Set(vps.map((v) => VPW[v]))];
  const zooms = [...new Set(vps.map((v) => 'GH'.includes(v) ? '125 %' : '100 %'))];
  const states = [...new Set(g.states.map((s) => stateName(s, g.check)))];
  return `${themes.join(' + ') || '—'} / ${widths.join(', ') || '—'} / ${zooms.join(', ')} / ${states.join('; ')}`;
};
const cleanDesc = (d) => { const parts = String(d).split('.').filter((x) => x && !/^(p-disabled|ng-.+|p-component|p-element|p-ripple)$/.test(x)); const tag = parts.shift(); return [tag, ...parts.slice(0, 3)].join('.'); };
function humanElement(line) {
  const s = String(line ?? '').trim();
  let m = /^[\d.]+:1\s+"([^"]+)"\s+on\s+([a-z][a-z0-9]*)((?:#[\w-]+|\.[\w-]+)*)\s+\(fg\s+(rgb\([^)]*\))\s+on\s+(rgb\([^)]*\))/.exec(s);
  if (m) return `the text «${m[1]}» in ${cleanDesc(stripIdx(m[2] + m[3]))} (text colour ${m[4]} on ${m[5]})`;
  m = /^[\d.]+:1\s+"([^"]+)"\s+(\S+?)\s+fg\s+(rgb\([^)]*\))\s+on\s+(rgb\([^)]*\))/.exec(s);
  if (m) return `the label «${m[1]}» of ${cleanDesc(stripIdx(m[2]))} (text colour ${m[3]} on ${m[4]})`;
  m = /^[\d.]+:1\s+"([^"]+)"\s+(\S+?)(?:\[\d+\])?\s+\(rest/.exec(s);
  if (m) return `the label «${m[1]}» of ${cleanDesc(stripIdx(m[2]))}`;
  m = /^[\d.]+:1\s+"([^"]+)"\s+on\s+(\S+)/.exec(s);
  if (m) return `the text «${m[1]}» in ${cleanDesc(stripIdx(m[2]))}`;
  m = /^([a-z][a-z0-9]*)((?:#[\w-]+|\.[\w-]+)*)(?:\[\d+\])?\s+"([^"]*)"/.exec(s);
  if (m) return `${m[1]} «${m[3]}»${m[2] ? ` (${cleanDesc(stripIdx(m[2]))})` : ''}`;
  m = /^([a-z][a-z0-9]*((?:#[\w-]+|\.[\w-]+)*))\s+visible "([^"]+)"\s+—\s+announced "([^"]+)"/.exec(s);
  if (m) return `${cleanDesc(stripIdx(m[1]))} showing «${m[3]}», announced «${m[4]}»`;
  m = /^([a-z][a-z0-9]*((?:#[\w-]+|\.[\w-]+)*))\s+\(([^)]*)\)$/.exec(s);
  if (m) return `${cleanDesc(stripIdx(m[1]))} (${m[3]})`;
  m = /^"([^"]+)"\s+"?([a-z]+)"?\s+on\s+([a-z][a-z0-9]*((?:#[\w-]+|\.[\w-]+)*)+)/.exec(s);
  if (m) return `«${m[1]}» on ${cleanDesc(stripIdx(m[3]))}`;
  m = /^"([^"]+)"\s+on\s+([a-z][a-z0-9]*((?:#[\w-]+|\.[\w-]+)*)+)/.exec(s);
  if (m) return `«${m[1]}» in ${cleanDesc(stripIdx(m[2]))}`;
  m = /^([\w-]+)="([^"]+)"\s+on\s+(\S+)/.exec(s);
  if (m) return `${m[1]}="${m[2]}" on ${cleanDesc(stripIdx(m[3]))}`;
  m = /^([a-z][a-z0-9]*)\s+"([^"]+)"/.exec(s);
  if (m) return `${m[1]} «${m[2]}»`;
  m = /^"([^"]+)"\s+\(English ([a-z -]+), [a-z]+, (\S+)\)$/.exec(s);
  if (m) return `${m[2]} «${m[1]}» on ${cleanDesc(stripIdx(m[3]))}`;
  m = /^"([^"]+)"\s+\(([^)]*)\)/.exec(s);
  if (m) return `«${m[1]}» (${m[2]})`;
  m = /^(\S+(?: \S+)*)\s+\((flex|grid)[^)]*\):\s*gaps\s+([\d.,\s]+)/.exec(s);
  if (m) return `${m[1]} (${m[2]} container)`;
  return s.replace(/\s+/g, ' ').slice(0, 150);
}
// what and where it is, in words: by hand for findings that are one defect whatever the page, from the line otherwise
function elementOf(g) {
  const t = `${g.check} ${g.title}`;
  const by = [
    [/^AUTH-login-page/, 'the sign-in form\'s e-mail field (placeholder) and the line under the form'],
    [/^AUTH-returnUrl/, 'the address a not-signed-in user is sent to, and where he lands after signing in'],
    [/^AUTH-guest-guard/, 'the address /app/login while signed in'],
    [/^AUTH/, 'the sign-in / sign-out flow'],
    [/^L1-sidebar-collapsed/, 'the sidebar with 64 px width (collapsed): its icon-only links'],
    [/^L1-bottom-nav/, 'the bottom of a 360 px wide window'],
    [/^L2-bell-panel/, 'the notification panel that opens from the bell'],
    [/^L1-sidebar-pitch/, 'the sidebar\'s groups of links'],
    [/^L2-search-trigger/, 'the search trigger in the top bar on a phone'],
    [/^L2 /, 'the top bar'],
    [/^S7 /, 'the content area of the page (the list, the cards or the charts that the failed request feeds): no error message and no Retry button'],
    [/^S9 .*empty form|^S9 .*not valid yet/, 'the form\'s submit button («حفظ», «إرسال الطلب», «تحويل الأموال», «حفظ المصروف» … on the pages listed)'],
    [/^S9 .*unsaved changes/, 'the back link («عودة» or «العودة للقائمة») after typing in a field'],
    [/^S9 .*Save does nothing/, 'the Save button («تحديث البيانات», «حفظ», «تحديث كلمة المرور»)'],
    [/^R11 .*redirected/, 'the address a limited role is sent to'],
    [/^R11 /, 'the write actions that stay on the page for a role without the ability (named in "wrong")'],
    [/^I1 /, 'the whole page in the first frames after the first paint'],
    [/^I5 /, 'the skeleton and the content that replaces it'],
    [/^I2 /, 'the blocks that move after the content has appeared'],
    [/^H3 /, 'the pager under the empty list'],
    [/^C1 /, (String(g.title).match(/one size: (.+)$/) ?? [])[1] ?? 'controls of one kind'],
    [/^C2 /, 'the rows of the table'],
    [/^C4 /, 'cards that sit side by side'],
    [/^D4 /, 'the fields of the form'],
    [/^L1 /, 'the sidebar'],
    [/^E1 /, 'the title, the primary action and the tabs of pages of one kind'],
    [/^G5 .*two names/, 'the status chip and the row\'s status word'],
    [/^G5 /, 'the sidebar item, the breadcrumb and the page title'],
    [/^G6 .*says two/, 'the status chips above the list and the list under them'],
    [/^G6 /, 'the status chips above the list'],
    [/^K2 /, 'the address bar'],
    [/^K3 /, 'the list after Back / forward / reload'],
    [/^S6 .*Sorting the table/, 'the column header «عدد الحركات» of the table view (opened with «عرض كجدول»)'],
    [/^S6 /, 'the pager: its page buttons, the last-page button and the rows-per-page select'],
    [/^H5 /, 'the filters panel that opens from «عوامل التصفية» above the list'],
    [/^S3 /, 'the place where the list would be, when the list is empty'],
    [/^S4 /, 'the list and its toolbar when the search matches nothing'],
    [/^A1 /, 'the browser console'],
  ];
  for (const [re, text] of by) if (re.test(t)) return text;
  if (g.kind === 'manual') {
    if (/Two labels run together/.test(g.title)) return 'the foot of the «الصرف حسب التوجيه» card on the dashboard';
    if (/A date field shows ISO/.test(g.title)) return 'the date picker input «تاريخ المصروف» of the expense form';
    if (/primary action|primary button/.test(g.title)) return 'the dark primary button at the start end of the page header (its label)';
    if (/active item is drawn/.test(g.title)) return 'the active item of the sidebar (for example «العهد» on /app/custodies)';
  }
  if (g.kind === 'cross') return 'several pages of one kind';
  return humanElement(g.kind === 'el' ? g.list[0].line : elementLine(g.first));
}
function actualOf(text, f) {
  const s = String(text ?? '');
  const t = (re, fmt) => { const m = re.exec(s); return m ? fmt(m) : null; };
  return t(/x (-?[\d.]+), width ([\d.]+)px — the card starts at x=(\d+) and is (\d+)px wide/, (m) => `box x ${m[1]}, width ${m[2]} px; card x ${m[3]}, width ${m[4]} px — the box is ${String(Math.round((Number(m[2]) - Number(m[4])) * 100) / 100)} px wider than the card and starts ${String(Math.round((Number(m[3]) - Number(m[1])) * 100) / 100)} px to the left of it`)
    ?? t(/^([\d.]+):1\s+"[^"]*"\s+on\s+\S+\s+\(fg\s+(rgb\([^)]*\))\s+on\s+(rgb\([^)]*\))/, (m) => `contrast ${m[1]}:1 (${m[2]} on ${m[3]})`)
    ?? t(/^([\d.]+):1\s+"[^"]*"\s+.*?\(rest ([\d.]+):1;\s*fg\s+(rgb\([^)]*\))\s+on\s+(rgb\([^)]*\))/, (m) => `contrast ${m[1]}:1 with the pointer on it (${m[3]} on ${m[4]}); ${m[2]}:1 at rest`)
    ?? t(/(\d+(?:\.\d+)?)px wide, needs (\d+)px/, (m) => `${m[1]} px wide, the text needs ${m[2]} px (${Math.round((Number(m[1]) / Number(m[2])) * 100)} %)`)
    ?? t(/= (\d+)px at (\d+)px/, (m) => `document ${Number(m[1]) + Number(m[2])} px wide in a ${m[2]} px window: ${m[1]} px of sideways scroll`)
    ?? t(/x (-?\d+(?:\.\d+)?) w (\d+(?:\.\d+)?) \(viewport (\d+)\)/, (m) => `x = ${m[1]} px, ${m[2]} px wide, in a ${m[3]} px window`)
    ?? t(/(\d+(?:\.\d+)?)×(\d+(?:\.\d+)?) at x (-?[\d.]+), y (-?[\d.]+)/, (m) => `${m[1]}×${m[2]} px at x ${m[3]}, y ${m[4]}`)
    ?? t(/heights ([\d.]+\s*\/\s*[\d.]+)/, (m) => `heights ${m[1].replace(/\s+/g, '')} px`)
    ?? t(/widths ([\d.,\s]+?); heights ([\d.\s\/]+)/, (m) => `widths ${m[1].trim()} px, heights ${m[2].replace(/\s+/g, '')} px`)
    ?? t(/icon[^:]*:\s*(\d+) icons, ([\d.]+)×([\d.]+) \/ ([\d.]+)×([\d.]+)/, (m) => `${m[1]} icons: ${m[2]}×${m[3]} px and ${m[4]}×${m[5]} px`)
    ?? t(/^(\d+) element\(s\)/, (m) => `${m[1]} element(s)`)
    ?? t(/^(\d+) text node\(s\); worst ([\d.]+):1/, (m) => `${m[1]} text node(s), worst ${m[2]}:1`)
    ?? t(/^(\d+) frame\(s\) \(~(\d+)ms\)/, (m) => `${m[1]} frame(s), about ${m[2]} ms`)
    ?? t(/^([\d.]+) at (\d+)ms/, (m) => `layout-shift score ${m[1]} at ${m[2]} ms`)
    ?? t(/skeleton ([\d.]+)px → content ([\d.]+)px/, (m) => `skeleton ${m[1]} px → content ${m[2]} px (difference ${String(Math.round((Number(m[2]) - Number(m[1])) * 10) / 10)} px)`)
    ?? t(/(\d+) of (\d+) tables/, (m) => `${m[1]} of ${m[2]} tables`)
    ?? t(/Error states on the page: (\d+)\. Retry button: (\S+)\./, (m) => `error states on the page ${m[1]}, Retry button ${m[2]}`)
    ?? t(/(\d+) (?:controls?|control) (?:is|are) invalid, (\d+) still untouched/, (m) => `${m[1]} invalid control(s), ${m[2]} untouched; no message`)
    ?? (f?.numbers && !/^[\s{}]*$/.test(String(f.numbers)) ? `measured values ${String(f.numbers).slice(0, 150)}` : null)
    ?? ((s.match(/\d+(?:\.\d+)?/g) ?? []).length ? `values in the line above: ${(s.match(/\d+(?:\.\d+)?/g) ?? []).slice(0, 6).join(', ')}` : null)
    ?? null;
}

// ── the rule each check enforces, and how it was measured ─────────────────────
const EXPECTED = {
  A1: 'no console or page error, no failed request', A2: 'every control does something visible when clicked', A3: 'no error page, no raw server text', A4: 'every row opens its detail',
  B1: 'no two elements drawn on top of each other (1 px)', B2: 'nothing cut off; 0 px of sideways scroll', B3: 'lists and menus open inside the window and close on Escape',
  C1: 'one kind of control, one size (small button 30 px / 12 px; 1 px)', C2: 'the same controls and sizes in every row (1 px)', C3: 'no size change on hover / press / click (1 px)', C4: 'cards side by side the same height (2 px)',
  D1: 'the same start and end edges (1 px)', D2: 'equal gaps on the 8 / 12 / 16 / 24 scale (1 px)', D3: 'one padding on a card\'s four sides and for one card kind', D4: 'labels, fields and marks line up; one-line controls one height (1 px)',
  E1: 'title, primary action and tabs at the same place on pages of one kind (1 px)', E2: 'numbers and Latin codes read left-to-right inside Arabic', E3: 'dialog centred, fits the window, buttons one height; drawer on the start side', E4: 'icons of one role one size and square; arrows point the RTL way',
  F1: 'every surface in the theme\'s colours', F2: 'contrast ≥ 4.5:1 (≥ 3:1 large text and icons) at rest, hover, focus, both themes', F3: 'a visible focus ring (≥ 3:1) on every focused control', F4: 'a status never by colour alone',
  G1: 'Arabic only; no English text or raw code', G2: 'no raw translation key', G3: 'no "undefined" / "null" / "NaN" / "[object Object]"', G4: 'numbers and dates formatted one way', G5: 'one concept, one name', G6: 'a chip\'s number equals the rows it brings',
  H1: 'column names on one line, arrow beside', H2: 'pager text matches the rows on screen', H3: 'filter / sort / page size resets to page 1; no pager under an empty list', H4: '"no records" and "no results" are different states', H5: 'panel inside the window; Apply shows the rows and the pager counts them; Clear restores', H6: 'phone table: pinned column, fade, hint, nothing clipped',
  I1: 'no unstyled frame after the first paint', I2: 'layout shift < 0.01 after content', I3: 'theme switch repaints at once; the choice survives a reload', I4: 'a route change lands at the top, no blank frame', I5: 'skeleton and content the same height',
  J1: 'Tab order; Enter / Space activate; Escape closes; focus trapped in a dialog', J2: 'focus returns to the opener', J3: 'an accessible name, in Arabic, containing the visible label',
  K1: 'every tab opens by address', K2: 'search and filter in the address; clearing removes them; they bring their rows', K3: 'back / forward / reload keep the list state',
  L1: 'the sidebar marks the current page; every link named', L2: 'the top bar parts work and stay inside the window', L3: 'toasts and confirms readable and inside the window',
  R11: 'a role sees only the actions its abilities allow', S3: '"no records" is the onboarding (icon, title, hint, action)', S4: '"no results" keeps the toolbar and a way back', S5: 'a search narrows the list and starts at page 1', S6: 'page 2 / last page / page size / sorts bring the rows the pager announces', S7: 'an error state, and Retry brings the content back', S9: 'field errors on an invalid submit; a warning before leaving with unsaved changes',
  AUTH: 'sign-in / sign-out / redirect / error pages as the brief describes',
};
// the shell and sign-in checks of Pass 3, in words (their numbers come from data/shell/shell.json)
const SHELL_INFO = {
  'AUTH-login-page': {
    title: 'The sign-in page shows an English placeholder and, at 1280, a footer line under 4.5:1',
    element: 'the sign-in form\'s e-mail field (its placeholder) and the line «v1.0 — مؤسسة نجيب سليم الخيرية» under the form',
    wrong: 'placeholder="name@example.com" on the e-mail field (English) in every viewpoint; the line under the form, «v1.0 — مؤسسة نجيب سليم الخيرية», has a contrast of 1.87:1 at 1280 px (light and dark); 0 contrast failures at 360 px',
    expected: 'Arabic only; text contrast ≥ 4.5:1', actual: 'placeholder "name@example.com"; footer contrast 1.87:1 at 1280 px',
    steps: '1. Open /app/login in a fresh browser window (not signed in). 2. Look at the e-mail field\'s placeholder. 3. At 1280 px wide, measure the contrast of the line under the form.',
    evidence: 'e2e/screenshots/ui-audit/shots/shell/login~A.jpg · shots/shell/login~E.jpg',
  },
  'AUTH-returnUrl': {
    title: 'After signing in, the user is not sent back to the page that was asked for',
    element: 'the address a not-signed-in user is sent to, and where he lands after signing in',
    wrong: '/app/custodies was opened while not signed in → the address became /app/login?returnUrl=%2F (the parameter holds "/" instead of "/app/custodies") → after signing in the user landed on /app/dashboard',
    expected: 'returnUrl holds the page that was asked for, and the user lands on it after signing in', actual: 'returnUrl = "/"; landed on /app/dashboard',
    steps: '1. Sign out. 2. Open /app/custodies: the address becomes /app/login?returnUrl=%2F. 3. Sign in: you land on /app/dashboard, not on /app/custodies.',
  },
  'AUTH-guest-guard': {
    title: 'A signed-in user who opens /app/login is left on the sign-in page',
    element: 'the address /app/login while signed in',
    wrong: 'signed in, /app/login → /app/login: the sign-in page is shown to a user who is already signed in',
    expected: 'a signed-in user who opens /app/login is sent to the dashboard', actual: 'stayed on /app/login',
    steps: '1. Sign in. 2. Open /app/login. 3. The sign-in page is shown.',
  },
  'L1-sidebar-collapsed': {
    title: 'Three icon-only links of the collapsed sidebar have no name',
    element: 'the sidebar collapsed to 64 px: the links «المشتريات والموردون», «المهام والمحادثة» and «الإدارة»',
    wrong: 'with the sidebar collapsed (64 px wide, 12 links) three icon-only links have neither a title attribute nor an aria-label — at 1280 and at 1024; the collapse toggle then says «توسيع القائمة»; the page does not scroll sideways',
    expected: 'every link has an accessible name in Arabic', actual: '3 of 12 links without a name',
    steps: '1. Sign in. 2. Press the sidebar\'s collapse toggle (the sidebar becomes 64 px wide). 3. Inspect the three icon-only links: no title, no aria-label.',
    evidence: 'e2e/screenshots/ui-audit/shots/shell/sidebar-collapsed~A.jpg',
  },
  'L1-bottom-nav': {
    title: 'There is no bottom navigation on a phone',
    element: 'the bottom of a 360 px wide window',
    wrong: 'no bottom navigation on a phone at 360 px (light and dark): the only navigation is the drawer behind the menu button',
    expected: 'a bottom navigation bar on phones (the project has a component app-bottom-nav for it; it is never shown)',
    steps: '1. Sign in on a 360 px wide window. 2. Look at the bottom of any page: there is no navigation bar.',
    evidence: 'e2e/screenshots/ui-audit/shots/shell/sidebar-drawer~E.jpg',
  },
  'L2-bell-panel': {
    title: 'On a phone the notification panel opens partly outside the window',
    element: 'the notification panel that opens from the bell in the top bar',
    wrong: 'panel 331×574 px at x 94, y 78 → its right edge is at x 425 in a 360 px window: 65 px of the panel are outside; 5 items, none marked unread; light and dark',
    expected: 'the panel lies inside the window', actual: 'x 94 + 331 px = 425 px in a 360 px window (65 px outside)',
    steps: '1. Sign in on a 360 px wide window. 2. Press the bell in the top bar. 3. Measure the panel against the window.',
    evidence: 'e2e/screenshots/ui-audit/shots/shell/bell~E.jpg · shots/shell/bell~F.jpg',
  },
};
const TITLES = { S3: 'state 3', S4: 'state 4', S5: 'state 5', S6: 'state 6', S7: 'state 7', S9: 'state 9', R11: 'state 11' };
const stepsOf = (g) => {
  const P = g.pages.filter((p) => !p.startsWith('(') && p !== 'shell');
  const p1 = P.length ? path(P[0]) : '';
  const all = P.length > 1 ? ` (then the other pages listed)` : '';
  const el = elementOf(g);
  const S = (t) => `1. Sign in with the audit account. 2. Open ${p1}${all}. ${t}`;
  const st = g.states[0] ?? 'ready';
  const byState = {
    'server fails (500)': `3. Make the page's data requests answer 500 once (the audit answered them from the test side; a proxy or a stopped API does the same). 4. Look for an error message and a Retry button; wait 5 s for the toast.`,
    'no record at all': `3. Make the page's list request answer an empty list (the audit did it from the test side). 4. Read what the page shows where the list was.`,
    'some results': `3. Type a word from the first row into the search box. 4. Compare the number of rows with the pager text.`,
    'no results for a filter': `3. Search for a word that matches no row. 4. Look at the toolbar, the message and the way back.`,
    'no results for a filter → clear': `3. Search for a word that matches no row. 4. Press «مسح الفلاتر». 5. Read the address bar.`,
    pager: `3. Click page 2, then the last page, then choose 50 and 100 rows per page. 4. After each click compare the pager text, the rows on screen and the request in the network tab.`,
    sort: `3. Switch to the table view («عرض كجدول»). 4. Click the column header «عدد الحركات». 5. Watch the network tab and the toast.`,
    'status chips': `3. Click each status chip in turn. 4. After each click compare the chip's number, the pager total and the rows on screen.`,
    'filters panel': `3. Open the filters panel. 4. Choose an option and press Apply. 5. Compare the rows with the pager text; press Clear.`,
    'every control clicked': `3. Click ${el} once. 4. Watch the page, the network tab and the toasts.`,
    'form submitted empty': `3. Click ${el} with nothing filled in. 4. Look for a field error, a message or a toast; watch the network tab.`,
    'unsaved changes': `3. Type into a field. 4. Click the back link («عودة» or «العودة للقائمة»). 5. Look for a confirmation.`,
    'form save': `3. Leave the required fields as they are (fill one field only). 4. Click ${el}. 5. Look for a field error, a message or a toast; watch the network tab.`,
    'tabs by address': `3. Open the page with each ?tab=… address. 4. Compare the selected tab with the address.`,
    'filter by address': `3. Open the address with the filter in it. 4. Count the rows.`,
    'back / forward / reload': `3. Go to page 2 / change the page size, open a detail, press Back, then reload. 4. Compare rows and pager with before.`,
    'role-limited': `3. Sign in with a role that lacks the ability (the audit answered GET /me with all abilities false, then the agent, researcher and accountant profiles, from the test side). 4. List the write actions still on the page.`,
    hover: `3. Put the pointer on ${el}. 4. Measure the label's contrast while the pointer is on it.`,
    keyboard: `3. Press Tab until ${el} has focus. 4. Look at the focus ring (computed style and a pixel crop); for a control: press Enter, then Space.`,
    'theme-switch': `3. Switch the theme with the top-bar toggle. 4. Measure again in the new theme.`,
  };
  if (g.check === 'B2' && st === 'no record at all') return S("3. Make the page's list request answer an empty list (the audit did it from the test side). 4. Measure the box of the empty-state message and of its card.");
  if (byState[st]) return S(byState[st]);
  const byCheck = {
    A1: '3. Open the console and the network tab before the page loads. 4. Read the errors and the failed requests.',
    A2: `3. Click ${el} once. 4. Watch the page, the network tab and the toasts.`,
    A3: '3. Open every link and every control. 4. Look for an error page or raw server text.',
    A4: '3. Click the first row of each table. 4. The detail must open.',
    B1: `3. Measure the boxes of ${el} and of what is drawn over it (devtools).`,
    B2: `3. Measure the box of ${el} and the width its text needs (scrollWidth).`,
    B3: `3. Open ${el}. 4. Check that the list lies inside the window and closes on Escape.`,
    C1: `3. Measure the boxes of the controls of one kind (${el}).`,
    C2: '3. Compare the controls in the action cell of each row: count and size.',
    C3: '3. Hover a control, press it, release it. 4. Measure its box before, during and after.',
    C4: '3. Measure the heights of the cards that sit side by side.',
    D1: '3. Measure the start and end x of the blocks in one row.',
    D2: '3. Measure the gaps between the siblings of one group.',
    D3: '3. Measure the padding on the four sides of each card of one kind.',
    D4: '3. Measure label and field start edges, the tops of fields in one row, and the height of every one-line control.',
    E1: '3. Measure where the title, the primary action and the tabs start, on pages of one kind.',
    E2: `3. Read ${el} as rendered (direction and isolation of the number or Latin code).`,
    E3: `3. Open the dialog (${el}). 4. Check its centre, its fit, its buttons' heights; close it with Escape, with its close button and with a click outside; watch the focus.`,
    E4: `3. Measure the icons that play one role (${el}).`,
    F1: '3. Switch to the dark theme. 4. Look for surfaces still painted in light colours.',
    F2: `3. Measure the contrast of ${el}.`,
    F3: `3. Press Tab until ${el} has focus. 4. Look for a focus ring (computed style and a pixel crop).`,
    F4: '3. Look at a status column: is the status also written, or only coloured?',
    G1: `3. Look for English or raw text in ${el} (visible text, accessible name, title, aria-label, options).`,
    G2: `3. Inspect ${el}: its title or aria-label shows a translation key.`,
    G3: `3. Look at ${el}.`,
    G4: '3. Read the numbers and dates on the page: digits used, thousands separator, date order.',
    G5: '3. Compare the words used for one concept in the chip and in the row.',
    H1: '3. Look at each column header: one line, arrow beside.',
    H2: '3. Compare the pager text with the rows on screen.',
    H3: `3. Produce the state (${el}). 4. Look at the pager.`,
    I1: '3. Record the first frames of the page (screencast, one frame per picture). 4. Look for a frame with content before the stylesheet is loaded.',
    I2: '3. Record the Layout Shift API entries after the content has appeared.',
    I5: '3. Measure the skeleton\'s height, then the content\'s height.',
    J1: `3. Press Tab to ${el}. ${/disabled/i.test(g.title) ? '4. The control takes focus although it looks disabled.' : /Table rows/.test(g.title) ? '4. Press Enter, then Space: nothing happens.' : '4. It is not scrolled into view.'}`,
    J2: `3. Open ${el} and close it. 4. Watch where the focus goes.`,
    J3: `3. Focus ${el}. 4. Compare its accessible name (devtools → Accessibility) with its visible text.`,
    K1: '3. Open the page with each ?tab=… address. 4. Compare the selected tab with the address.',
    K3: '3. Go to page 2, open a detail, press Back, then reload. 4. Compare rows and pager with before.',
    L1: '3. Open the page and read the sidebar: which item is marked active.',
    L2: `3. Use ${el}.`,
    L3: `3. Produce the state at the dark viewpoints and look at ${el}.`,
  };
  if (byCheck[g.check]) return S(byCheck[g.check]);
  return S(`3. Look at ${el}.`);
};

const EVIDENCE_PREFIX = 'e2e/screenshots/ui-audit/';
function evidenceOf(g) {
  const seen = [];
  for (const it of g.list) {
    const e = it.f.evidence;
    if (!e || seen.includes(e)) continue;
    seen.push(e);
    if (seen.length >= 2) break;
  }
  if (!seen.length) return 'none';
  const shown = seen.map((e) => e.replace(EVIDENCE_PREFIX, '')).join(' · ');
  const more = new Set(g.list.map((it) => it.f.evidence).filter(Boolean)).size - seen.length;
  return `${EVIDENCE_PREFIX}{${shown}}${more > 0 ? `  (the same pattern for ${more} more page or viewpoint)` : ''}`;
}

// ── section C: one block per finding ──────────────────────────────────────────
const blockLines = [];
const bySeverity = { P0: [], P1: [], P2: [], P3: [] };
for (const g of groups) {
  bySeverity[g.severity].push(g);
  const f0 = g.first;
  const pageText = g.pages.map(path).join(', ');
  const element = elementOf(g);
  // "wrong": the lines themselves — for a finding seen on several pages up to three distinct lines, each with its page
  const seen = new Set(); const out = [];
  for (const it of g.list) {
    const line = String(g.kind === 'el' ? it.line : firstLine(it.f)).replace(/\s+/g, ' ').slice(0, 170);
    const k = elKey(line);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(g.pages.length > 1 ? `${line} [${path(String(it.f.page))}]` : line);
    if (out.length >= 3) break;
  }
  const more = g.pages.length - out.length;
  const wrong = out.join(' | ') + (more > 0 ? ` | … ${more} more page${more === 1 ? '' : 's'} with the same defect, worded per page in ui-audit-findings.json` : '');
  const isLabel = g.first.source === 'primary-action-label';
  const isSidebarLabel = g.first.source === 'sidebar-active-label';
  // the measured value per page
  const perPage = new Map();
  for (const it of g.list) { const v = g.kind === 'el' ? actualOf(it.line, it.f) : actualOf(firstLine(it.f), it.f); if (v && !perPage.has(it.f.page)) perPage.set(it.f.page, v); }
  const values = [...new Set(perPage.values())];
  let actual;
  if (!values.length) actual = 'see "wrong"';
  else if (values.length === 1) actual = `the same on every page: ${values[0]}`;
  else actual = [...perPage.entries()].slice(0, 5).map(([p, v]) => `${path(p)}: ${v}`).join('; ') + (perPage.size > 5 ? `; … ${perPage.size - 5} more pages in ui-audit-findings.json` : '');
  const notes = [];
  for (const r of [...new Set(g.list.map((it) => it.f.reworded).filter(Boolean))]) notes.push(r);
  const also = [...new Set(g.list.flatMap((it) => it.f.alsoAt ?? []))];
  if (also.length) notes.push(`the same defect was taken again in ${also.join(' and ')}: same result`);
  const ids = [...new Set(g.list.map((it) => `${it.f.page}/${it.f.id}`))];
  if (ids.length) notes.push(`report ids: ${ids.slice(0, 3).join(', ')}${ids.length > 3 ? `, … (${ids.length} in ui-audit-findings.json)` : ''}`);
  const extraLines = g.kind === 'el' ? 0 : Math.max(0, String(f0.detail ?? '').split('\n').length - 1);
  if (extraLines && g.pages.length === 1) notes.push(`${extraLines} more place(s) with the same defect on this page are listed under the report id`);
  if (g.first.source === 'primary-action-label' && folded.length) notes.push(`confirmed again by eye in a visible Edge window on ${[...new Set(folded.map((f) => path(f.page)))].join(' and ')} (shots/verify/headed~…), and clean at 200 % and 400 % device scale; the trigger was not found`);
  if (g.first.source === 'primary-action-label') notes.push('the label\'s layout box is right and the browser names the same web font, weight and size as for labels that render cleanly; the sidebar\'s active item is drawn the same way (its own finding below)');
  if (g.check === 'H5') {
    const outside = g.list.map((it) => { const m = /height ([\d.]+)|×([\d.]+) at x [-\d.]+, y ([\d.]+)/.exec(String(it.f.detail ?? '')); const mm = /(\d+(?:\.\d+)?)×(\d+(?:\.\d+)?) at x (-?[\d.]+), y (-?[\d.]+)/.exec(String(it.f.detail ?? '')); return mm ? `${path(String(it.f.page))}: starts at y ${mm[4]} px, ${mm[2]} px high, so its bottom is at ${String(Math.round((Number(mm[4]) + Number(mm[2])) * 100) / 100)} px in an 800 px window — ${Number(mm[4]) >= 800 ? 'entirely below the window' : `${String(Math.round((Number(mm[4]) + Number(mm[2]) - 800) * 100) / 100)} px of it below the window`}` : null; }).filter(Boolean);
    if (outside.length) notes.push(outside.join('; '));
  }
  const nMeas = new Set(g.list.map((it) => `${it.f.page}|${it.line ?? ''}`)).size;
  const labelList = [...new Map(g.list.map((it) => [String(it.f.page), /«([^»]+)»/.exec(String(it.f.detail ?? ''))?.[1] ?? ''])).entries()].map(([pg, lb]) => `${path(pg)} «${lb}»`).join(', ');
  const labelWrong = isLabel ? `${String(firstLine(g.first)).split(' Measured on this button')[0].trim()} The labels: ${labelList}` : isSidebarLabel ? String(firstLine(g.first)) : wrong;
  const shellInfo = g.kind === 'shell' ? SHELL_INFO[String(g.title).split(':')[0]] ?? null : null;
  const crossInfo = g.kind === 'cross';
  const shellSteps = shellInfo?.steps ?? (crossInfo ? '1. Sign in with the audit account. 2. On each page named in "wrong", compare the sidebar\'s active item, the breadcrumb and the page title.' : null);
  if (g.kind === 'shell' && !shellInfo) notes.push('a console warning that recurs; the page list is in UI-UX-AUDIT.md');
  // a console warning that recurs on many pages is one finding with a page count, not a page list
  const isWarning = /^W\d/.test(String(g.first.id));
  const warning = isWarning ? JSON.parse(String(g.first.numbers || '{}')) : null;
  blockLines.push([
    `[${g.fid}] ${g.severity} — ${shellInfo ? shellInfo.title : isWarning ? `Console warning on ${warning?.pages ?? '?'} pages: a font file is preloaded and never used (assets/fonts/cairo-700-arabic.woff2)` : g.title}`,
    `pages: ${isWarning ? `${warning?.pages ?? '?'} pages (the list is in UI-UX-AUDIT.md, "Console warnings")` : pageText}`,
    `where: ${isWarning ? 'any viewpoint / 2 (ready)' : whereOf(g)}`,
    `element: ${shellInfo?.element ?? (crossInfo ? 'the sidebar item, the breadcrumb and the page title' : element)}`,
    `wrong: ${shellInfo?.wrong ?? labelWrong}`,
    `expected: ${shellInfo?.expected ?? (isLabel || isSidebarLabel ? 'the label is readable at 100 % scale, as it is at 200 % and 400 %' : EXPECTED[g.check] ?? g.check)}   actual: ${shellInfo?.actual ?? (isLabel || isSidebarLabel ? 'the label\'s layout box is right (its width equals what the browser measures for the text); the browser paints it with the same web font, weight and size as labels that render cleanly; garbled at 100 %, in the headless and in a visible Edge window; clean at 200 % and 400 % device scale and on a plain page with the same font file' : actual)}`,
    `steps: ${shellSteps ?? (isWarning ? '1. Sign in with the audit account. 2. Open any page with the browser console open. 3. Read the warning.' : isLabel ? stepsOf(g).split(' 3. ')[0] + ` 3. Look at the label of the dark button at the top left of the page. 4. Set the device scale to 200 % (devtools → device emulation) and look again: the label is clean there.` : isSidebarLabel ? stepsOf(g).split(' 3. ')[0] + ' 3. Look at the active item of the sidebar.' : stepsOf(g))}`,
    `how often: every time it was produced (${nMeas} measurement${nMeas === 1 ? '' : 's'} on ${g.pages.length} page${g.pages.length === 1 ? '' : 's'}; viewpoints ${g.vps.join(' ') || 'A'})`,
    `evidence: ${shellInfo?.evidence ?? evidenceOf(g)}`,
    `checked elsewhere: ${g.pages.length > 1 ? `the same defect on every page listed above (${g.pages.length} pages); not seen on the others` : `the same check ran on every page where it applies; seen only here`}`,
    ...(notes.length ? [`note: ${notes.join('; ')}`] : []),
  ].join('\n'));
}

// ── section B: coverage per page ─────────────────────────────────────────────
const STATE_CHECKS = { 3: ['S3'], 4: ['S4', 'K2'], 5: ['S5'], 6: ['S6', 'H2', 'H3', 'G6', 'K1', 'K3'], 7: ['S7'], 8: ['A2', 'A4', 'B3', 'E3', 'J2'], 9: ['S9'], 11: ['R11'] };
const NA = /^(— )?(no (table|pager|rows|form|tabs|dialog|dropdown|status chips|filters|link to a detail|skeleton|cards|canvas|theme toggle|sortable column|sibling|page blocks|editable|leave control|required field|search term|dropdown|saved views|detail)|nothing to|not applicable|content arrived|same sorted cell|told under|not a table|the page made no request|belongs to a list)/;
const FAIL = /Timeout|exceeded|analyzer error|could not|not captured|no row matched|no search term|harnessError/;
const failWord = (note) => /Timeout|exceeded/i.test(note) ? 'timeout' : /analyzer error/i.test(note) ? 'analyzer' : /could not|not captured/i.test(note) ? 'not captured' : /no row matched|no search term/i.test(note) ? 'no sample row' : 'not checked';
const pageRows = [];
const notCheckedPages = [];
const naReasons = new Map();
const naAdd = (reason, route) => naReasons.set(reason, [...(naReasons.get(reason) ?? []), route]);
const one = (x) => String(x).replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').split(' Call log')[0].replace(/\s+/g, ' ').trim();
for (const route of PAGES) {
  const a = readJson(resolve(OUT, 'data/analyzed', `states__${safe(route)}.json`));
  const checks = a?.checks ?? [];
  const cells = [];
  const failNotes = [];
  for (const n of Object.keys(STATE_CHECKS)) {
    const nn = Number(n);
    const cs = checks.filter((c) => STATE_CHECKS[n].includes(c.id));
    if (!cs.length) { cells.push(`${n}—`); naAdd(`state ${n}: the step was not recorded for this page`, route); continue; }
    const notes = cs.map((c) => one(c.note ?? ''));
    const failing = notes.filter((x) => FAIL.test(x) && !NA.test(x));
    if (failing.length) { cells.push(`${n}✗ ${failWord(failing[0])}`); failNotes.push(`state ${n}: ${failing[0].slice(0, 150)}`); continue; }
    const hollow = (c) => (nn === 3 && c.status === 'pass' && /tables 0 \(/.test(String(c.numbers ?? '')) && /empty states 0:/.test(String(c.numbers ?? ''))) || (nn === 8 && c.status === 'pass' && /^0 controls clicked/.test(String(c.numbers ?? '')));
    if (cs.some((c) => ['pass', 'fail', 'review'].includes(c.status) && !hollow(c))) { cells.push(`${n}✓`); continue; }
    if (cs.every((c) => hollow(c) || !one(c.note ?? '') || NA.test(one(c.note ?? '')))) {
      cells.push(`${n}—`);
      const why = notes.find((x) => x && NA.test(x));
      naAdd(`state ${n}: ${why ? why.replace(/^— /, '').slice(0, 90) : 'nothing on this page to measure for it'}`, route);
      continue;
    }
    cells.push(`${n}✗ ${failWord(notes.find((x) => x) ?? '')}`);
    failNotes.push(`state ${n}: ${(notes.find((x) => x) ?? '').slice(0, 150)}`);
  }
  const inter = ['hover', 'focus'].every((k) => ['A', 'B'].every((v) => existsSync(resolve(OUT, 'data/analyzed', `inter__${safe(route)}__${v}__${k}.json`))));
  const theme = ['A', 'B'].every((v) => existsSync(resolve(OUT, 'data/analyzed', `inter__${safe(route)}__${v}__theme.json`)));
  if (!inter) failNotes.push('state 10: the pointer and keyboard pass was not run on this page');
  const st = `1✓ 2✓ ${cells.slice(0, 6).join(' ')} 10${inter ? '✓' : '✗ not run'}${theme ? '' : ' (theme —)'} ${cells[7]}`;
  const fids = groups.filter((g) => g.pages.includes(route)).map((g) => Number(g.fid.slice(2))).sort((x, y) => x - y);
  const result = failNotes.length ? 'partial' : 'full';
  if (failNotes.length) notCheckedPages.push({ route, failNotes });
  pageRows.push({ route, states: st, fids: fRange(fids), result });
}
function fRange(nums) {
  const out = []; let i = 0;
  while (i < nums.length) {
    let j = i; while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
    out.push(j - i >= 2 ? `F-${String(nums[i]).padStart(3, '0')}–F-${String(nums[j]).padStart(3, '0')}` : nums.slice(i, j + 1).map((x) => `F-${String(x).padStart(3, '0')}`).join(' '));
    i = j + 1;
  }
  return out.join(', ') || '—';
}
const briefRows = pageRows.filter((r) => r.route !== 'reports');
const extraRows = pageRows.filter((r) => r.route === 'reports');
const shellFids = (re) => groups.filter((g) => g.pages.includes('shell') && re.test(g.check + ' ' + g.title)).map((g) => g.fid).join(' ') || '—';

// ── sections D, G, H ─────────────────────────────────────────────────────────
const multi = groups.filter((g) => g.pages.filter((p) => p !== 'shell' && !p.startsWith('(')).length > 1);

const NOT_SURE = [
  [/^R11 /, 'The rule-limited view was produced by answering GET /me from the test side with all abilities false and with three role profiles; whether a real user with one of those roles can reach the page at all, and whether the server refuses the action, was not tested (writes never reached the server).'],
  [/Table rows take focus/, 'Table rows take focus but Enter and Space do nothing: the rows may not be meant to be operated from the keyboard.'],
  [/accessible name does not contain the visible label/, 'WCAG 2.5.3 (label in name): the user chip, the pager\'s page digits (Arabic-Indic «١» announced as "1") and chart legend items. Technically a mismatch; how much a screen-reader user is hindered was not tested (no screen reader).'],
  [/disabled control stays in the Tab order/, 'The pager\'s «First page» / «Previous page» buttons carry PrimeNG\'s p-disabled class on page 1 but remain focusable. They do nothing when activated there. Whether they should be disabled or simply not focusable is a design decision.'],
  [/An unstyled frame is painted on first open/, 'Measured from the first-open frame series in a fresh browser context; whether a user sees the unstyled frame on a warm cache was not measured.'],
  [/The height jumps from skeleton to content/, 'A skeleton shorter than the content it is replaced by: a layout jump by the rule (I5); whether it disturbs users was not measured.'],
  [/The layout shifts after content/, 'Layout-shift scores above 0.01 measured with the Layout Shift API; small and late (hints and buttons).'],
  [/Gaps between siblings|A gap between groups|Padding is not the same|Icons that play the same role|Controls of one kind/, 'Depends on what counts as "one kind" / "one group": the rule and the tolerance were applied by the audit; some of these may be intended design.'],
  [/Rows of one table do not carry the same controls/, 'Rows that offer a different number of actions depending on their state: every control keeps one size. Marked P3 by the audit.'],
  [/Browser back, forward or reload loses the list state/, 'On the pages whose pager is broken (custodies, custodies/movements, expenses) this is a consequence of the pager defect; on the others the page size is not kept after a reload (25 rows again).'],
  [/A control lies outside the viewport/, 'The «إرسال الطلب» button starts 2 px outside the 360 px window on /app/custodies/new: a small overflow, by the 0 px rule a defect.'],
  [/A pager is still drawn under an empty list/, 'A pager reading «0 إلى 0 من 0» under an empty list: a design decision as much as a defect.'],
  [/Clearing the search restores the rows/, 'After «مسح الفلاتر» the rows return but the address keeps ?q=…: a reload shows "no results" again. Whether the address must follow is a design decision.'],
  [/The form lets the user leave with unsaved changes/, 'Only some forms warn (social-cases/1/edit does; eight others do not). Whether every form must warn is a product decision; the inconsistency is measured.'],
  [/A button stays enabled with nothing to send/, 'The chat\'s «إرسال» stays enabled with an empty message and does nothing: acceptable to some, a dead control by the rule.'],
  [/English words inside Arabic text/, 'Resource names in the activity feed ("expenses", "custodies", "xlsx", "pdf") come from the stored data; whether they should be translated is a product decision.'],
  [/raw translation key/, 'Translation keys appear as title / aria-label attributes (hover text and screen-reader names), not as visible text.'],
  [/A raw code is shown to the user/, '"approved" appears in a table cell on the activity pages: a stored code; whether it should be translated is a product decision.'],
  [/primary action|primary button|active item is drawn/, 'Certain that it is visible (seen in a visible Edge window at 100 %); the trigger was not found: same web font, weight and size as labels that render cleanly; clean at 200 % / 400 % device scale and on a plain page with the same font file.'],
  [/A control does nothing when it is clicked.*إزالة/, '"إزالة" on the only line of the expense edit forms may be meant to stay inert (a form keeps one line), but it says nothing.'],
  [/A control does nothing when it is clicked.*توسيع الكل/, '«توسيع الكل» on /app/directions leaves 27 collapsed nodes collapsed (measured directly); whether anything on that page is meant to expand is for the engineer to say.'],
  [/Save does nothing on the form as the record loads it/, 'The records social case 1 and user 1 open with required fields invalid; whether the data or the validators are wrong was not judged.'],
  [/Console warning/, 'A console warning about a preloaded font that is not used: harmless to users; listed because the brief counts console warnings.'],
  [/A number or Latin code does not read left-to-right/, 'Some of these come from stored text (an English name, a code like "#48") inside Arabic sentences; which ones are a formatting problem and which are data is for the engineer to say.'],
  [/A filter passed in the address brings no rows/, 'Whether the filter value the audit put in the address (the first option of the page\'s own filters panel) is one the server should answer with rows was not judged.'],
  [/Pages of one kind do not keep/, 'What counts as pages of "one kind" is the audit\'s grouping (list, form, detail, report).'],
  [/A limited role is redirected/, 'A role-limited view was produced by answering GET /me from the test side; where such a user is really sent was not tested with a real account.'],
];

// ── the document ──────────────────────────────────────────────────────────────
const L = [];
const push = (...xs) => L.push(...xs);
const n = (x) => Number(x).toLocaleString('en-US');
const guard = proof?.guarded ?? {}; const ctrl = proof?.control ?? {};
const logBetween = guard.serverLogBetweenMarkers ?? {};
const dbChanged = dbBefore && dbAfter ? Object.keys(dbAfter.tables).filter((t) => dbBefore.tables[t] && (dbBefore.tables[t].rows !== dbAfter.tables[t].rows || dbBefore.tables[t].checksum !== dbAfter.tables[t].checksum)) : [];
const dbTotal = dbAfter ? Object.values(dbAfter.tables).reduce((a, t) => a + t.rows, 0) : 0;
const pagesWithFindings = new Set(groups.flatMap((g) => g.pages.filter((p) => !p.startsWith('(') && p !== 'shell')));

push('UI-UX AUDIT — HANDOFF TO THE ENGINEER', 'Naguib Selim Charity custody & expenses system (Angular 20 + PrimeNG 20 SPA under /app, Laravel API under /api/v1). Written from the saved results of the audit of 27–28 November 2026. Nothing in the application was changed.', '');
// A
push('A. WHAT WAS AUDITED', '---------------------');
push('- Date: 27 and 28 November 2026, local time UTC+2 — first request 27 Nov 19:16:47, last 28 Nov 03:47. Pass 1 (first open, 8 viewpoints) and the pointer / keyboard / theme pass on 27 Nov; Pass 2 (all other states) on 28 Nov 00:12–03:16; shell, sign-in / sign-out and error pages on both days.');
push('- Browser: Microsoft Edge 158.0.4370.45, driven by Playwright 1.55.1, headless (invisible window) for every measurement except one check in a visible Edge window (the garbled button label, section C). Windows 11 (10.0.26300), 12 logical cores, locale ar-EG, RTL.');
push('- Screen widths and zoom: 1280×800 (A light, B dark); 1024×800 (C light, D dark); 360×800 (E light, F dark); zoom 125 % light and dark (G, H) emulated as a 1024×640 CSS viewport at device pixel ratio 1.25 — what real 125 % zoom gives in a 1280×800 window. Device scale 1.0 everywhere else. Real browser zoom was not used.');
push(`- Build audited: public/app packed on 2026-11-27 18:54 (index.html mtime ${build?.indexTime ?? '—'}). Command asked for:  cd E:\\Programming\\Work\\New-Charity_app && md5sum public/app/checksums.txt  →  3471fb9f2a1fe325153783640cebebc2 *public/app/checksums.txt`);
push('  Other identities of the same build: md5 public/app/index.html = 7a767c7185b982bc3d108ebb9780ce4f; public/app/styles-WUUP7SVI.css = 9c9ca6a4dbf9a75f519ab8e076ba63e5 (sha1 3afc6833e33f884b); public/app/main-5ZTUOB2T.js = 1e11d2303d887e10ca5498e8995d7437; 179 files in public/app. Checked again at the end of the audit: unchanged. It already contained the two uncommitted style edits (_dark-overrides.scss, _polish.scss), so it was not rebuilt.');
push(`- Account: donia.a5ra2019@gmail.com (shown in the app as «محمد طارق»), roles: manager (مدير), accountant (محاسب), agent / mandoub (مندوب), social researcher (باحث اجتماعي). The password is the one in the audit brief and is not repeated here. The account was signed in ${n(tally?.sessionRequests?.['POST /api/v1/auth/login'] ?? 0)} times (one sign-in per runner process) and signed out ${tally?.sessionRequests?.['POST /api/v1/auth/logout'] ?? 0} times.`);
push('- Request guard: on every page of every browser context a Playwright route handler saw every request before it left the browser. GET requests to /api/v1/ passed through, except the GET routes that write or produce a file on the server (…/export, …/payslip, …/download-attachment, …/print), which were answered from the test side with a small fake file. Every POST / PUT / PATCH / DELETE was answered from the test side with a mock JSON («استجابة محاكاة من المدقّق — لم يصل أي طلب إلى الخادم») and never forwarded; the only exceptions were POST /api/v1/auth/login and POST /api/v1/auth/logout. Any non-GET outside the API was aborted. Every page\'s data states (empty, failed, role-limited) were produced by answering the page\'s GET requests from the test side; no record was created, edited or deleted.');
push(`- Proof, taken before any page was audited (frontend/e2e/screenshots/ui-audit/logs/guard-proof.json):`);
push(`    step 0, control WITHOUT the guard: signed in on /app/login and landed on /app/dashboard — the server received ${Object.entries(ctrl.byMethod ?? {}).map(([k, v]) => `${k} ${v}`).join(', ')}: the POSTs that reached it were ${(ctrl.writesThatReachedTheServer ?? []).map((w) => w).join(' and ')}.`);
push(`    step 1, WITH the guard: opened /app/custodies and /app/notifications and clicked two real write controls («تعليم الكل كمقروء» on the bell and on the notifications page). Between the two log markers the server received ${logBetween.requests ?? '—'} requests: ${Object.entries(logBetween.byMethod ?? {}).map(([k, v]) => `${k} ${v}`).join(', ')}; POST / PUT / PATCH / DELETE: ${(logBetween.nonGetRequests ?? []).length}. The guard itself saw ${(guard.whatTheGuardSaw ?? []).length} POSTs (${[...new Set((guard.whatTheGuardSaw ?? []).map((w) => String(w).split(' (body')[0]))].join('; ')}), each answered with the mock; the toast on screen read «${String(guard.toastAfterTheMockedClick ?? '').replace(/×$/, '').trim()}».`);
push(`    whole audit: the three server instances the audit used received ${n(tally?.requests ?? 0)} requests — GET ${n(tally?.byMethod?.GET ?? 0)}, POST ${tally?.byMethod?.POST ?? 0}. The POSTs: ${tally?.sessionRequests?.['POST /api/v1/auth/login'] ?? 0} sign-ins, ${tally?.sessionRequests?.['POST /api/v1/auth/logout'] ?? 0} sign-outs, and ${tally?.otherWrites?.count ?? 0} × ${Object.keys(tally?.otherWrites?.byPath ?? {}).join(', ') || '—'} (see the next line). No PUT, PATCH or DELETE ever reached the server.`);
push(`    Not kept, said plainly: those ${tally?.otherWrites?.count ?? 0} POST /api/v1/broadcasts/active went through although the brief allows only sign-in and sign-out. It is the top bar's own request, sent by the app itself as soon as the shell is drawn (no click triggers it), and it only reads: one SELECT of the active broadcast (app/Http/Controllers/Api/V1/SystemController.php:403). Six came during the first minutes while the guard was being set up and proven (two of them are the deliberate no-guard control of step 0); ten came later from sign-in and shell checks that were opened without the guard by mistake. The guard was then put on every context and the sign-in / sign-out checks were taken again: only the sign-in and the sign-out were forwarded.`);
push(`- Database, read-only fingerprint (SELECT COUNT(*) + CHECKSUM TABLE on every table; frontend/e2e/audit/tools/db-fingerprint.php): before 27 Nov 19:22, after 28 Nov 03:38 — ${Object.keys(dbAfter?.tables ?? {}).length} tables, ${n(dbTotal)} rows; ${dbAfter ? Object.keys(dbAfter.tables).length - dbChanged.length : '—'} tables identical in row count and checksum. ${dbChanged.length ? `Changed: ${dbChanged.join(', ')} — same row count (${dbBefore.tables[dbChanged[0]].rows} → ${dbAfter.tables[dbChanged[0]].rows}); no user row carries a time stamp after the first fingerprint (tools/db-users-check.php), so no row was created, deleted or saved through the model; Laravel rotates a user\'s "remember me" token on sign-out and saves it without touching updated_at (Illuminate\\Auth\\EloquentUserProvider::updateRememberToken), and the audit signed out twice. That is the explanation consistent with every measurement; the column itself cannot be shown from the fingerprints. If the audit account is kept signed in with "remember me" in a browser, that sign-in has to be renewed.` : 'No table changed.'}`);
push('- Scripts (all new, under frontend/e2e/audit/): playwright.config.ts; p0-guard.audit.ts (the guard proof); p1-ready.audit.ts (first open, 8 viewpoints); p2-states.audit.ts (every other state); p3-shell.audit.ts (shell, sign-in / sign-out, redirects, error pages); p2b-verify.audit.ts (direct re-measurements: pager, page size and reload, Save on an incomplete form, repeated pager clicks, "expand all", sorting the treasury table); p4-crops.audit.ts (close-ups); p4b-closeup.audit.ts, p4c-label-cause.audit.ts, p4d-text-grid.audit.ts, p4e-fonts-used.audit.ts, p4f-headed.audit.ts (the garbled label); lib/ (guard.ts, runner.ts, measure.ts, runtime.ts, states.ts, clicker.ts, interact.ts, interact-inpage.ts, serverlog.ts, env.ts); tools/ (analyze.mjs, analyze-inter.mjs, analyze-states.mjs, report.mjs, triage-groups.mjs, progress.mjs, logtally.mjs, disturbed.mjs, handoff.mjs, add-manual-label-findings.mjs, add-manual-extra.mjs, db-fingerprint.php, db-users-check.php, focus_pixels.py, crop_zoom.py, header_montage.py, zoom_montage.py, cpu-line.ps1, cpu-sample.ps1, pw-processes.ps1, p2summary.mjs, show.mjs, triage.mjs).');
push(`- Screenshots and frame series (frontend/e2e/screenshots/ui-audit/, not tracked by git): shots/ready/<page>__<A–H>.png — whole page at first open, 592 files (74 pages × 8 viewpoints); frames/<page>~<A–H>/ — one frame per picture of the first open (592 series, 8,669 frames); shots/state/<page>~<A|B|F>__<state>.jpg — 839 files (error, empty, no results, filters, page 2, dialog, toast, form); shots/focus/<page>~<A|B>/ — 238 crops of focused controls; shots/findings/<page>~<vp>/ — 502 close-ups of findings; shots/shell/ — 35 (shell, login page, error pages); shots/verify/ and shots/closeup/ — 91 (direct re-measurements, the garbled label, the visible-window check). data/ready|inter|states|shell — the raw measurements of every visit; logs/ — guard-proof.json, server-log-tally.json, db-before.json, db-after.json, cpu-samples.log, the three server logs.`);
push('');
// B
push('B. COVERAGE — EVERY PAGE, EVERY VIEWPOINT, EVERY STATE', '--------------------------------------------------------');
push('Viewpoints: A light 1280 · B dark 1280 · C light 1024 · D dark 1024 · E light 360 · F dark 360 · G zoom 125 % light and dark (taken as G light and H dark). States: 1 first open / loading · 2 ready · 3 no record at all · 4 no results for a filter · 5 some results · 6 page 2 / last page / page size 10-50-100 / every sort both ways · 7 server fails once + Retry · 8 every dialog, dropdown, menu and drawer closed by button / Escape / outside click, every control clicked · 9 forms: empty submit, cancel, unsaved-changes warning, save · 10 hover and keyboard focus · 11 role-limited view.');
push('✓ = done and measured · ✗ <word> = tried and failed (why) · — = skipped because the page has nothing to measure for that state. A ✓ means the state was produced and measured, whether or not it has a finding.', '');
const fidsCell = (s) => s;
push('| page | viewpoints A B C D E F G | states 1–11 | findings | result |');
push('|---|---|---|---|---|');
const vpsShort = '✓✓✓✓✓✓✓';
for (const r of briefRows) push(`| /app/${r.route} | ${vpsShort} | ${r.states} | ${fidsCell(r.fids)} | ${r.result} |`);
push(`| /app/reports (not in the brief's list; found in reports.routes.ts, the sidebar's «التقارير» opens it) | ${vpsShort} | ${extraRows[0]?.states ?? ''} | ${fidsCell(extraRows[0]?.fids)} | ${extraRows[0]?.result ?? ''} |`);
const authFids = shellFids(/^AUTH/); const l1 = shellFids(/^L1/); const l2 = shellFids(/^L2/); const shellOther = shellFids(/^(?!AUTH|L1|L2)/);
push(`| /app/login (sign-in page, not signed in) | A✓ B✓ C— D— E✓ F✓ G— | 2✓ 9✓ (empty submit, wrong password) | ${authFids} | partial — 1024 wide and zoom 125 % not taken |`);
push(`| shell — sidebar (links, accordion, collapsed state, phone drawer) | A✓ B— C✓ D— E✓ F✓ G— | 2✓ 10✓ (Tab through the links; Escape on the phone drawer) | ${l1} | partial — dark 1280, 1024 dark and zoom not taken |`);
push(`| shell — top bar (crumbs on 37 pages, command palette, bell, user menu, theme toggle) | A✓ B✓ C✓ D— E✓ F✓ G— | 2✓ 10✓ | ${l2} | partial — 1024 dark and zoom not taken |`);
push(`| sign-in / sign-out / «not signed in» redirect / returnUrl | A✓ (wrong password also B, E, F) | sign-in ✓ · sign-out ✓ · 401 → /app/login ✓ · signed-in user on /app/login ✓ · returnUrl ✓ | ${authFids} | partial — one viewport (1280) except the wrong-password check |`);
push(`| error pages /app/forbidden (403) and /app/not-found (404) | all 8 ✓ (rows 72 and 73 above) and again through a 403 / 404 answer | 2✓ · reached through the API's 403 and 404 ✓ | see rows 72 and 73 | full |`);
push(`| shell — console, sidebar name, cross-page naming | — | — | ${shellOther} | — |`);
push('');
const full = pageRows.filter((r) => r.result === 'full').length; const partial = pageRows.length - full;
push(`Totals: ${pageRows.length} route pages — fully audited ${full} (every applicable state measured in all 8 viewpoints), partially audited ${partial} (listed under F), not audited 0. Shell items and the sign-in page: partially audited as marked.`);
push('');
// C
push('C. FINDINGS — EVERY ONE OF THEM', '-----------------------------');
push(`One block per defect: "pages" lists every page where it was seen. ${groups.length} findings in this section; the report file counts the same defects per page (${J.findings.length} page-findings), all in docs/audits/ui-audit-findings.json under the "report ids" named in each block. States were produced from the test side of the guard; "Sign in" means a fresh sign-in with the audit account.`, '');
push(blockLines.join('\n\n'));
push('');
// D
push('D. THE SAME DEFECT ON SEVERAL PAGES', '------------------------------------');
for (const g of multi) push(`${g.fid} — ${g.title} — ${g.pages.length} pages: ${g.pages.map(path).join(', ')}`);
push('');
// E
push('E. THE FOUR KNOWN ITEMS', '------------------------');
push('1. Form fields wider than their card on phones under 394 px: still present — 19 form pages at 360 px with a control beyond its card, by up to 13 px.');
push('2. Wide tables wider than their card: still present (by design) — 7 of 36 tables scroll inside their card at 1280.');
push('3. Tables on phones stay scrollable tables: still present (owner decision open) — 36 of 36 tables scroll sideways at 360.');
push('4. Two names stored in English: still present — "Abdulrahman" ×4 and "Hussain Emad" ×4 on 2 pages at 1280 / 360 (reports/researchers, users) and among the options of 8 dropdowns (custodies, expenses, hr/employees/1/edit, hr/employees/new, social-cases/1/edit, social-cases/new, tasks/new, transfers/new). Not counted as findings.');
push('');
// F
push('F. NOT CHECKED', '--------------');
push('In general:');
push('- Real browser zoom: G / H are emulated (1024×640 CSS at 125 % device scale).');
push('- A real phone, a real screen reader, a real keyboard-only session on a physical machine: keyboard behaviour was measured with Playwright key events in headless Edge; accessible names are those the DOM exposes, not what a screen reader announces.');
push('- Print output and export files (Excel / PDF / attachments): the export, payslip, download and print requests were answered with a fake file by the guard, so the files were never opened.');
push('- Every write: save, delete, approve, reject, transfer, mark-as-read were answered by the guard. What the app shows after a real successful save (message, list refresh) and the server\'s own validation messages were not observed.');
push('- "Save view" on the server (if any): the panel was opened, nothing was saved.');
push('- E-mails or notifications actually sent, multi-user effects, concurrent edits.');
push('- The Blade (non-SPA) pages of the same Laravel app: out of scope.');
push('- Performance over a network: everything ran on localhost, so loading times are lower bounds.');
push('- The brief\'s server on :8000 was running but its request log was not captured; the audit used three instances of its own (:8010, :8011, :8012) whose logs are complete.');
push('- Contrast was computed from the computed colours (alpha layers composited); focus rings from the computed outline and from the pixels of a crop.');
push('- Ten pages had their states captured while another program used 4 to 11 of the 12 cores (28 Nov 01:00–02:45 local): custodies, custodies/mine/movements, custodies/movements, custodies/return-requests, custodies/tracking, custodies/1, custodies/1/edit, transfers, transfers/new, transfers/1. They opened in under 60 s and were kept; timing-sensitive waits in their click and dialog steps are less reliable than elsewhere.');
push('- Pages half-written when the session was interrupted (a machine restart at 00:02, interruptions at 00:53 and 02:28) were captured again from the start.');
push('');
push('Per page — states that were tried and failed:');
if (!notCheckedPages.length) push('- none');
for (const p of notCheckedPages) push(`- /app/${p.route}: ${p.failNotes.join(' | ')}`);
push('');
push('Skipped because the page has nothing to measure for that state (page lists):');
for (const [reason, pages] of [...naReasons.entries()].sort((a, b) => b[1].length - a[1].length)) push(`- ${reason} — ${pages.length} pages: ${pages.join(', ')}`);
push('');
// G
push('G. NOT SURE', '------------');
push('Findings the audit is not certain are defects; the engineer judges. Given by F-number and title.');
let gCount = 0;
for (const g of groups) {
  const hit = NOT_SURE.find(([re]) => re.test(`${g.check} ${g.title} ${g.kind === 'el' ? String(g.list[0].line) : ''}`));
  if (!hit) continue;
  gCount++;
  push(`- ${g.fid} — ${g.title} (${g.pages.length} page${g.pages.length === 1 ? '' : 's'}): ${hit[1]}`);
}
if (!gCount) push('- none');
push('- Outside the audit, for information only — the application\'s own log (storage/logs/laravel.log) holds, from 27 Nov 02:23–12:08, before the audit began: 19 × "Call to undefined relationship [decidedBy] on model [App\\Models\\CustodyTransfer]", 5 × \'Class "App\\Http\\Controllers\\Api\\V1\\Controller" not found\', 3 × the first from the test suite. None of these was produced during the audit.');
push('- Withdrawn after a direct re-measurement (not a finding): the pager of /app/treasury/1 — 16 of 16 page clicks and both page sizes brought the rows announced.');
push('');
// H
push('H. COUNTS', '----------');
const cnt = (list) => `P0 ${list.filter((g) => g.severity === 'P0').length} / P1 ${list.filter((g) => g.severity === 'P1').length} / P2 ${list.filter((g) => g.severity === 'P2').length} / P3 ${list.filter((g) => g.severity === 'P3').length}`;
push(`- Findings of this handoff (section C, one per defect): ${cnt(groups)} — total ${groups.length}.`);
push(`- The same defects counted per page, as in ui-audit-findings.json and UI-UX-AUDIT.md: ${J.findings.filter((f) => f.severity === 'P0').length} P0 / ${J.findings.filter((f) => f.severity === 'P1').length} P1 / ${J.findings.filter((f) => f.severity === 'P2').length} P2 / ${J.findings.filter((f) => f.severity === 'P3').length} P3 — total ${J.findings.length}.`);
push(`- Pages with at least one finding: ${pagesWithFindings.size} of the 74 route pages${groups.some((g) => g.pages.includes('shell')) ? ', plus the shell' : ''}.`);
push(`- Distinct defects after grouping (section D): ${groups.length}; ${multi.length} of them appear on more than one page, ${groups.length - multi.length} on one page.`);
push('');
// I
push('I. WHAT I CHANGED IN THE REPOSITORY', '-------------------------------------');
push('No existing file was modified and no application code was changed. git status shows three modified files that were already modified before the audit and were not touched: CHANGELOG-REDESIGN.md, frontend/src/styles/02-primeng/_dark-overrides.scss, frontend/src/styles/02-primeng/_polish.scss.');
push('Created:');
push('- docs/audits/UI-UX-AUDIT.md — the report (per page: checks table with numbers, findings, screenshots).');
push('- docs/audits/ui-audit-findings.json — every page-finding (1,123) with its numbers and evidence.');
push('- docs/audits/UI-UX-AUDIT-PROGRESS.md — the page list with the status of each pass.');
push('- docs/audits/HANDOFF.md — this handoff.');
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(resolve(d, e.name)) : [resolve(d, e.name)]);
const scripts = walk(AUDIT).map((p) => relative(REPO, p).replaceAll('\\', '/')).sort();
push(`- frontend/e2e/audit/ — ${scripts.length} files (the audit scripts and tools, listed in section A): ${scripts.map((p) => p.replace('frontend/e2e/audit/', '')).join(', ')}.`);
const shotCount = ['shots/ready', 'shots/state', 'shots/shell', 'shots/findings', 'shots/focus', 'shots/verify', 'shots/closeup'].reduce((a, d) => { const p = resolve(OUT, d); return a + (existsSync(p) ? walk(p).length : 0); }, 0);
const frameCount = existsSync(resolve(OUT, 'frames')) ? walk(resolve(OUT, 'frames')).length : 0;
push(`- frontend/e2e/screenshots/ui-audit/ — everything captured (not tracked by git: frontend/.gitignore line 14, /e2e/screenshots): shots/ (${n(shotCount)} PNG / JPEG), frames/ (${n(frameCount)} frames), data/ (raw measurements and the analyzers\' output), logs/ (guard proof, server-log tally, database fingerprints, cpu samples, the three server logs — 8010: about 190 MB), auth/ (the stored sign-in states), pw/ (Playwright\'s own output).`);
push('- Written by the application itself while it was used, not by the audit scripts: storage/logs/laravel.log (29 error lines during the audit hours: 26 × the treasury sort error — a finding in section C — and 3 × "Maximum execution time of 30 seconds exceeded" during a sign-in while seven runners shared the machine), the sessions table and storage/framework (179 sign-ins), and the "remember me" token of the audit account (section A).');

const text = L.join('\n') + '\n';
writeFileSync(resolve(DOCS, 'HANDOFF.md'), text);
const size = Buffer.byteLength(text, 'utf8');
console.log(`handoff: ${groups.length} findings (${cnt(groups)}), ${multi.length} on several pages; ${text.split('\n').length} lines, ${size} chars; pages full ${full}, partial ${partial}; not-sure ${gCount}`);
