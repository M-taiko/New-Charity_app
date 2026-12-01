#!/usr/bin/env node
/**
 * Adds (or replaces) further findings that were confirmed by eye and are not seen by the geometric measurement.
 * Idempotent: entries with the `source` named below are replaced, others kept.
 *
 *   node frontend/e2e/audit/tools/add-manual-extra.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, '../../screenshots/ui-audit');
const file = resolve(OUT, 'data/manual-findings.json');
const current = JSON.parse(readFileSync(file, 'utf8'));

const made = [
  {
    source: 'eye-extra', page: 'treasury', vps: ['A'], check: 'S6', severity: 'P1', state: 'sort', title: 'Sorting the table by «عدد الحركات» fails with a server error; the header still says "ascending"',
    detail: 'Re-measured directly in the table view (data/verify/sort~treasury.json): the header «عدد الحركات» sends GET /treasury?…&sort=transactions_count and the server answers 500 (twice — the app repeats the request once); the three old rows stay and a toast «حدث خطأ في الخادم ولم يكتمل الطلب» appears, while the header is marked aria-sort="ascending". The application\'s own log names the cause: SQLSTATE[42S22] Unknown column \'transactions_count\' in \'order clause\' (storage/logs/laravel.log, 27 Nov 22:30–22:32 local and again at 28 Nov 03:44). Sorting by «اسم الخزينة» and by «الرصيد» is answered 200.',
    evidence: 'e2e/screenshots/ui-audit/data/verify/sort~treasury.json', numbers: '{"sort": "transactions_count", "status": 500, "rows_before": 3, "rows_after": 3}',
  },
  {
    source: 'eye-extra', page: 'custodies/mine', vps: ['A'], check: 'G6', severity: 'P2', state: 'ready', title: 'The chip «المقبولة (2)» says two accepted custodies; the list under it says there are none',
    detail: 'On "my custodies" the status chips read «الكل (0) · العهد النشطة (0) · قيد الانتظار (0) · المقبولة (2) · المعادة والمنتهية (0)» while the table shows «لا توجد عهد مسجلة باسمك» and the pager «إظهار 0 إلى 0 من 0». The summary and the list disagree (seen in the whole-page screenshot at 1280). The chips on this page are not the filter-chips component the click test knows, so their clicking was not measured.',
    evidence: 'e2e/screenshots/ui-audit/shots/ready/custodies~mine__A.png', numbers: '{"chip_says": 2, "list_rows": 0, "pager_total": 0}',
  },
  {
    source: 'eye-extra', page: 'custodies/tracking', vps: ['A'], check: 'C4', severity: 'P3', state: 'dialog', title: 'In the «حركات العهدة» dialog the four amounts are stacked as full-width cards and the table under them needs scrolling',
    detail: 'The dialog opens about 720 px wide: المبلغ / إجمالي المصروف / إجمالي المرتجع / إجمالي المتبقي are four separate full-width cards (about 100 px each, the icon at one end and the label and value at the other, an empty middle of about 500 px), then the filter row, then the movements table of which the header and two rows are visible at the bottom edge. Seen in the whole-page screenshot of the dialog at 1280.',
    evidence: 'e2e/screenshots/ui-audit/shots/state/custodies~tracking~A__dialog-017.jpg', numbers: '{"cards": 4, "dialog_width_px": 720}',
  },
];
const kept = (current.findings ?? []).filter((f) => f.source !== 'eye-extra');
current.findings = [...kept, ...made];
writeFileSync(file, JSON.stringify(current, null, 2));
console.log(`manual findings: ${current.findings.length} (${made.length} extra, ${kept.length} others)`);
