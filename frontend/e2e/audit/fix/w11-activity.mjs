// FIX ROUND / W11 — run once (from frontend/src/app): the activity pages print the event's Arabic name
// instead of its code (`enums.activity_event.*`, read through `enumLabel`), and the table's search knows
// the new namespace.
//   node e2e/audit/fix/w11-activity.mjs
import { readFileSync, writeFileSync } from 'node:fs';

// 1. the dictionary
const dictionary = '../assets/i18n/ar.json';
let json = readFileSync(dictionary, 'utf8');
if (json.includes('"activity_event"')) {
  console.log('dictionary: already');
} else {
  // `purchase_category` is the last namespace of `enums`: its closing brace carries no comma yet
  const anchor = /    "purchase_category": \{\n(?:      "[a-z_]+": "[^"\n]*",?\n)+    \}\n/.exec(json);
  if (anchor === null) throw new Error('purchase_category block not found');
  const block = [
    '    },',
    '    "activity_event": {',
    '      "approved": "موافقة",',
    '      "rejected": "رفض",',
    '      "reviewed": "مراجعة",',
    '      "returned": "إرجاع",',
    '      "created": "إنشاء",',
    '      "updated": "تعديل",',
    '      "deleted": "حذف",',
    '      "assigned": "إسناد",',
    '      "completed": "إتمام",',
    '      "cancelled": "إلغاء",',
    '      "cancel_custody": "إلغاء عهدة",',
    '      "export": "تصدير",',
    '      "logged": "تسجيل",',
    '      "login": "تسجيل دخول"',
    '    }',
    '',
  ].join('\n');
  // the anchor's last line is the closing brace of purchase_category: it is replaced by the block
  const start = anchor.index + anchor[0].length - '    }\n'.length;
  json = json.slice(0, start) + block + json.slice(start + '    }\n'.length);
  JSON.parse(json);
  writeFileSync(dictionary, json);
  console.log('dictionary: activity_event added');
}

// 2. the two activity pages
for (const page of ['features/activity/pages/list/list.component.ts', 'features/activity/pages/mine/mine.component.ts']) {
  let text = readFileSync(page, 'utf8');
  if (!text.includes("appCell=\"event\"")) throw new Error(`${page}: no event cell`);
  text = text.replace(/(<ng-template appCell="event" let-row>)\{\{ row\.event \?\? '—' \}\}/, "$1{{ row.event | enumLabel: 'activity_event' }}");
  if (!text.includes("enumLabel: 'activity_event'")) throw new Error(`${page}: the cell did not change`);
  if (!text.includes('EnumLabelPipe')) {
    text = text.replace(/^(import \{[^}]*\} from '@shared\/[^']*';\n)/m, `$1import { EnumLabelPipe } from '@shared/pipes/enum-label.pipe';\n`);
    text = text.replace(/imports: \[\s*/, 'imports: [EnumLabelPipe, ');
  }
  if (!text.includes('EnumLabelPipe')) throw new Error(`${page}: import not added`);
  writeFileSync(page, text);
  console.log('page', page);
}

// 3. the table's search namespaces
const table = 'shared/ui/data-table/data-table.component.ts';
let text = readFileSync(table, 'utf8');
const namespaces = "  'custody_status', 'transfer_status', 'return_request', 'review_state', 'social_case',";
if (text.includes("'activity_event'")) {
  console.log('table: already');
} else {
  if (!text.includes(namespaces)) throw new Error('namespaces line not found');
  text = text.replace(namespaces, `  'activity_event',\n${namespaces}`);
  writeFileSync(table, text);
  console.log('table: activity_event added to ENUM_NAMESPACES');
}
