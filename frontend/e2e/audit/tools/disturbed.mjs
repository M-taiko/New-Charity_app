#!/usr/bin/env node
/**
 * UI-UX audit — visits DISTURBED by the environment (the dev server dropped a
 * connection under parallel load), so they can be re-run alone.
 *
 *   node frontend/e2e/audit/tools/disturbed.mjs          list them
 *   node frontend/e2e/audit/tools/disturbed.mjs --delete  list them and delete their
 *                                                        captured files (ready data, pointer /
 *                                                        keyboard / theme data, screenshot),
 *                                                        so the next run captures them again
 */
import { readFileSync, readdirSync, unlinkSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, '../../screenshots/ui-audit');
const del = process.argv.includes('--delete');
const found = [];
for (const file of readdirSync(resolve(OUT, 'data/ready')).filter((f) => f.endsWith('.json'))) {
  const d = JSON.parse(readFileSync(resolve(OUT, 'data/ready', file), 'utf8'));
  const e = d.events ?? {};
  const failed = (e.failed ?? []).filter((f) => !/ERR_ABORTED/.test(f.error));
  const errors = (e.console ?? []).filter((c) => c.type === 'error');
  const pageErrors = e.pageErrors ?? [];
  if (!failed.length && !errors.length && !pageErrors.length) continue;
  const noise = (t) => /ERR_NO_BUFFER_SPACE|Failed to fetch dynamically imported module/.test(String(t));
  const socket = pageErrors.length === 0 && errors.every((c) => noise(c.text)) && failed.every((f) => noise(f.error) || /ERR_ABORTED/.test(f.error));
  found.push({ file, visit: file.replace('.json', '').replaceAll('~', '/'), socket, pageErrors: pageErrors.length, console: errors.map((c) => c.text.slice(0, 90)), failed: failed.map((f) => `${f.url} (${f.error})`), notOk: d.staticRequests?.notOk?.map((x) => `${x.p} ${x.s ?? x.k}`) ?? [] });
}
for (const f of found) {
  console.log(`${f.socket ? 'DISTURBED (sockets)' : 'ERRORS'}  ${f.visit}  pageErrors ${f.pageErrors}; console ${JSON.stringify(f.console).slice(0, 160)}; failed ${JSON.stringify(f.failed).slice(0, 200)}`);
  if (del && f.socket) {
    const base = f.file.replace('.json', '');
    const [route, vp] = [base.slice(0, -3), base.slice(-1)];
    const files = [
      resolve(OUT, 'data/ready', f.file),
      resolve(OUT, 'shots/ready', `${base}.png`),
      ...['hover', 'focus', 'theme'].map((k) => resolve(OUT, 'data/inter', `${base}__${k}.json`)),
    ];
    for (const p of files) if (existsSync(p)) { unlinkSync(p); console.log(`   deleted ${p.split(/[\\/]/).slice(-3).join('/')}`); }
    void route; void vp;
  }
}
console.log(`${found.length} visit(s) with errors; ${found.filter((f) => f.socket).length} disturbed by the dev server${del ? ' (deleted for a re-run)' : ''}`);
