#!/usr/bin/env node
/**
 * UI-UX audit — the analyzer. Turns the raw measurement of each visit
 * (data/ready/*.json, data/states/*.json) into checks and findings. Pure Node,
 * no browser: thresholds can be tuned and every visit re-judged in seconds.
 *
 *   node frontend/e2e/audit/tools/analyze.mjs            # every stored visit
 *   node frontend/e2e/audit/tools/analyze.mjs custodies  # one route
 *
 * A check is "pass" only with its numbers written next to it. Anything the
 * visit did not look at is "not checked" — never "pass".
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { phoneTableViolations } from '../../gates.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, '../../screenshots/ui-audit');

// ── helpers ─────────────────────────────────────────────────────────────────
const lum = ([r, g, b]) => {
  const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
/** distinct values within a tolerance */
const clusters = (vals, tol = 1) => {
  const out = [];
  for (const v of [...vals].filter((x) => Number.isFinite(x)).sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && v - last.max <= tol) { last.max = v; last.n += 1; } else out.push({ min: v, max: v, n: 1 });
  }
  return out;
};
const fmtC = (cl) => cl.map((c) => (c.min === c.max ? `${round1(c.min)}` : `${round1(c.min)}–${round1(c.max)}`)).join(' / ');
const round1 = (v) => Math.round(v * 10) / 10;
const uniq = (vals) => [...new Set(vals)];
const ARabic = (t) => /[\u0600-\u06FF]/.test(String(t));
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const toEn = (s) => [...s].map((c) => { const i = AR_DIGITS.indexOf(c); return i >= 0 ? String(i) : c; }).join('');
const stripIds = (el) => String(el ?? '').replace(/\[\d+\]/g, '');
const first = (arr, n = 6) => (arr ?? []).slice(0, n);

const SCALE = [8, 12, 16, 24, 32, 40, 48, 64, 80, 96];
const onScale = (g) => SCALE.some((s) => Math.abs(s - g) <= 1);

