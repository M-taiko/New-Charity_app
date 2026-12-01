#!/usr/bin/env node
/**
 * Triage view: every finding of every analyzed file, grouped by defect (check + title), most severe first —
 * the pages it was found on, how many, and one example with its numbers — so that each defect can be
 * judged once instead of page by page. Also lists every "not checked" reason with its page count.
 *
 *   node frontend/e2e/audit/tools/triage-groups.mjs [check-prefix]
 * writes logs/triage-groups.txt
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, '../../screenshots/ui-audit');
const only = process.argv[2] ?? '';
const SEV = { P0: 0, P1: 1, P2: 2, P3: 3 };
const normTitle = (t) => String(t ?? '').replace(/\([^)]*\)/g, '').replace(/\d+(\.\d+)?/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();
const groups = new Map();
const notChecked = new Map();
let files = 0;
for (const f of readdirSync(resolve(OUT, 'data/analyzed')).sort()) {
  if (!f.endsWith('.json') || (only && !f.startsWith(`${only}__`))) continue;
  const j = JSON.parse(readFileSync(resolve(OUT, 'data/analyzed', f), 'utf8'));
  files++;
  for (const x of j.findings ?? []) {
    const key = `${x.check}|${normTitle(x.title)}`;
    const g = groups.get(key) ?? { check: x.check, title: x.title, severity: x.severity, pages: new Map(), state: x.state ?? 'ready' };
    g.pages.set(f.replace(/\.json$/, '').replace(/^(ready|inter|states)__/g, '').replace(/__/g, ' · '), x);
    if ((SEV[x.severity] ?? 9) < (SEV[g.severity] ?? 9)) g.severity = x.severity;
    groups.set(key, g);
  }
  for (const c of j.checks ?? []) {
    if (c.status !== 'not checked' || only) continue;
    const k = `${c.id}: ${String(c.note ?? '').replace(/\d+/g, '#').slice(0, 90)}`;
    const r = notChecked.get(k) ?? { id: c.id, note: String(c.note ?? '').slice(0, 150), pages: new Set() };
    r.pages.add(f.replace(/\.json$/, '').replace(/^(ready|inter|states)__/g, '').replace(/__/g, ' · '));
    notChecked.set(k, r);
  }
}
const lines = [`# triage by defect — ${files} analyzed files, ${groups.size} defect groups, ${[...groups.values()].reduce((a, g) => a + g.pages.size, 0)} findings`, ''];
for (const g of [...groups.values()].sort((a, b) => (SEV[a.severity] ?? 9) - (SEV[b.severity] ?? 9) || b.pages.size - a.pages.size)) {
  const pages = [...g.pages.keys()];
  const ex = [...g.pages.values()].sort((a, b) => String(b.detail).length - String(a.detail).length)[0];
  lines.push(`[${g.severity}] ${g.check} — ${g.title}  (${pages.length} page·viewpoint${pages.length === 1 ? '' : 's'}; ${new Set(pages.map((p) => p.split(' · ')[0])).size} pages)`);
  lines.push(`     pages: ${pages.slice(0, 16).join(' · ')}${pages.length > 16 ? ' · …' : ''}`);
  lines.push(`     example ${ex.page ?? ''}: ${String(ex.detail ?? '').replace(/\n/g, ' ⏎ ').slice(0, 420)}${ex.numbers ? `  {${String(ex.numbers).slice(0, 160)}}` : ''}`);
}
lines.push('', `# not checked — ${notChecked.size} reasons`);
for (const r of [...notChecked.values()].sort((a, b) => b.pages.size - a.pages.size)) lines.push(`${r.id}: ${r.note}  — ${r.pages.size}× ${r.pages.size <= 6 ? `[${[...r.pages].join(' · ')}]` : ''}`);
const text = lines.join('\n');
const outFile = resolve(OUT, `logs/triage-groups${only ? `-${only}` : ''}.txt`);
writeFileSync(outFile, text);
console.log(text.split('\n').slice(0, 1).join('\n'), `→ ${outFile} (${text.length} chars)`);
