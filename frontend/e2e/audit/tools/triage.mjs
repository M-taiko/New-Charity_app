#!/usr/bin/env node
/**
 * UI-UX audit — triage viewer: the findings of one check, with what they name.
 *   node frontend/e2e/audit/tools/triage.mjs E4 12        (first 12 findings of check E4)
 *   node frontend/e2e/audit/tools/triage.mjs E4 12 light   (only viewpoint A..H named)
 */
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DOCS = resolve(HERE, '../../../../docs/audits');
const [check = '', n = '10', vp = '', title = ''] = process.argv.slice(2);
const j = JSON.parse(readFileSync(resolve(DOCS, 'ui-audit-findings.json'), 'utf8'));
const list = j.findings.filter((f) => f.check === check && (!vp || (f.vps ?? [f.vp]).includes(vp)) && (!title || String(f.title).includes(title))).slice(0, Number(n));
const out = [];
out.push(`${check}: ${j.findings.filter((f) => f.check === check).length} grouped findings; showing ${list.length}`);
for (const f of list) {
  out.push(`\n${f.id} ${f.severity} ${f.page} [${(f.vps ?? [f.vp]).join('')}] ${f.states ? f.states.join('/') : f.state} — ${f.title}`);
  for (const line of String(f.detail ?? '').split('\n').filter(Boolean).slice(0, Number(process.env.LINES_ ?? 5))) out.push(`     ${line.slice(0, 300)}`);
  for (const d of (f.moreDetails ?? []).slice(0, 1)) out.push(`     (other viewpoint) ${d.split('\n')[0].slice(0, 240)}`);
}
console.log(out.join('\n'));
