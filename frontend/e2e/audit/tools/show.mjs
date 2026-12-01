#!/usr/bin/env node
/**
 * UI-UX audit — print one analyzed visit (or a whole route) compactly.
 *   node frontend/e2e/audit/tools/show.mjs custodies__A
 *   node frontend/e2e/audit/tools/show.mjs custodies~1        (every viewpoint)
 *   ... + checks | findings | all
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIR = resolve(HERE, '../../screenshots/ui-audit/data/analyzed');
const [filter = '', what = 'all'] = process.argv.slice(2);
const cut = Number(process.env.CUT ?? 900);

for (const file of readdirSync(DIR).filter((f) => f.endsWith('.json') && f.includes(filter.replaceAll('/', '~'))).sort()) {
  const r = JSON.parse(readFileSync(resolve(DIR, file), 'utf8'));
  console.log(`\n══ ${file.replace('.json', '')}  ${r.url ?? ''}  [${r.vp.label}] ${r.state}  → ${r.status}`);
  if (r.record && r.route !== r.routeUsed) console.log(`   (route "${r.route}" → used "${r.routeUsed}")`);
  if (what === 'checks' || what === 'all') {
    for (const c of r.checks) console.log(`  ${c.status.padEnd(11)} ${c.id.padEnd(11)} ${String(c.numbers).slice(0, cut)}${c.note ? `  — ${c.note}` : ''}`);
  }
  if (what === 'findings' || what === 'all') {
    for (const f of r.findings) {
      console.log(`  ┌ ${f.id} ${f.severity} ${f.check}  ${f.title}`);
      console.log(`  │ ${String(f.detail).slice(0, cut).split('\n').join('\n│ ')}`);
    }
  }
}
