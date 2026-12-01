#!/usr/bin/env node
/**
 * UI-UX audit — everything that reached the auditor's servers, tallied from their
 * request logs (server-8010.log, server-8011.log), and the identity of the build that was audited.
 *
 *   node frontend/e2e/audit/tools/logtally.mjs
 * writes logs/server-log-tally.json and logs/build-info.json
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
// the same parser as lib/serverlog.ts, inlined: Node cannot import that module outside Playwright (it has no file extension and uses __dirname)
function parseLog(text) {
  const out = [];
  for (const line of text.split('\n')) {
    // server.php (the router's own line, UTC clock): "[Fri Nov 27 17:18:14 2026] 127.0.0.1:57936 [POST] URI: /api/v1/auth/login"
    const at = line.indexOf(' URI: ');
    if (at > 0) {
      const head = line.slice(0, at);
      const open = head.lastIndexOf('[');
      out.push({ at: line.slice(1, line.indexOf(']')), method: head.slice(open + 1, -1).trim(), path: line.slice(at + 6).trim(), via: 'app' });
      continue;
    }
    // the built-in server (local clock): "[Fri Nov 27 19:18:04 2026] 127.0.0.1:52836 [200]: GET /app/main-5ZTUOB2T.js"
    const m = line.indexOf(']: ');
    if (m > 0) {
      const rest = line.slice(m + 3).split(' ');
      if (['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].includes(rest[0])) {
        const open = line.lastIndexOf('[', m);
        out.push({ at: line.slice(1, line.indexOf(']')), status: Number(line.slice(open + 1, m)), method: rest[0], path: rest.slice(1).join(' '), via: 'static' });
      }
    }
  }
  return out;
}
function tally(reqs) {
  const byMethod = {}; const statuses = {};
  for (const r of reqs) { byMethod[r.method] = (byMethod[r.method] ?? 0) + 1; statuses[String(r.status ?? 'routed')] = (statuses[String(r.status ?? 'routed')] ?? 0) + 1; }
  return { total: reqs.length, byMethod, statuses, appRequests: reqs.filter((r) => r.via === 'app').length, staticRequests: reqs.filter((r) => r.via === 'static').length };
}
function grouped(writes) {
  const out = {};
  for (const w of writes) { const key = `${w.method} ${w.path.split('?')[0].replace(/\/\d+(?=\/|$)/g, '/{id}')}`; out[key] = (out[key] ?? 0) + 1; }
  return out;
}
// a router line's date ("Fri Nov 27 17:18:14 2026" or "Fri Nov  7 09:05:00 2026", UTC) → milliseconds
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function utc(at) {
  const m = /^\w+ (\w+) +(\d+) (\d\d):(\d\d):(\d\d) (\d{4})$/.exec(String(at).trim());
  if (!m) return NaN;
  return Date.UTC(Number(m[6]), MONTHS.indexOf(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), Number(m[5]));
}

const HERE = dirname(fileURLToPath(import.meta.url));
const AUDIT = resolve(HERE, '..');
const OUT = resolve(AUDIT, '../screenshots/ui-audit');
const PUBLIC = resolve(AUDIT, '../../../public/app');

// every write the servers received, with the moment (UTC) and the server, oldest first
const writes = [];
const perServer = {};
let lines = 0; let requests = 0; const byMethod = {}; const statuses = {}; let viaApp = 0; let viaStatic = 0; let first = null; let last = null;
const appPaths = {};
for (const port of [8010, 8011, 8012]) {
  const file = resolve(OUT, `server-${port}.log`);
  if (!existsSync(file)) continue;
  const text = readFileSync(file, 'utf8');
  const reqs = parseLog(text);
  const t = tally(reqs);
  perServer[port] = { lines: text.split(/\r?\n/).length, requests: t.total, byMethod: t.byMethod, writes: grouped(reqs.filter((r) => !['GET', 'HEAD', 'OPTIONS'].includes(r.method))) };
  lines += text.split(/\r?\n/).length; requests += t.total;
  for (const [k, v] of Object.entries(t.byMethod)) byMethod[k] = (byMethod[k] ?? 0) + v;
  for (const [k, v] of Object.entries(t.statuses)) statuses[k] = (statuses[k] ?? 0) + v;
  viaApp += t.appRequests; viaStatic += t.staticRequests;
  for (const r of reqs) {
    if (r.via !== 'app') continue;
    if (!first || utc(r.at) < utc(first)) first = r.at;
    if (!last || utc(r.at) > utc(last)) last = r.at;
    const key = r.path.replace(/\?.*$/, '').replace(/\/\d+(?=\/|$)/g, '/{id}');
    appPaths[key] = (appPaths[key] ?? 0) + 1;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(r.method)) writes.push({ at: `${r.at} UTC`, server: port, method: r.method, path: r.path.split('?')[0] });
  }
}
writes.sort((a, b) => utc(a.at) - utc(b.at));
// what may reach the server under the brief: the sign-in and the sign-out. Everything else is listed apart, with its moments.
const SESSION = /^POST \/api\/v1\/auth\/(login|logout)$/;
const other = writes.filter((w) => !SESSION.test(`${w.method} ${w.path}`));
const out = {
  at: new Date().toISOString(),
  servers: perServer,
  lines,
  requests,
  byMethod,
  viaApp,
  viaStatic,
  first,
  last,
  writes: grouped(writes.map((w) => ({ method: w.method, path: w.path }))),
  sessionRequests: { 'POST /api/v1/auth/login': writes.filter((w) => w.path.endsWith('/auth/login')).length, 'POST /api/v1/auth/logout': writes.filter((w) => w.path.endsWith('/auth/logout')).length },
  otherWrites: {
    count: other.length,
    byPath: grouped(other.map((w) => ({ method: w.method, path: w.path }))),
    moments: other,
  },
  statuses,
  appByPath: Object.entries(appPaths).sort((a, b) => b[1] - a[1]).slice(0, 60),
};
writeFileSync(resolve(OUT, 'logs/server-log-tally.json'), JSON.stringify(out, null, 1));

const index = statSync(resolve(PUBLIC, 'index.html'));
const styles = readdirSync(PUBLIC).find((f) => /^styles-.*\.css$/.test(f));
const main = readdirSync(PUBLIC).find((f) => /^main-.*\.js$/.test(f));
const buildNow = {
  indexTime: index.mtime.toISOString(),
  styles,
  stylesSha1: styles ? createHash('sha1').update(readFileSync(resolve(PUBLIC, styles))).digest('hex').slice(0, 16) : null,
  main,
  files: readdirSync(PUBLIC).length,
};
if (!existsSync(resolve(OUT, 'logs/build-info.json'))) writeFileSync(resolve(OUT, 'logs/build-info.json'), JSON.stringify({ ...buildNow, auditStartedAt: first }, null, 1));
// the build is compared with what was recorded when the audit began: a changed build would invalidate the measurements
const before = JSON.parse(readFileSync(resolve(OUT, 'logs/build-info.json'), 'utf8'));
const unchanged = before.stylesSha1 === buildNow.stylesSha1 && before.main === buildNow.main && before.indexTime === buildNow.indexTime;
writeFileSync(resolve(OUT, 'logs/build-check.json'), JSON.stringify({ at: new Date().toISOString(), unchanged, atStart: { indexTime: before.indexTime, stylesSha1: before.stylesSha1, main: before.main }, now: buildNow }, null, 1));
console.log(`server logs: ${out.requests} requests (${Object.entries(out.byMethod).map(([k, v]) => `${k} ${v}`).join(', ')}); sign-in ${out.sessionRequests['POST /api/v1/auth/login']}, sign-out ${out.sessionRequests['POST /api/v1/auth/logout']}; every other write that reached the server: ${other.length ? Object.entries(out.otherWrites.byPath).map(([k, v]) => `${k} ×${v}`).join(', ') : 'none'}; build ${unchanged ? 'unchanged' : 'CHANGED'}`);
