import { readFileSync } from 'node:fs';
import { BASE, SERVER_LOG } from './env';

/**
 * The request log of the auditor's server instance, parsed.
 *
 * Two line forms reach the file:
 *   server.php (everything routed through Laravel):
 *     [Fri Nov 27 17:18:14 2026] 127.0.0.1:57936 [POST] URI: /api/v1/auth/login
 *   PHP's built-in server (static files it serves itself):
 *     [Fri Nov 27 19:18:04 2026] 127.0.0.1:52836 [200]: GET /app/main-5ZTUOB2T.js
 */

export interface LogReq {
  readonly at: string;
  readonly method: string;
  readonly path: string;
  readonly status?: number;
  readonly via: 'app' | 'static';
}

const ROUTED = /\[([^\]]+)\] \S+ \[(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\] URI: (\S+)/;
const STATIC = /\[([^\]]+)\] \S+ \[(\d+)\]: (GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) (\S+)/;

export function parseLog(text: string): LogReq[] {
  const out: LogReq[] = [];
  for (const line of text.split(/\r?\n/)) {
    const a = ROUTED.exec(line);
    if (a) {
      out.push({ at: a[1], method: a[2], path: a[3], via: 'app' });
      continue;
    }
    const b = STATIC.exec(line);
    if (b) {
      out.push({ at: b[1], status: Number(b[2]), method: b[3], path: b[4], via: 'static' });
    }
  }
  return out;
}

export const readLogText = (): string => readFileSync(SERVER_LOG, 'utf8');

/** a GET to a unique, made-up address: it lands in the log as a time-stamped delimiter */
export const mark = (name: string): string => {
  const marker = `${name}-${Date.now().toString(36)}`;
  void fetch(`${BASE}/__ui_audit_marker/${marker}`, { redirect: 'manual' }).catch(
    (e: unknown) => console.log(`[serverlog] marker ${marker} failed: ${String(e)}`),
  );
  return marker;
};

/** everything the server logged AFTER a marker (waits until the marker itself is on disk) */
export async function sinceMarker(marker: string, waitMs = 15_000): Promise<LogReq[]> {
  const needle = `/__ui_audit_marker/${marker}`;
  const deadline = Date.now() + waitMs;
  let text = readLogText();
  while (Date.now() < deadline && !text.includes(needle)) {
    await new Promise((r) => setTimeout(r, 300));
    text = readLogText();
  }
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((l) => l.includes(needle));
  if (at < 0) return [{ at: '', method: 'MARKER', path: `${marker} NOT FOUND IN LOG`, via: 'app' }];
  return parseLog(lines.slice(at).join('\n'));
}

export const isWrite = (r: LogReq): boolean => r.method !== 'GET' && r.method !== 'HEAD' && r.method !== 'OPTIONS';

export interface Tally {
  readonly total: number;
  readonly byMethod: Record<string, number>;
  readonly writes: LogReq[];
  readonly appRequests: number;
  readonly staticRequests: number;
  readonly statuses: Record<string, number>;
}

export function tally(reqs: readonly LogReq[]): Tally {
  const byMethod: Record<string, number> = {};
  const statuses: Record<string, number> = {};
  for (const r of reqs) {
    byMethod[r.method] = (byMethod[r.method] ?? 0) + 1;
    statuses[String(r.status ?? 'routed')] = (statuses[String(r.status ?? 'routed')] ?? 0) + 1;
  }
  return {
    total: reqs.length,
    byMethod,
    writes: reqs.filter(isWrite),
    appRequests: reqs.filter((r) => r.via === 'app').length,
    staticRequests: reqs.filter((r) => r.via === 'static').length,
    statuses,
  };
}

/** writes grouped by method + path without ids ("POST /api/v1/custodies/{id}/accept") */
export function grouped(writes: readonly LogReq[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const w of writes) {
    const key = `${w.method} ${w.path.replace(/\/\d+(?=\/|$)/g, '/{id}').replace(/\?.*$/, '')}`;
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}
