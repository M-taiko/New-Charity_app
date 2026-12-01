#!/usr/bin/env node
/**
 * UI-UX audit — compact view of one page's Pass 2 result (data/states/<route>.json).
 *   node frontend/e2e/audit/tools/p2summary.mjs custodies/1
 * Writes a UTF-8 text file (Arabic does not survive every console) and prints it.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, '../../screenshots/ui-audit');
const route = (process.argv[2] ?? '').replace(/^\/?(app\/)?/, '').replace(/\/$/, '');
const cut = Number(process.env.CUT ?? 900);
const d = JSON.parse(readFileSync(resolve(OUT, 'data/states', `${route.replaceAll('/', '~')}.json`), 'utf8'));
const J = (v, n = 300) => JSON.stringify(v)?.slice(0, n) ?? '';

let out = '';
for (const [k, v] of Object.entries(d.steps)) {
  if (v?.error) out += `!! ${k} ${v._ms}ms ERROR: ${v.error.split('\n').slice(0, 4).join(' / ').slice(0, 400)}\n`;
}
for (const [k, v] of Object.entries(d.steps)) {
  if (!v || v.error) continue;
  if (k === 'clicks') {
    out += `clicks ${v._ms}ms — ${v.total} controls, dialogs ${v.dialogs}, dead ${v.dead}, covered ${v.covered}\n`;
    for (const r of v.records ?? []) {
      if (r.effect === 'skipped') { out += `   · skipped    ${(r.name || '').slice(0, 18).padEnd(18)} ${r.skipped ?? ''}\n`; continue; }
      let line = `   ${r.effect.padEnd(12)} ${(r.name || '').slice(0, 18).padEnd(18)} ${(r.el ?? '').slice(0, 30).padEnd(30)} | ${(r.detail ?? []).slice(0, 3).join(' ; ').slice(0, 140)}`;
      if (r.coveredBy) line += ` COVERED BY ${r.coveredBy}`;
      if (r.navigated) line += ` → ${r.navigated.to} "${r.navigated.title}"${r.navigated.errorPage ? ' ERROR PAGE' : ''}`;
      if (r.options) line += ` LIST(${r.options.items?.length}) ${J(r.options.items?.slice(0, 14), 200)} inside ${r.options.fullyInsideViewport}`;
      if (r.menu) line += `\n        MENU ${J(r.menu.items, 200)} escape ${r.menu.closedByEscape} focus ${r.menu.focusReturn} inside ${r.menu.fullyInsideViewport} ${r.menu.downloads ? `downloads ${J(r.menu.downloads, 120)}` : ''}\n        items ${J(r.menu.itemEffects?.map((e) => ({ i: e.item, c: e.changes?.slice(0, 2), r: e.requests?.slice(0, 2), nav: e.navigated?.to, err: e.error, dialog: e.dialog?.header })), 700)}`;
      if (r.dialog) {
        const g = r.dialog;
        line += `\n        DIALOG "${g.header}" ${g.w}×${g.h} @${g.x},${g.y} centre Δ${g.centreDx},${g.centreDy} fits ${g.fitsViewport} drawer ${g.drawer} flush ${g.flushStart} footer ${J(g.footerButtons, 200)} close ${J(g.close, 100)}\n        closed ${J(g.closedBy)} focus ${J(g.focusReturn)} trap ${g.focusTrap}\n        measure: contrast ${g.measure?.lowContrast?.length} overlaps ${g.measure?.overlaps?.length} english ${J(g.measure?.english, 200)} clipped ${g.measure?.clipped?.length} surfaces ${g.measure?.surfaces?.length}\n        confirm ${J(g.confirm, 520)}`;
      }
      out += line + '\n';
    }
    continue;
  }
  if (k === 'pager') {
    out += `pager ${v._ms}ms ` + J({ page1: v.page1 && { rows: v.page1.rows, first: v.page1.first, report: v.page1.report }, page2: v.page2 && { rows: v.page2.rows, first: v.page2.first, report: v.page2.report, cur: v.page2.currentPage, should: v.page2.rowsShould }, last: v.last && { rows: v.last.rows, first: v.last.first, report: v.last.report, should: v.last.rowsShould }, sizes: v.sizes?.map((s) => ({ size: s.size, offered: s.offered, rows: s.rows, report: s.report, cur: s.currentPage, err: s.error })), options: v.options?.items, sorts: v.sorts?.map((s) => ({ c: s.column, asc: s.asc?.ariaSort, dsc: s.desc?.ariaSort, changed: s.orderChanged, cur: s.asc?.currentPage, reqA: s.asc?.request?.slice(0, 110), reqD: s.desc?.request?.slice(0, 110) })) }, 2400) + '\n';
    continue;
  }
  if (k === 'roles') {
    for (const [p, r] of Object.entries(v)) out += `roles.${p} sidebar ${r.sidebarLinks} url ${r.url} errors ${r.errorStates?.length} gone(${r.gone?.length}) ${J(r.gone?.map((g) => g.split(' (')[0]), 260)}\n      kept ${J(r.keptActions, 260)} appeared ${J(r.appeared, 160)}\n`;
    continue;
  }
  if (k === 'filters') {
    out += `filters ${v._ms}ms panel ${J(v.panel, 200)} overlaps ${v.overlaps?.length} clipped ${v.clipped?.length}\n   option sets ${J(v.optionSets?.map((o) => o && { type: o.type, items: o.items?.slice(0, 12), inside: o.fullyInsideViewport }), 900)}\n   applied ${J(v.applied, 600)}\n`;
    continue;
  }
  out += `${k.padEnd(10)} ${String(v._ms).padStart(6)}ms ${J(Object.fromEntries(Object.entries(v).filter(([a]) => !['_ms', 'records', 'targets', 'sorts', 'optionSets'].includes(a))), cut)}\n`;
}
out += `writes (${d.writes?.length}): ${J([...new Set(d.writes?.map((w) => `${w.m} ${w.p}`))], 500)}\n`;
const file = resolve(OUT, 'logs', `p2-${route.replaceAll('/', '~')}.txt`);
writeFileSync(file, out);
console.log(out.split('\n').slice(0, Number(process.env.LINES ?? 80)).join('\n'));