// ── one visit ───────────────────────────────────────────────────────────────
export function analyze(data) {
  const raw = data.raw ?? {};
  const vp = data.vp;
  const dark = vp.theme === 'dark';
  const rtl = raw.meta?.dir !== 'ltr';
  const where = `${data.routeUsed ?? data.route} [${vp.name}]`;
  const checks = [];
  const findings = [];
  const pass = (id, numbers, note = '') => checks.push({ id, status: 'pass', numbers: String(numbers), note });
  const fail = (id, numbers, note = '') => checks.push({ id, status: 'fail', numbers: String(numbers), note });
  const na = (id, why) => checks.push({ id, status: 'not checked', numbers: '', note: why });
  const F = (check, severity, title, detail, numbers, extra = {}) =>
    findings.push({ id: `U${String(findings.length + 1).padStart(3, '0')}`, page: data.routeUsed ?? data.route, route: data.route, vp: vp.name, theme: vp.theme, width: vp.width, state: data.state ?? 'ready', check, severity, title, detail, numbers: numbers ? JSON.stringify(numbers) : '', ...extra });

  const meta = raw.meta ?? {};
  let environment = false;
  const text = raw.text?.all ?? '';
  const body = raw.text?.body ?? '';
  const attrs = raw.attrs ?? [];
  const controls = raw.controls ?? [];
  const tables = raw.tables ?? [];
  const samples = raw.text?.samples ?? [];

  // ── A1 console / page errors / failed requests ────────────────────────────
  {
    const errors = (data.events?.console ?? []).filter((c) => c.type === 'error');
    const warns = (data.events?.console ?? []).filter((c) => c.type === 'warning');
    const pageErrors = data.events?.pageErrors ?? [];
    const failed = (data.events?.failed ?? []).filter((f) => !/ERR_ABORTED/.test(f.error));
    const bad = (data.events?.badResponses ?? []).filter((b) => !(data.expectedStatuses ?? []).includes(b.status));
    const numbers = `console errors ${errors.length}, warnings ${warns.length}, page errors ${pageErrors.length}, failed requests ${failed.length}, HTTP ≥400 ${bad.length}`;
    // the single-threaded PHP dev server on Windows runs out of sockets under parallel load
    // (net::ERR_NO_BUFFER_SPACE on a static file, then "Failed to fetch dynamically imported module"):
    // the visit is DISTURBED, not a defect — it is re-run alone and this record is replaced
    const socketNoise = (t) => /ERR_NO_BUFFER_SPACE|Failed to fetch dynamically imported module/.test(String(t));
    const disturbed = (errors.length > 0 || failed.length > 0) && pageErrors.length === 0 && bad.length === 0 && errors.every((e) => socketNoise(e.text)) && failed.every((e) => socketNoise(e.error) || /ERR_ABORTED/.test(e.error));
    if (disturbed) {
      checks.push({ id: 'A1', status: 'review', numbers, note: `DISTURBED VISIT — the dev server dropped a connection under parallel load (${failed.map((e) => e.error).filter(Boolean)[0] ?? 'socket error'}); to be re-run alone` });
      environment = true;
    } else if (errors.length || pageErrors.length || failed.length || bad.length) {
      fail('A1', numbers);
      F('A1', pageErrors.length ? 'P1' : 'P1', 'Console, page or request errors while the page loads', [ ...errors.map((e) => `console: ${e.text.slice(0, 160)}`), ...pageErrors.map((e) => `pageerror: ${e.slice(0, 200)}`), ...failed.map((e) => `failed: ${e.method} ${e.url} (${e.error})`), ...bad.map((e) => `HTTP ${e.status}: ${e.method} ${e.url.slice(0, 120)}`) ].slice(0, 10).join('\n'), { errors: errors.length, pageErrors: pageErrors.length, failed: failed.length, http: bad.length });
    } else pass('A1', numbers, warns.length ? `${warns.length} console warning(s) not counted` : '');
  }

  // ── A3 no error page / raw server error in the ready state ────────────────
  {
    const rawServer = /(Whoops|Stack trace|SQLSTATE|Fatal error|ErrorException|vendor\/laravel|Illuminate\\)/i.test(body);
    const errs = raw.errorStates ?? [];
    if (data.state === 'ready' && (errs.length || rawServer)) {
      fail('A3', `error states ${errs.length}, raw server text ${rawServer}`);
      F('A3', errs.length && /غير موجود|404/.test(errs[0]?.text ?? '') ? 'P3' : 'P0', 'The page shows an error state', errs.map((e) => `${e.title} — ${e.text}`.slice(0, 300)).join('\n'), { count: errs.length });
    } else if (data.state === 'ready') pass('A3', `error states ${errs.length}, raw server text ${rawServer}`);
    else na('A3', 'state run — the error state is the subject of its own check');
  }

  // ── B1 overlaps ───────────────────────────────────────────────────────────
  {
    const ov = raw.overlaps ?? { counts: {}, pairs: [] };
    const block = ov.pairs.filter((p) => p.cat === 'block');
    const inline = ov.pairs.filter((p) => p.cat === 'inline');
    const stacked = ov.pairs.filter((p) => p.cat === 'stacked');
    const sticky = ov.pairs.filter((p) => p.cat === 'stickyCell');
    const overlay = ov.pairs.filter((p) => p.cat === 'overlay');
    const c = ov.counts ?? {};
    const numbers = `${ov.boxesChecked ?? 0} boxes; block ${c.block ?? 0}, inline ${c.inline ?? 0}, stacked ${c.stacked ?? 0}, chrome ${c.chrome ?? 0}, overlay ${c.overlay ?? 0}, sticky cells ${c.stickyCell ?? 0}`;
    if (block.length) {
      fail('B1', numbers);
      const groups = new Map();
      for (const p of block) { const k = `${stripIds(p.a.el)} × ${stripIds(p.b.el)}`; groups.set(k, [...(groups.get(k) ?? []), p]); }
      for (const [k, ps] of groups) F('B1', 'P2', `Two elements overlap: ${k}`, ps.slice(0, 5).map((p) => `${p.a.el} "${p.a.txt}" (${p.a.w}×${p.a.h} @${p.a.x},${p.a.y}) × ${p.b.el} "${p.b.txt}" (${p.b.w}×${p.b.h} @${p.b.x},${p.b.y}) → ${p.w}×${p.h}px`).join('\n'), { pairs: ps.length, maxW: Math.max(...ps.map((p) => p.w)), maxH: Math.max(...ps.map((p) => p.h)) });
    } else pass('B1', numbers, [inline.length && `${inline.length} inline pairs`, stacked.length && `${stacked.length} positioned pairs`, sticky.length && `${sticky.length} sticky-cell pairs`, overlay.length && `${overlay.length} overlay pairs`].filter(Boolean).join('; ') || '');
    for (const [cat, list] of [['inline', inline], ['stacked', stacked], ['stickyCell', sticky]]) {
      if (!list.length) continue;
      const groups = new Map();
      for (const p of list) { const k = `${stripIds(p.a.el)} × ${stripIds(p.b.el)}`; const g = groups.get(k) ?? { n: 0, maxW: 0, maxH: 0, sample: p }; g.n++; g.maxW = Math.max(g.maxW, p.w); g.maxH = Math.max(g.maxH, p.h); groups.set(k, g); }
      checks.push({ id: `B1-${cat}`, status: 'review', numbers: `${list.length} pairs in ${groups.size} groups`, note: first([...groups].map(([k, g]) => `${k} ×${g.n} (max ${g.maxW}×${g.maxH})`), 8).join(' | ') });
    }
  }

  // ── B2 clipping / overflow ────────────────────────────────────────────────
  {
    // a closed <details> hides its own content on purpose
    const clipped = (raw.clipped ?? []).filter((x) => (/hidden|clip/.test(x.overflow) || !x.overflow) && !/(^|[\s.])details[.[\s]/.test(String(x.clipper)) && !/details\./.test(String(x.clipper)));
    const cutText = clipped.filter((x) => !x.control);
    const cutControl = clipped.filter((x) => x.control);
    const ellipsisNoTitle = (raw.ellipsis ?? []).filter((e) => !e.title);
    const beyond = (raw.beyond ?? []).filter((b) => !b.inScroller || b.cardBeyond);
    // KNOWN (brief §7, item 1): on phones under 394px a form field is a few px wider than its card — counted apart, not reported as new
    const knownFormWidth = (x) => vp.width < 394 && /p-inputtext|p-textarea|p-inputwrapper|p-select|p-datepicker|p-inputnumber/.test(x.el) && !!x.cardBeyond && (x.cardBeyond.by.l > 1 || x.cardBeyond.by.r > 1) && x.cardBeyond.by.l <= 24 && x.cardBeyond.by.r <= 24 && x.cardBeyond.by.t <= 1 && x.cardBeyond.by.b <= 1;
    const knownForm = beyond.filter((x) => knownFormWidth(x));
    const cb = beyond.filter((x) => x.cardBeyond && !knownFormWidth(x));
    // the phone's sidebar is a closed drawer: its links sit off-canvas on purpose
    const offPage = (raw.beyond ?? []).filter((b) => b.offX && !b.inScroller && !/sidebar|skip-link/.test(b.el));
    const hOverflow = (meta.docW ?? 0) - (meta.clientW ?? 0);
    const numbers = `page overflow-x ${hOverflow}px; text cut by a hidden overflow ${cutText.length}; controls cut ${cutControl.length}; ellipsized without a title ${ellipsisNoTitle.length} (in tables ${ellipsisNoTitle.filter((e) => e.inTable).length}); controls past the viewport ${offPage.length}; past their card ${cb.length}${knownForm.length ? ` (+ ${knownForm.length} KNOWN: phone form fields, see §8)` : ''}`;
    if (hOverflow > 1 || cutText.length || cutControl.length || offPage.length || cb.length) {
      fail('B2', numbers);
      if (hOverflow > 1) F('B2', 'P2', 'The page itself scrolls sideways', `documentElement.scrollWidth − clientWidth = ${hOverflow}px at ${vp.width}px`, { px: hOverflow });
      if (cutText.length) F('B2', 'P2', 'Text is cut off by a hidden overflow', first(cutText).map((x) => `${x.el} "${x.txt}" cut ${JSON.stringify(x.cut)} by ${x.clipper}`).join('\n'), { count: cutText.length });
      if (cutControl.length) F('B2', cutControl.some((x) => x.cut.t > 8 || x.cut.l > 8 || x.cut.r > 8 || x.cut.b > 8) ? 'P1' : 'P2', 'A control is cut off', first(cutControl).map((x) => `${x.el} "${x.txt}" cut ${JSON.stringify(x.cut)} by ${x.clipper}`).join('\n'), { count: cutControl.length });
      if (offPage.length) F('B2', 'P2', 'A control lies outside the viewport', first(offPage).map((x) => `${x.el} "${x.name}" x ${x.x} w ${x.w} (viewport ${x.vw})`).join('\n'), { count: offPage.length });
      if (knownForm.length) checks.push({ id: 'B2-known-form', status: 'review', numbers: `${knownForm.length} field(s), up to ${Math.max(...knownForm.map((x) => Math.max(x.cardBeyond.by.l, x.cardBeyond.by.r)))}px beyond the card`, note: 'KNOWN item (forms "do not touch"): still present' });
      if (cb.length) F('B2', 'P2', 'A control leaves its card', first(cb).map((x) => `${x.el} "${x.name}" beyond ${x.cardBeyond.card} by ${JSON.stringify(x.cardBeyond.by)}`).join('\n'), { count: cb.length });
    } else pass('B2', numbers);
    // ellipsized text: cut to less than 60 % of what it needs is text cut off (a squeezed breadcrumb), the rest is polish;
    // the sidebar's brand name is the shell's own finding (it is on every page)
    const brand = ellipsisNoTitle.filter((e) => /sidebar__brand-name/.test(e.el));
    const squeezed = ellipsisNoTitle.filter((e) => !/sidebar__brand-name/.test(e.el) && e.w / Math.max(1, e.needed) < 0.6);
    const rest = ellipsisNoTitle.filter((e) => !/sidebar__brand-name/.test(e.el) && !squeezed.includes(e));
    if (squeezed.length) F('B2', 'P2', 'Text is cut off: ellipsized to less than 60% of what it needs', first(squeezed.filter((e) => !e.inTable), 8).map((e) => `${e.el} "${e.text}" ${e.w}px wide, needs ${e.needed}px`).join('\n'), { count: squeezed.length });
    if (rest.length) F('B2', 'P3', 'Text is ellipsized and nothing shows the full text (no title / aria-label)', `${rest.length} element(s), ${rest.filter((e) => e.inTable).length} in table cells. ` + first(rest.filter((e) => !e.inTable)).map((e) => `${e.el} "${e.text}" (${e.w}px wide, needs ${e.needed}px)`).join('; '), { count: rest.length });
    if (brand.length) F('B2', 'P3', 'The organisation\'s name in the sidebar is cut to "…" and no tooltip shows it in full', first(brand).map((e) => `${e.el} "${e.text}" (${e.w}px wide, needs ${e.needed}px)`).join('; '), { shell: true });
  }

  // ── C1 same kind, same size ───────────────────────────────────────────────
  {
    const groups = new Map();
    for (const c of controls) {
      if (c.fh < 4 || c.fw < 4) continue;
      if (/^tr[.\[]/.test(c.el)) continue;
      // a list entry's link is as tall as its text: entries of different length are not "controls of one size"
      if (/^a\.[\w-]*__(link|item|row|card|entry)\b/.test(c.el)) continue;
      const kindBase = String(c.kind).split(':')[0];
      const own = String(c.cls3 ?? String(c.sig).split('|')[1] ?? '').split('.').filter((x) => x && !/^(ng-.+|u-[\w-]+|p-c.*|pc\d+.*|p-ripple|p-element|p-component|p-disabled|p-focus|p-button-loading)$/.test(x));
      // a split button's two halves are one control with two different corner styles by design
      if (own.some((x) => /p-splitbutton/.test(x))) continue;
      // icon-button: a button whose only content is an icon (any class) is one kind
      const key = own.length ? own.join('.') : `${c.el.split('.')[0].split('[')[0]}:${c.type ?? kindBase}`;
      groups.set(key, [...(groups.get(key) ?? []), c]);
    }
    const bad = [];
    for (const [key, list] of groups) {
      const hs = clusters(list.map((c) => c.fh), 1);
      const rs = uniq(list.map((c) => String(c.radius).replace(/\s+/g, '')));
      const fss = clusters(list.map((c) => c.fs), 0.5);
      const iconOnly = list.filter((c) => c.iconOnly);
      const ws = iconOnly.length > 1 ? clusters(iconOnly.map((c) => c.fw), 1) : [];
      const isSmall = /p-button-sm/.test(key);
      const smallH = isSmall ? clusters(list.map((c) => c.fh), 1) : [];
      const problems = [];
      if (hs.length > 1) problems.push(`heights ${fmtC(hs)} (${list.length})`);
      if (rs.length > 1) problems.push(`corner radii ${rs.join(', ')}`);
      if (fss.length > 1) problems.push(`font sizes ${fmtC(fss)}`);
      if (ws.length > 1) problems.push(`icon-button widths ${fmtC(ws)}`);
      if (isSmall && (smallH[0].min < 29 || smallH[0].max > 31 || list.some((c) => Math.abs(c.fs - 12) > 0.6))) problems.push(`small buttons: height ${fmtC(smallH)}, font ${fmtC(fss)} (design: 30px / 12px)`);
      // a control whose label wrapped to a second line is taller by design (legend items, narrow buttons)
      const wrapByDesign = /chart-legend__item|app-tabs__tab|stamp/.test(key) && hs.length > 1 && hs[hs.length - 1].max / Math.max(1, hs[0].min) > 1.5;
      if (problems.length && !wrapByDesign) {
        const big = hs.sort((a, b) => b.n - a.n)[0];
        const outliers = list.filter((c) => c.fh < big.min - 1 || c.fh > big.max + 1 || String(c.radius).replace(/\s+/g, '') !== (uniq(list.map((x) => String(x.radius).replace(/\s+/g, ''))).sort((a, b) => list.filter((x) => String(x.radius).replace(/\s+/g, '') === b).length - list.filter((x) => String(x.radius).replace(/\s+/g, '') === a).length)[0]));
        bad.push({ key, n: list.length, problems, sample: first(outliers.length ? outliers : list, 5).map((c) => `${c.el} "${c.name}" ${c.fw}×${c.fh} r${c.radius} fs${c.fs}${c.ov ? ` (in ${c.ov})` : ''}`) });
      }
    }
    // icon buttons that say the same thing are one box, whatever class they wear
    const byName = new Map();
    for (const c of controls.filter((x) => x.iconOnly && x.name && x.fw >= 4)) byName.set(c.name, [...(byName.get(c.name) ?? []), c]);
    for (const [name, list] of byName) {
      if (list.length < 2) continue;
      const ws = clusters(list.map((c) => c.fw), 1);
      const hs = clusters(list.map((c) => c.fh), 1);
      if (ws.length > 1 || hs.length > 1) bad.push({ key: `icon button "${name}"`, n: list.length, problems: [`widths ${fmtC(ws)}, heights ${fmtC(hs)}`], sample: list.map((c) => `${c.el} "${c.name}" ${c.fw}×${c.fh} r${c.radius}${c.ov ? ` (in ${c.ov})` : ''}`) });
    }
    const numbers = `${groups.size} control kinds, ${bad.length} with unequal size`;
    if (bad.length) {
      fail('C1', numbers);
      for (const b of bad) F('C1', 'P2', `Controls of one kind are not one size: ${b.key}`, `${b.problems.join('; ')}\n` + b.sample.join('\n'), { count: b.n });
    } else pass('C1', numbers);
  }

  // ── C2 table rows: same controls, same sizes, equal height ────────────────
  {
    const bad = [];
    let rowsChecked = 0;
    for (const t of tables) {
      const rows = t.rows ?? [];
      rowsChecked += rows.length;
      if (!rows.length) continue;
      // a text link is as wide as its label: only its height is compared; an icon button (square) is compared both ways; 1px tolerance
      const sig = (r) => JSON.stringify(r.controls.filter((c) => c.w >= 2 && c.h >= 2).map((c) => `${c.kind}:${Math.abs(c.w - c.h) <= 2 ? `${Math.round(c.w)}×` : ''}${Math.round(c.h)}`));
      const sigs = uniq(rows.map(sig));
      const hs = clusters(t.rowHeights ?? rows.map((r) => r.h), 1);
      const wrapped = new Set(rows.filter((r) => r.cells.some((c) => c.wraps > 1)).map((r) => r.h));
      const unequalByDesign = [...new Set(rows.map((r) => Math.round(r.h)))].every((h) => wrapped.has(h) || hs.length === 1);
      const iconBoxes = clusters(rows.flatMap((r) => r.controls.filter((c) => c.name === '' || c.kind === 'button').map((c) => c.fw ?? c.w)), 1);
      const splitBad = (t.splitButtons ?? []).filter((s) => s.halves.length === 2 && Math.abs(s.halves[0].h - s.halves[1].h) > 1);
      const problems = [];
      if (sigs.length > 1) problems.push(`${sigs.length} different action sets: ${sigs.map((sg) => `${rows.filter((r) => sig(r) === sg).length} rows with ${sg}`).join('; ')}`);
      if (hs.length > 1 && !unequalByDesign) problems.push(`row heights ${fmtC(hs)}`);
      if (splitBad.length) problems.push(`${splitBad.length} split button(s) with unequal halves: ${splitBad.map((s) => s.halves.map((h) => `${h.w}×${h.h}`).join(' vs ')).join('; ')}`);
      if (problems.length) bad.push({ table: t.index, title: t.title, rows: rows.length, problems });
    }
    const numbers = `${tables.length} table(s), ${rowsChecked} rows, ${bad.length} table(s) with unequal rows`;
    if (bad.length) { fail('C2', numbers); for (const b of bad) F('C2', b.problems.some((p) => /^row heights|^split button/.test(p)) ? 'P2' : 'P3', `Rows of one table do not carry the same controls in the same size (table ${b.table + 1} "${b.title}")`, b.problems.join('; ') + (b.problems.every((p) => /different action sets/.test(p)) ? ' — every control keeps one size; the rows differ only in how many state-dependent actions they offer' : ''), { rows: b.rows }); }
    else if (tables.length) pass('C2', numbers);
    else na('C2', 'no table on this page');
  }

  // ── C4 side-by-side tiles / cards: same height ────────────────────────────
  {
      const rowsOf = (items) => { const rows = new Map(); for (const it of items) { const k = `${Math.round(it.y / 2)}|${String(it.el ?? '').split('.').slice(0, 2).join('.')}`; rows.set(k, [...(rows.get(k) ?? []), it]); } return [...rows.values()].filter((r) => r.length > 1); };
    const bad = [];
    for (const [kind, items] of [['tile', raw.tiles ?? []], ['card', (raw.cards ?? []).filter((c) => !/page-header|ledger-table$|key-value-list/.test(c.el))]]) {
      for (const row of rowsOf(items)) {
        const cl = clusters(row.map((i) => i.h), 2);
        if (cl.length > 1) bad.push(`${kind}s at y≈${row[0].y}: heights ${row.map((i) => `${i.h} (${i.el})`).join(', ')}`);
      }
    }
    const n = (raw.tiles?.length ?? 0) + (raw.cards?.length ?? 0);
    if (bad.length) { fail('C4', `${n} tiles/cards, ${bad.length} row(s) unequal`); F('C4', 'P2', 'Cards side by side have different heights', bad.join('\n'), { rows: bad.length }); }
    else if (n) pass('C4', `${n} tiles/cards, every side-by-side row equal within 2px`);
    else na('C4', 'no tiles or cards');
  }

  // ── D1 same start / end edges ─────────────────────────────────────────────
  {
    const blocks = (raw.mainBlocks ?? []).filter((b) => b.h > 0);
    const titleRect = raw.header?.title?.rect;
    const titleText = raw.header?.title?.textRect;
    const titleStart = raw.header?.chip ? titleRect?.start : titleText?.start;
    const items = [...blocks.map((b) => ({ el: b.el, start: b.start, end: b.end })), ...(titleStart !== undefined && titleStart !== null ? [{ el: 'h1', start: titleStart }] : [])];
    const starts = clusters(items.map((i) => i.start), 1);
    const ends = clusters(items.map((i) => i.end).filter(Number.isFinite), 1);
    const numbers = `${items.length} page blocks; start edges ${fmtC(starts)}; end edges ${fmtC(ends)}`;
    if (starts.length > 1 || ends.length > 1) {
      fail('D1', numbers);
      F('D1', 'P2', 'Blocks that start together do not share one start / end edge', items.map((i) => `${i.el}: start ${i.start}${Number.isFinite(i.end) ? `, end ${i.end}` : ''}`).join('\n'), { starts: fmtC(starts), ends: fmtC(ends) });
    } else if (items.length) pass('D1', numbers);
    else na('D1', 'no page blocks found');
    // inside a table card: the toolbar and the pager share the card's inner edges
    const inner = tables.filter((t) => t.toolbar && t.pager?.rect);
    if (inner.length) {
      const badInner = inner.filter((t) => Math.abs(t.toolbar.start - t.pager.rect.start) > 1 || Math.abs(t.toolbar.end - t.pager.rect.end) > 1);
      const n = inner.map((t) => `table ${t.index + 1}: toolbar ${t.toolbar.start}–${t.toolbar.end}, pager ${t.pager.rect.start}–${t.pager.rect.end}`).join('; ');
      if (badInner.length) { fail('D1-inner', n); F('D1', 'P2', 'The pager does not line up with the toolbar of the same table card', n, {}); } else pass('D1-inner', n);
    }
  }

  // ── D2 gaps ───────────────────────────────────────────────────────────────
  {
    const groups = (raw.gaps ?? []).filter((g) => !/^nav$|sidebar|topbar|bottom-nav/.test(g.p) || g.p === 'nav');
    const uneven = [];
    const offScale = [];
    for (const g of groups) {
      if ((g.kids ?? []).some((k) => /spacer|--grow|u-flex-1|u-fill/.test(k)) || g.hasGrow) continue;
      const nz = g.gaps.filter((x) => x !== 0 && x > 0 && x <= 80);
      if (nz.length < 2) continue;
      const cl = clusters(nz, 1);
      if (cl.length > 1) uneven.push(`${g.p} (${g.display}, ${g.n} children): gaps ${g.gaps.join(', ')}`);
      const off = uniq(nz.filter((x) => x >= 5 && !onScale(Math.abs(x))));
      if (off.length) offScale.push(`${g.p}: ${off.map(round1).join(', ')}px (children ${first(g.kids, 4).join(', ')}${g.kids.length > 4 ? '…' : ''})`);
    }
    const numbers = `${groups.length} sibling groups; ${uneven.length} with unequal gaps; ${offScale.length} with a gap off the 8/12/16/24 scale`;
    if (uneven.length) { F('D2', 'P3', 'Gaps between siblings of one group are not equal', first(uneven).join('\n'), { groups: uneven.length }); }
    if (offScale.length) { F('D2', 'P3', 'A gap between groups is not on the 8/12/16/24 scale', first(offScale).join('\n'), { groups: offScale.length }); }
    if (uneven.length || offScale.length) fail('D2', numbers); else if (groups.length) pass('D2', numbers); else na('D2', 'no sibling groups');
  }

  // ── D3 card padding ───────────────────────────────────────────────────────
  {
    const kinds = new Map();
    for (const c of raw.cards ?? []) {
      const key = stripIds(c.el).split('.')[0] + (String(c.el).split('.').slice(1, 2).join('.') ? '.' + String(c.el).split('.').slice(1, 2) : '');
      if (!/card|tile|form-section|key-value|widget|empty-state|error-state|ledger-table|panel|dialog-content/.test(key)) continue;
      kinds.set(key, [...(kinds.get(key) ?? []), c]);
    }
    const bad = [];
    const notes3 = [];
    for (const [key, list] of kinds) {
      const pads = uniq(list.map((c) => c.pad.join(',')));
      const asymmetric = list.filter((c) => { const [t, r, b, l] = c.pad; return (Math.abs(t - b) > 1 || Math.abs(r - l) > 1 || Math.abs(t - l) > 1); });
      if (pads.length > 1) bad.push(`${key}: ${list.length} cards, paddings ${pads.join(' | ')}`);
      else if (asymmetric.length) notes3.push(`${key} pad top/right/bottom/left ${pads[0]}`);
    }
    const numbers = `${kinds.size} card kinds (${[...kinds].map(([k, l]) => `${k}×${l.length} pad ${l[0].pad.join('/')}`).join('; ')})`;
    if (bad.length) { fail('D3', numbers.slice(0, 300)); F('D3', bad.some((b) => /\|/.test(b)) ? 'P2' : 'P3', 'Padding is not the same in every card of one kind, or not the same on its four sides', bad.join('\n'), { kinds: bad.length }); }
    else if (kinds.size) pass('D3', numbers.slice(0, 300), notes3.length ? `vertical ≠ horizontal by design: ${notes3.join('; ')}` : '');
    else na('D3', 'no cards');
  }

  // ── D4 forms ──────────────────────────────────────────────────────────────
  {
    // app-field and its inner .field both match: one entry per control
    const fields = [...new Map((raw.forms ?? []).flatMap((f) => f.fields ?? []).map((f) => [String(f.control?.el ?? f.el) + '|' + f.label, f])).values()];
    if (!fields.length) na('D4', 'no form fields');
    else {
      const startOf = (r) => (rtl ? r.x + r.w : r.x);
      const endOf = (r) => (rtl ? r.x : r.x + r.w);
      const visibleControl = (f) => f.control && f.control.w >= 10 && f.control.h >= 10;
      const labelMis = fields.filter((f) => f.labelRect && visibleControl(f) && Math.abs(startOf(f.labelRect) - startOf(f.control)) > 1);
      const rows = new Map();
      for (const f of fields.filter((x) => x.control)) { const k = Math.round(f.y); rows.set(k, [...(rows.get(k) ?? []), f]); }
      const rowMis = [];
      for (const [, fs] of rows) { if (fs.length < 2) continue; const cl = clusters(fs.map((f) => f.control.y), 1); if (cl.length > 1) rowMis.push(`fields at y≈${fs[0].y}: control tops ${fs.map((f) => `${f.control.y} (${f.label})`).join(', ')}`); }
      const req = fields.filter((f) => f.required && f.requiredRect && f.labelText);
      // the mark follows the label text: the gap between where the text ends and the mark begins is one value on the page
      const reqPos = clusters(req.map((f) => (rtl ? f.labelText.end - startOf(f.requiredRect) : startOf(f.requiredRect) - f.labelText.end)), 1.5);
      const reqAtStart = clusters(fields.filter((f) => f.required && f.labelRect && !f.labelText).map((f) => Math.abs(startOf(f.requiredRect) - startOf(f.labelRect))), 1.5);
      const helps = fields.filter((f) => (f.hint || f.error) && f.control);
      // a hidden file input (a zero-size box at the origin) is not the field the help text sits under
      const helpMis = helps.filter((f) => { const h = f.hint ?? f.error; return visibleControl(f) && Math.abs(startOf(h.rect) - startOf(f.control)) > 1; });
      // D4 — every single-line control of one form is one height (a textarea is not compared)
      const singles = fields.filter((f) => visibleControl(f) && !/textarea/i.test(f.control.el) && f.control.h >= 20 && f.control.h <= 80);
      const byForm = new Map();
      for (const f of singles) { const k = String(f.control.el).includes('form-section') ? 'form' : 'form'; byForm.set(k, [...(byForm.get(k) ?? []), f]); }
      const hBad = [];
      for (const [k, fs] of byForm) { const cl = clusters(fs.map((f) => f.control.h), 1); if (cl.length > 1) hBad.push(`${k}: ${fs.map((f) => `${(f.label ?? '').slice(0, 18)} ${f.control.h}px (${f.control.el.split('.').slice(0, 2).join('.')})`).join(', ')}`); }
      const numbers = `${fields.length} fields; label/field start mismatch ${labelMis.length}; rows with unequal field tops ${rowMis.length}; required-mark positions ${fmtC(reqPos) || 'none'}; help/error start mismatch ${helpMis.length}`;
      if (labelMis.length || rowMis.length || helpMis.length || reqPos.length > 1 || reqAtStart.length > 1 || hBad.length) {
        fail('D4', numbers);
        if (labelMis.length) F('D4', 'P2', 'A label and its field do not start at the same edge', first(labelMis).map((f) => `${f.label}: label start ${startOf(f.labelRect)}, field start ${f.control ? startOf(f.control) : '?'}`).join('\n'), { count: labelMis.length });
        if (rowMis.length) F('D4', 'P2', 'Fields in one row do not share a top edge', first(rowMis).join('\n'), { count: rowMis.length });
        if (reqPos.length > 1 || reqAtStart.length > 1) F('D4', 'P2', 'Required marks do not sit in the same place', `gap between the label text and its mark: ${fmtC(reqPos)}px (${req.length} fields)${reqAtStart.length ? `; marks without a text measurement, distance from the label start: ${fmtC(reqAtStart)}px` : ''}`, { gaps: fmtC(reqPos) });
      if (hBad.length) F('D4', 'P2', 'Fields of one form do not share one height', hBad.join('\n'), { forms: hBad.length });
        if (helpMis.length) F('D4', 'P2', 'Help / error text does not start under its field', first(helpMis).map((f) => `${f.label}: ${f.hint ? 'hint' : 'error'} start ${startOf((f.hint ?? f.error).rect)}, field start ${startOf(f.control)}`).join('\n'), { count: helpMis.length });
      } else pass('D4', numbers);
    }
  }

  // ── E2 column alignment + bidi ────────────────────────────────────────────
  {
    const bad = [];
    let cells = 0;
    for (const t of tables) {
      const rows = t.rows ?? [];
      const n = Math.max(0, ...rows.map((r) => r.cells.length));
      for (let i = 0; i < n; i++) {
        const col = rows.map((r) => r.cells[i]).filter(Boolean);
        cells += col.length;
        const numeric = uniq(col.map((c) => c.numeric));
        const align = uniq(col.map((c) => c.textAlign));
        if (numeric.length > 1) bad.push(`table ${t.index + 1} column ${i + 1} "${t.header[i]?.text ?? ''}": numeric in ${col.filter((c) => c.numeric).length} of ${col.length} rows`);
        if (align.length > 1) bad.push(`table ${t.index + 1} column ${i + 1} "${t.header[i]?.text ?? ''}": text-align ${align.join(' / ')}`);
      }
      const bidi = [];
      rows.forEach((r, ri) => r.cells.forEach((c, ci) => { for (const tok of (c.bidiBad ?? []).filter((t) => /^[A-Za-z0-9#]/.test(t) && !/\s$/.test(t))) bidi.push(`row ${ri + 1} "${t.header[ci]?.text ?? ci}": "${tok}" in "${c.text}"`); }));
      if (bidi.length) F('E2', 'P2', `A number or Latin code does not read left-to-right inside Arabic text (table ${t.index + 1} "${t.title}")`, `${bidi.length} cell(s). ` + first(bidi, 8).join('; '), { count: bidi.length });
    }
    // a flagged token counts only if its letters/digits themselves are out of order: a colon or a bracket
    // that belongs to the Arabic sentence around the number may legitimately sit on its right
    const reversed = (b) => { const tok = String(b.token ?? ''); const xs = Array.isArray(b.xs) ? b.xs : []; let a = 0; let z = tok.length; while (a < z && !/[A-Za-z0-9#]/.test(tok[a])) a++; while (z > a && !/[A-Za-z0-9#]/.test(tok[z - 1])) z--; const inner = xs.slice(a, Math.min(z, xs.length)); return inner.length >= 2 && inner.some((v, i) => i > 0 && v < inner[i - 1] - 0.6); };
    const bidiText = (raw.text?.lowContrast ?? []).filter((x) => x.bidi?.some(reversed) && x.ratioOk).map((x) => `${x.p} "${x.t}" → ${x.bidi.filter(reversed).map((b) => b.token).join(', ')}`);
    if (bidiText.length) F('E2', 'P2', 'A number or Latin code does not read left-to-right inside Arabic text (outside tables)', first(bidiText, 8).join('\n'), { count: bidiText.length });
    const numbers = `${tables.length} table(s), ${cells} cells checked for column alignment; ${bad.length} inconsistent columns; ${bidiText.length} bidi problems outside tables`;
    if (bad.length) { fail('E2', numbers); F('E2', 'P2', 'A column is not aligned the same way in every row', first(bad).join('\n'), { count: bad.length }); }
    else if (tables.length) { if (bidiText.length) fail('E2', numbers); else pass('E2', numbers); }
    else if (bidiText.length) fail('E2', numbers); else na('E2', 'no table on this page');
  }

  // ── E4 icons ──────────────────────────────────────────────────────────────
  {
    const groups = new Map();
    // the role an icon plays is WHO wears it (its button, tile, chip); an icon inside a form control follows that control's size
    for (const ic of raw.icons ?? []) {
      if ((ic.w ?? 0) > 40 || (ic.h ?? 0) > 40) continue; // a sparkline, a ring, a drawing
      const ownerKey = stripIds(ic.owner ?? ic.parent).replace(/\[\d+\]/g, '');
      const k = /(^|\.)app-icon/.test(ownerKey) ? String(ic.roleKey ?? ownerKey) : ownerKey;
      if (/p-select-dropdown|p-datepicker-dropdown|p-multiselect-(dropdown|clear-icon|close-icon)|p-inputnumber-button/.test(k)) continue;
      groups.set(k, [...(groups.get(k) ?? []), ic]);
    }
    const unequalIcons = [];
    const squeezedIcons = [];
    for (const [k, list] of groups) {
      const sizes = list.map((i) => `${i.w}×${i.h}`).filter((v, i, a) => a.indexOf(v) === i).join(' / ');
      const cl = clusters(list.map((i) => i.w), 0.5);
      const ch = clusters(list.map((i) => i.h), 0.5);
      if (cl.length > 1 || ch.length > 1) unequalIcons.push(`${k}: ${list.length} icons, ${sizes}`);
      else if (list.some((i) => Math.abs(i.w - i.h) > 0.5)) squeezedIcons.push(`${k}: ${list.length} icons, ${sizes} (not square: squeezed by its box)`);
    }
    const bad = unequalIcons;
    const arrows = (raw.icons ?? []).filter((i) => /chevron|arrow/.test(i.href)).map((i) => `${i.href.replace('tabler-', '')} in ${stripIds(i.owner)} "${i.ownerName?.slice(0, 24)}"`);
    const numbers = `${raw.icons?.length ?? 0} icons in ${groups.size} places; ${bad.length} places with unequal icon sizes; ${uniq(arrows).length} arrow/chevron uses`;
    if (unequalIcons.length || squeezedIcons.length) {
      fail('E4', numbers);
      if (unequalIcons.length) F('E4', 'P2', 'Icons that play the same role are not one size', unequalIcons.join('\n'), { places: unequalIcons.length });
      if (squeezedIcons.length) F('E4', 'P3', 'An icon is squeezed out of square by its box', squeezedIcons.join('\n'), { places: squeezedIcons.length });
    }
    else if (raw.icons?.length) pass('E4', numbers);
    else na('E4', 'no icons');
    checks.push({ id: 'E4-arrows', status: 'review', numbers: `${uniq(arrows).length} uses`, note: first(uniq(arrows), 12).join(' | ') });
  }

  // ── F1 theme paint ────────────────────────────────────────────────────────
  {
    const bgLum = lum(parse(meta.bodyBg) ?? [255, 255, 255]);
    const themeOk = meta.theme === vp.theme;
    const wrongSide = themeOk ? (dark ? bgLum >= 0.2 : bgLum <= 0.8) : true;
    const near = (rgb, target, tol = 8) => rgb.every((v, i) => Math.abs(v - target[i]) <= tol);
    // dark theme: primary = cream (245,239,232) filled buttons; light theme: primary = brown (92,64,51) and ink (31,27,24)
    const primary = dark ? [245, 239, 232] : [92, 64, 51];
    const allow = (s) => near(s.bg, primary) || /img|canvas|mask|backdrop|skip-link|__badge|__dot|__mark/.test(s.el) || s.image || Math.max(s.w, s.h) <= 14;
    const stray = (raw.surfaces ?? []).filter((s) => (dark ? s.lum > 0.3 : s.lum < 0.02) && !allow(s));
    const numbers = `data-theme ${meta.theme} (asked ${vp.theme}); body ${meta.bodyBg} luminance ${round1(bgLum * 1000) / 1000}; ${raw.surfaces?.length ?? 0} painted surfaces, ${stray.length} on the wrong side of the theme`;
    if (!themeOk || wrongSide || stray.length) {
      fail('F1', numbers);
      if (!themeOk) F('F1', 'P2', 'The page is not painted in the requested theme', `data-theme="${meta.theme}", asked ${vp.theme}`, {});
      if (themeOk && wrongSide) F('F1', 'P2', 'The page background is painted in the other theme\'s colour', `body ${meta.bodyBg}, luminance ${round1(bgLum * 1000) / 1000} in a ${vp.theme} run`, {});
      if (stray.length) F('F1', 'P2', `Surfaces painted in ${dark ? 'light' : 'dark'} colours inside the ${vp.theme} theme`, first(stray, 10).map((s) => `${s.el} ×${s.n} paints rgb(${s.bg.join(', ')}) luminance ${s.lum} ${s.w}×${s.h}${s.ov ? ` (in ${s.ov})` : ''}`).join('\n'), { surfaces: stray.length });
    } else pass('F1', numbers);
  }

  // ── F2 contrast ───────────────────────────────────────────────────────────
  {
    const low = (raw.text?.lowContrast ?? []).filter((x) => !x.ratioOk && !x.disabled && !x.bgImage);
    const approx = (raw.text?.lowContrast ?? []).filter((x) => !x.ratioOk && !x.disabled && x.bgImage);
    const stamps = (raw.stamps ?? []).filter((s) => s.ratio < 4.5 && s.text);
    const ctl = controls.filter((c) => !c.iconOnly && !/:disabled/.test(c.kind) && c.ratio < 4.5 && !c.ov);
    const iconCtl = controls.filter((c) => c.iconOnly && !/:disabled/.test(c.kind) && c.ratio < 3);
    const numbers = `${raw.text?.checked ?? 0} text nodes, ${low.length} under 4.5:1 (or 3:1 large); stamps ${stamps.length} under 4.5:1; control labels ${ctl.length} under 4.5:1; icon-only controls ${iconCtl.length} under 3:1${approx.length ? `; ${approx.length} over a gradient not decided` : ''}`;
    if (low.length || stamps.length || ctl.length || iconCtl.length) {
      fail('F2', numbers);
      const worst = [...low].sort((a, b) => a.ratio - b.ratio);
      if (low.length) F('F2', 'P2', 'Text contrast is under 4.5:1 (3:1 for large text)', `${low.length} text node(s); worst ${worst[0].ratio}:1. ` + first(worst).map((x) => `${round1(x.ratio)}:1 "${x.t}" on ${x.p} (fg rgb(${x.fg}) on rgb(${x.bg}), ${x.fs}px, ${x.place}${x.ov ? `, in ${x.ov}` : ''})`).join('\n'), { count: low.length, worst: worst[0].ratio });
      if (stamps.length) F('F2', 'P2', 'A status stamp\'s text is under 4.5:1', first(stamps).map((s) => `${round1(s.ratio)}:1 "${s.text}" ${s.cls} fg rgb(${s.fg}) on rgb(${s.bg})`).join('\n'), { count: stamps.length });
      if (ctl.length) F('F2', 'P2', 'A control\'s label is under 4.5:1', first(ctl).map((c) => `${round1(c.ratio)}:1 "${c.name}" ${c.el} fg rgb(${c.fg}) on rgb(${c.bg})`).join('\n'), { count: ctl.length });
      if (iconCtl.length) F('F2', 'P2', 'An icon-only control is under 3:1', first(iconCtl).map((c) => `${round1(c.ratio)}:1 "${c.name}" ${c.el}`).join('\n'), { count: iconCtl.length });
    } else pass('F2', numbers);
  }

  // ── F4 status not by colour alone ─────────────────────────────────────────
  {
    const stamps = raw.stamps ?? [];
    const wordless = stamps.filter((s) => !s.text);
    const numbers = `${stamps.length} stamps; ${wordless.length} without a word or icon`;
    if (wordless.length) { fail('F4', numbers); F('F4', 'P2', 'A status is shown by colour alone', first(wordless).map((s) => `${s.el} rgb(${s.bg})`).join('\n'), { count: wordless.length }); }
    else if (stamps.length) pass('F4', numbers);
    else na('F4', 'no status stamp on this page');
  }

  // ── G1 Arabic labels, no raw codes ────────────────────────────────────────
  {
    const enumWords = /\b(active|inactive|pending|approved|rejected|draft|closed|open|sent|received|accepted|cancelled|canceled|completed|in_progress|paid|unpaid|overdue|true|false|yes|no|all|none|admin|manager|agent|accountant|researcher|supervisor|treasury|custody|expense|transfer|user|role)\b/i;
    const hits = [];
    for (const x of samples) {
      const t = x.t;
      if (!enumWords.test(t) && !/[A-Za-z]{3,}/.test(t)) continue;
      if (/^[\w.+-]+@[\w-]+\.[\w.]+$/.test(t) || /^https?:\/\//.test(t) || /^Ctrl\b/.test(t)) continue;
      const rawCode = enumWords.test(t) && !/[أ-ي]/.test(t);
      if (rawCode) hits.push({ kind: 'raw code', place: x.place, t, p: x.p });
      else if (/[A-Za-z]{3,}/.test(t) && !/[أ-ي]/.test(t) && x.place !== 'table') hits.push({ kind: 'English text', place: x.place, t, p: x.p });
    }
    for (const a of attrs) {
      if (/^Ctrl\b/.test(a.v) || /^[\w.+-]+@[\w-]+\.[\w.]+$/.test(a.v)) continue;
      if (!/[أ-ي]/.test(a.v) && /[A-Za-z]{2,}/.test(a.v)) hits.push({ kind: `English ${a.n}`, place: 'attr', t: a.v, p: a.el });
      else if (enumWords.test(a.v) && !/[أ-ي]/.test(a.v)) hits.push({ kind: `raw code in ${a.n}`, place: 'attr', t: a.v, p: a.el });
    }
    for (const c of controls) {
      if (c.placeholder && !/[أ-ي]/.test(c.placeholder) && /[A-Za-z]{2,}/.test(c.placeholder)) hits.push({ kind: 'English placeholder', place: 'control', t: c.placeholder, p: c.el });
      if (c.name && !/[أ-ي]/.test(c.name) && /[A-Za-z]{3,}/.test(c.name) && !/^Ctrl\b/.test(c.name) && !/@/.test(c.name)) hits.push({ kind: 'English control name', place: 'control', t: c.name, p: c.el });
    }
    const rawCodes = hits.filter((h) => /raw code/.test(h.kind));
    const english = hits.filter((h) => !/raw code/.test(h.kind));
    // an English word inside an Arabic sentence outside tables and outside data (the activity feed prints raw resource names)
    const TECH = /^(xlsx|pdf|csv|ctrl|pm|am|api|id|url|email|http|https|www|com|ng|app)$/;
    const mixed = [];
    for (const x of samples) {
      if (x.place === 'table') continue;
      const words = [...String(x.t).matchAll(/[A-Za-z]{3,}/g)].map((m) => m[0]).filter((w) => !TECH.test(w.toLowerCase()));
      if (words.length && ARabic(x.t)) mixed.push(`${x.p} "${String(x.t).slice(0, 70)}" → ${[...new Set(words)].join(', ')}`);
    }
    const numbers = `${samples.length} text samples, ${attrs.length} attributes, ${controls.length} controls: raw codes ${rawCodes.length}, English UI strings ${english.length}, English words inside Arabic text ${typeof mixed === 'undefined' ? 0 : mixed.length}`;
    if (rawCodes.length || english.length) {
      fail('G1', numbers);
      if (rawCodes.length) F('G1', 'P2', 'A raw code is shown to the user', first(rawCodes).map((h) => `"${h.t}" (${h.kind}, ${h.p})`).join('\n'), { count: rawCodes.length });
      if (english.length) F('G1', 'P2', 'English text in the interface', first(english, 10).map((h) => `"${h.t}" (${h.kind}, ${h.place}, ${h.p})`).join('\n'), { count: english.length });
      if (mixed.length) F('G1', 'P3', 'English words inside Arabic text (resource names shown raw)', first([...new Set(mixed)], 8).join('\n'), { count: mixed.length });
    } else pass('G1', numbers);
  }

  // ── G2 raw translation keys ───────────────────────────────────────────────
  {
    const KEY = /[a-z_]+\.[a-z0-9_]+(?:\.[a-z0-9_]+)+/g;
    const clean = (s) => String(s).replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '').replace(/https?:\/\/\S+/g, '');
    const inText = [...clean(text).matchAll(KEY)].map((m) => m[0]);
    const inAttr = attrs.filter((a) => KEY.test(clean(a.v))).map((a) => `${a.n}="${a.v}" on ${a.el}`);
    const inNames = controls.filter((c) => KEY.test(clean(c.name ?? '')) || KEY.test(clean(c.placeholder ?? ''))).map((c) => `"${c.name}" ${c.el}`);
    const numbers = `main text ${text.length} chars, ${attrs.length} attributes, ${controls.length} controls: raw keys ${uniq(inText).length} in text, ${inAttr.length} in attributes, ${inNames.length} in control names`;
    if (inText.length || inAttr.length || inNames.length) { fail('G2', numbers); F('G2', 'P2', 'A raw translation key is visible', [...first(uniq(inText), 8), ...first(inAttr, 4), ...first(inNames, 4)].join('\n'), { count: uniq(inText).length + inAttr.length + inNames.length }); }
    else pass('G2', numbers);
  }

  // ── G3 undefined / null / NaN / [object Object] ───────────────────────────
  {
    const BAD = /\b(undefined|NaN)\b|\[object Object\]|(?<![\wأ-ي])null(?![\wأ-ي])|(?<![\wأ-ي-.])Infinity(?![\wأ-ي])/;
    const inText = [...String(text).matchAll(new RegExp(BAD.source, 'g'))].map((m) => m[0]);
    const inAttr = attrs.filter((a) => BAD.test(a.v)).map((a) => `${a.n}="${a.v}" on ${a.el}`);
    const inNames = controls.filter((c) => BAD.test(c.name ?? '') || BAD.test(c.placeholder ?? '')).map((c) => `"${c.name}" ${c.el}`);
    const numbers = `${inText.length} in text, ${inAttr.length} in attributes, ${inNames.length} in control names`;
    if (inText.length || inAttr.length || inNames.length) { fail('G3', numbers); F('G3', 'P2', '"undefined", "null", "NaN" or "[object Object]" is on screen', [...first(uniq(inText)), ...first(inAttr, 6), ...first(inNames, 6)].join('\n'), { count: inText.length + inAttr.length + inNames.length }); }
    else pass('G3', numbers);
  }

  // ── G4 number and date formats ────────────────────────────────────────────
  {
    const t = toEn(String(body));
    const count = (re) => [...t.matchAll(re)].length;
    const formats = {
      'amount with thousands separator and 2 decimals': /\b\d{1,3}(?:,\d{3})+\.\d{2}\b/g,
      'amount under 1000 with 2 decimals': /\b\d{1,3}\.\d{2}\b/g,
      'amount with 1 decimal': /\b\d+(?:,\d{3})*\.\d\b(?!\d)/g,
      'amount with 3+ decimals': /\b\d+\.\d{3,}\b/g,
      '4+ integer digits, no thousands separator, with decimals': /\b\d{4,}\.\d{2}\b/g,
      'date yyyy-mm-dd': /\b\d{4}-\d{2}-\d{2}\b/g,
      'ISO date-time (T…)': /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/g,
      'date dd/mm/yyyy or mm/dd/yyyy': /\b\d{1,2}\/\d{1,2}\/\d{4}\b/g,
      'date yyyy/mm/dd': /\b\d{4}\/\d{1,2}\/\d{1,2}\b/g,
      'date with an Arabic month name': /\b\d{1,2}\s+(يناير|فبراير|مارس|أبريل|ابريل|مايو|يونيو|يوليو|أغسطس|اغسطس|سبتمبر|أكتوبر|اكتوبر|نوفمبر|ديسمبر)\s+\d{4}\b/g,
      'date with an English month name': /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2},? \d{4}\b|\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{4}\b/g,
      'time 12h with AM/PM': /\b\d{1,2}:\d{2}\s?(AM|PM)\b/g,
      'time 12h with ص/م': /\b\d{1,2}:\d{2}\s?(ص|م)\b/g,
      'time 24h': /\b\d{1,2}:\d{2}(?::\d{2})?\b/g,
      'Arabic-Indic digits': /[٠-٩]/g,
    };
    const found = Object.entries(formats).map(([k, re]) => [k, count(re)]).filter(([, n]) => n > 0);
    const dateKinds = found.filter(([k]) => /date|month/.test(k)).length;
    const problems = found.filter(([k]) => /ISO date-time|English month|no thousands separator|3\+ decimals|Arabic-Indic/.test(k));
    const numbers = found.map(([k, n]) => `${k}: ${n}`).join('; ') || 'no numbers or dates';
    const pagers = raw.pagers ?? [];
    for (const [i, p] of pagers.entries()) {
      const east = /[٠-٩]/.test(p.rpp?.text ?? '') || (p.pages ?? []).some((pg) => /[٠-٩]/.test(pg.n ?? ''));
      const west = /[0-9]/.test(p.report ?? '') || (p.pages ?? []).some((pg) => /[0-9]/.test(pg.n ?? ''));
      if (east && west) { problems.push([`pager ${i + 1}: Arabic-Indic digits in the page numbers / rows-per-page ("${p.rpp?.text ?? ''}", "${(p.pages ?? []).map((pg) => pg.n).join(' ')}") but Western digits in "${p.report ?? ''}"`, 1]); }
    }
    if (problems.length || dateKinds > 2) { fail('G4', numbers.slice(0, 400)); F('G4', 'P3', 'Numbers or dates are not formatted one way', problems.map(([k, n]) => `${k}: ${n}`).join('; ') + (dateKinds > 2 ? `; ${dateKinds} different date formats on one page` : ''), {}); }
    else pass('G4', numbers.slice(0, 400));
  }

  // ── H1 table header: one line, arrow beside the name ──────────────────────
  {
    const hs = tables.flatMap((t) => t.header ?? []);
    const multi = hs.filter((h) => (h.lines ?? 1) > 1);
    const below = hs.filter((h) => h.arrow === 'below');
    const clipped = hs.filter((h) => h.clipped);
    const numbers = `${hs.length} header cells in ${tables.length} table(s); names on more than one line ${multi.length}; sort arrows under the name ${below.length}; clipped headers ${clipped.length}`;
    if (multi.length || below.length || clipped.length) {
      fail('H1', numbers);
      if (multi.length) F('H1', 'P2', 'A column name runs on more than one line', first(multi).map((h) => `"${h.text}" (${h.field}) ${h.lines} lines, ${h.w}px`).join('\n'), { count: multi.length });
      if (below.length) F('H1', 'P2', 'A sort arrow sits under its column name', first(below).map((h) => `"${h.text}" (${h.field})`).join('\n'), { count: below.length });
      if (clipped.length) F('H1', 'P2', 'A column header is clipped', first(clipped).map((h) => `"${h.text}" (${h.field})`).join('\n'), { count: clipped.length });
    } else if (hs.length) pass('H1', numbers);
    else na('H1', 'no table');
  }

  // ── H2 pager text against the rows on screen ──────────────────────────────
  {
    const pagers = raw.pagers ?? [];
    if (!pagers.length) na('H2', 'no pager');
    else {
      const bad = [];
      for (const p of pagers) {
        const nums = (toEn(p.report ?? p.text ?? '').match(/\d+/g) ?? []).map(Number);
        const table = tables.find((t) => t.pager && Math.abs(t.pager.y - p.y) < 2) ?? tables[0];
        // a pager under a list that is not a table (the notifications) has no table rows to count: said, not judged
        if (!table) { checks.push({ id: 'H2', status: 'not checked', numbers: '', note: `pager "${String(p.text ?? '').slice(0, 40)}" belongs to a list that is not a table` }); continue; }
        const rows = table?.rowCount ?? table?.rows?.length ?? 0;
        if (nums.length < 3) { bad.push(`pager text "${p.text}" — could not read X إلى Y من Z`); continue; }
        const [x, y, z] = nums.length === 3 ? nums : [nums[0], nums[1], nums[nums.length - 1]];
        // "0 إلى 0 من 0" over an empty list is right, and an empty list has no current page
        if (x === 0 && y === 0 && z === 0) { if (rows > 1) bad.push(`"${p.text}" but ${rows} rows are on screen`); continue; } // one "row" is the table's own "لا توجد …" message
        if (y - x + 1 !== rows) bad.push(`"${p.text}": Y−X+1 = ${y - x + 1} but ${rows} rows are on screen`);
        const active = (p.pages ?? []).filter((pg) => pg.active).map((pg) => pg.n).join(',');
        if (!active) bad.push(`no page marked current (text "${p.text}")`);
      }
      const numbers = pagers.map((p) => `"${p.text}" → ${tables[0]?.rowCount ?? '?'} rows`).join('; ');
      if (bad.length) { fail('H2', numbers); F('H2', 'P2', 'The pager text does not match the rows on screen', bad.join('\n'), {}); }
      else pass('H2', numbers);
    }
  }

  // ── H6 phone tables (the repo's own gate, read-only) ──────────────────────
  {
    if (!raw.phoneTables) na('H6', 'not measured');
    else if (!raw.phoneTables.length) na('H6', 'no table');
    else {
      const v = phoneTableViolations(raw.phoneTables, vp.width < 768);
      const t0 = raw.phoneTables[0];
      const numbers = `${raw.phoneTables.length} table(s); table 1 scrolls ${t0.scrolls}, pinned ${t0.pinned}, first column ${t0.firstWidth}px, fades ${t0.fades}, hint ${t0.hintVisible}, phone order applied ${t0.applied}`;
      if (v.length) { fail('H6', numbers); F('H6', 'P2', 'A table on a phone breaks the phone-table rules', first(v, 6).join('\n'), { violations: v.length }); }
      else pass('H6', numbers);
    }
  }

  // ── I1 flashes on first open ──────────────────────────────────────────────
  {
    const frames = data.recorder?.frames ?? [];
    if (!frames.length) na('I1', 'no frame recorder data');
    else {
      const firstAny = frames.findIndex((f) => f.root > 0 || f.len > 0);
      const firstContent = frames.findIndex((f) => f.len > 0);
      const unstyled = frames.filter((f, i) => i >= firstAny && f.root > 0 && f.sheets < f.sheetsTotal);
      const rawFrames = frames.filter((f) => f.raw);
      const themes = uniq(frames.map((f) => f.theme));
      let blankAfter = 0;
      let seen = false;
      let lastLen = 0;
      for (const f of frames) { if (f.len > 0) seen = true; if (seen && f.len === 0 && f.path === frames[firstContent]?.path && f.rs === 'complete') blankAfter++; if (f.len) lastLen = f.len; }
      const bootMs = firstAny >= 0 && firstContent >= 0 ? frames[firstContent].t - frames[firstAny].t : null;
      const unstyledMs = unstyled.length ? unstyled[unstyled.length - 1].t - unstyled[0].t + 17 : 0;
      const numbers = `${frames.length} frames over ${frames[frames.length - 1].t}ms; boot placeholder ${bootMs ?? '?'}ms; unstyled frames ${unstyled.length} (~${unstyledMs}ms); frames with a raw key ${rawFrames.length}; themes seen ${themes.join(',')}; blank frames after first content ${blankAfter}`;
      if (unstyled.length || rawFrames.length || themes.length > 1 || blankAfter) {
        fail('I1', numbers);
        if (unstyled.length) F('I1', 'P3', 'An unstyled frame is painted on first open', `${unstyled.length} frame(s) (~${unstyledMs}ms) with content on screen and the stylesheet not yet loaded (first at ${unstyled[0].t}ms)`, { frames: unstyled.length, ms: unstyledMs });
        if (rawFrames.length) F('I1', 'P2', 'A raw translation key is on screen while the page loads', `${rawFrames.length} frame(s), first at ${rawFrames[0].t}ms: "${rawFrames[0].head}"`, { frames: rawFrames.length });
        if (themes.length > 1) F('I1', 'P2', 'The theme changes while the page loads', `themes in frame order: ${uniq(frames.map((f) => f.theme)).join(' → ')}`, {});
        if (blankAfter) F('I1', 'P2', 'The content area goes blank after the first paint', `${blankAfter} frame(s) with an empty main after content had appeared`, { frames: blankAfter });
      } else pass('I1', numbers, `boot placeholder shown for ${bootMs ?? '?'}ms before the app's first content`);
    }
  }

  // ── I2 layout shift ───────────────────────────────────────────────────────
  {
    const shifts = (data.recorder?.shifts ?? []).filter((s) => !s.hadRecentInput);
    const total = shifts.reduce((a, s) => a + s.v, 0);
    const frames = data.recorder?.frames ?? [];
    // "content has appeared" = the frame that first shows the page's FINAL text (not a header printed before an async block)
    const last = frames[frames.length - 1];
    const firstContent = frames.find((f) => f.len > 0 && f.sk === 0 && f.len === last?.len && f.mainTop !== null);
    const dTop = firstContent && last ? Math.abs(firstContent.mainTop - last.mainTop) : 0;
    const dH = firstContent && last ? Math.abs(firstContent.mainH - last.mainH) : 0;
    const numbers = `layout-shift sum ${round1(total * 100000) / 100000} (${shifts.length} entries); main top at first content ${firstContent?.mainTop} → ${last?.mainTop} (Δ${round1(dTop)}px); main height ${firstContent?.mainH} → ${last?.mainH} (Δ${round1(dH)}px)`;
    if (!frames.length) na('I2', 'no frame recorder data');
    else if (total >= 0.01 || dTop > 2 || dH > 2) { fail('I2', numbers); F('I2', 'P3', 'The layout shifts after content has appeared', `${first(shifts, 5).map((s) => `${s.v} at ${s.t}ms (${s.src.filter((x) => x !== '?').join(', ') || 'source unknown'})`).join('; ')}`, { cls: round1(total * 100000) / 100000, dTop, dH }); }
    else pass('I2', numbers);
  }

  // ── I4/I5: page at its top; skeleton → content height ─────────────────────
  {
    const frames = data.recorder?.frames ?? [];
    const numbers = `scrollY at the end of the load ${meta.scrollY}px`;
    if (meta.scrollY > 0) { fail('I4', numbers); F('I4', 'P2', 'The page does not open at its top', `window.scrollY = ${meta.scrollY}px after the first open`, { px: meta.scrollY }); } else pass('I4', numbers);
    const sk = frames.filter((f) => f.sk > 0 && f.mainH !== null);
    const firstContent = frames.find((f) => f.len > 0 && f.sk === 0 && f.mainH !== null);
    if (!frames.length) na('I5', 'no frame recorder data');
    else if (!sk.length) na('I5', 'no skeleton frame recorded (content arrived with the first paint)');
    else {
      const skH = Math.max(...sk.map((f) => f.mainH));
      const skMin = Math.min(...sk.map((f) => f.mainH));
      const d = firstContent ? skH - firstContent.mainH : 0;
      const n = `skeleton main height ${skMin}–${skH}px → content ${firstContent?.mainH}px (Δ${round1(d)}px), ${sk.length} skeleton frames`;
      if (Math.abs(d) > 2) { fail('I5', n); F('I5', 'P3', 'The height jumps from skeleton to content', `skeleton ${skH}px → content ${firstContent?.mainH}px`, { px: Math.abs(d) }); }
      else pass('I5', n);
    }
  }

  // ── L shell on this page ──────────────────────────────────────────────────
  {
    const sb = raw.shell?.sidebar;
    const tb = raw.shell?.topbar;
    const outsideNav = /^(notifications|profile|forbidden|not-found)/.test(data.routeUsed ?? data.route);
    const active = sb ? sb.links.filter((l) => l.active).length : 0;
    const ariaCurrent = sb ? sb.links.filter((l) => l.ariaCurrent === 'page').length : 0;
    const numbers = `sidebar ${sb ? `${Math.round(sb.rect.w)}px${sb.collapsed ? ' collapsed' : ''}` : 'hidden'}; active links ${active} (aria-current ${ariaCurrent}); bottom nav ${raw.shell?.bottomNav ? `${raw.shell.bottomNav.items.length} items` : 'none'}; crumbs "${tb?.crumbs ?? ''}"`;
    if (!outsideNav && active !== 1) { fail('L1', numbers); F('L1', 'P2', 'The current page is not the one item marked active in the sidebar', `${active} link(s) marked active on ${data.routeUsed ?? data.route}`, { active }); }
    else if (outsideNav && active !== 0) { fail('L1', numbers); F('L1', 'P2', 'A sidebar item is marked active on a page outside the navigation', `${active} link(s) marked active on ${data.routeUsed ?? data.route}`, { active }); }
    else pass('L1', numbers);
    const title = raw.header?.title?.text ?? '';
    const crumb = (tb?.crumbs ?? '').split('‹').map((s) => s.trim()).filter(Boolean).pop() ?? '';
    checks.push({ id: 'L2', status: title && crumb ? (title.includes(crumb) || crumb.includes(title) ? 'pass' : 'review') : (outsideNav ? 'pass' : 'review'), numbers: `title "${title}" / crumb "${crumb}"`, note: '' });
  }

  const status = checks.some((c) => c.status === 'fail') ? 'fail' : 'pass';
  return { route: data.route, routeUsed: data.routeUsed, record: data.record, kind: data.kind, vp, state: data.state ?? 'ready', url: data.url, status, environment, checks, findings, summary: { checks: checks.filter((c) => c.status === 'pass').length, failed: checks.filter((c) => c.status === 'fail').length, notChecked: checks.filter((c) => c.status === 'not checked').length, findings: findings.length, bySeverity: countBy(findings.map((f) => f.severity)) } };
}

const countBy = (items) => items.reduce((a, k) => ((a[k] = (a[k] ?? 0) + 1), a), {});
const parse = (c) => { const m = [...String(c ?? '').matchAll(/[\d.]+/g)].map((x) => Number(x[0])); return m.length >= 3 ? m.slice(0, 3) : [255, 255, 255]; };

// ── run over every stored visit ─────────────────────────────────────────────
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const filter = process.argv[2];
  const dirs = ['ready', 'states', 'shell'].map((d) => resolve(OUT, 'data', d)).filter(existsSync);
  const analyzedDir = resolve(OUT, 'data/analyzed');
  mkdirSync(analyzedDir, { recursive: true });
  let visits = 0;
  const tally = {};
  for (const dir of dirs) {
    const group = basename(dir);
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      if (filter && !file.includes(filter.replaceAll('/', '~'))) continue;
      let data;
      try { data = JSON.parse(readFileSync(resolve(dir, file), 'utf8')); } catch (e) { console.log(`! ${file}: ${e.message}`); continue; }
      if (!data.raw || !data.vp) continue;
      const result = analyze(data);
      writeFileSync(resolve(analyzedDir, `${group}__${file}`), JSON.stringify(result));
      visits++;
      const f = result.findings.length;
      const by = result.summary.bySeverity;
      console.log(`${group.padEnd(6)} ${file.replace('.json', '').padEnd(34)} ${result.summary.failed.toString().padStart(2)} failed checks, ${String(f).padStart(3)} findings ${Object.entries(by).map(([k, v]) => `${k}:${v}`).join(' ')}`);
      for (const x of result.findings) { tally[x.check] = tally[x.check] ?? { n: 0, pages: new Set() }; tally[x.check].n++; tally[x.check].pages.add(x.page); }
    }
  }
  console.log(`\n${visits} visits analyzed. Findings by check:`);
  for (const [k, v] of Object.entries(tally).sort((a, b) => b[1].n - a[1].n)) console.log(`  ${k.padEnd(5)} ${String(v.n).padStart(4)} on ${v.pages.size} page(s)`);
}
