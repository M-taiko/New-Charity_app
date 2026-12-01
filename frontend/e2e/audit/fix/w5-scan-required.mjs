// FIX ROUND / W5 — static scan: a field marked required whose control carries no `required` validator.
// Such a control is "valid" while empty, so a submit check that looks at invalid controls lets it through —
// and the page's handler then returns without a word (the silent dialogs of F-004's family).
//   node e2e/audit/fix/w5-scan-required.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.argv[2] ?? 'src/app';
const walk = (dir) => readdirSync(dir).flatMap((entry) => {
  const full = join(dir, entry);
  if (statSync(full).isDirectory()) return walk(full);
  return entry.endsWith('.ts') ? [full] : [];
});

const rows = [];
let fields = 0;
for (const file of walk(root)) {
  const text = readFileSync(file, 'utf8');
  for (const match of text.matchAll(/<app-field\b([^>]*)>([\s\S]*?)<\/app-field>/g)) {
    const attrs = match[1];
    const marked = /\[required\]="true"|(?<![\w\]])required(?![\w=])/.test(attrs);
    if (!marked) continue;
    fields += 1;
    const control = /<(input|textarea|p-select|p-multiselect|p-inputnumber|p-datepicker|p-checkbox|app-[a-z-]+)\b([^>]*)?>/.exec(match[2]);
    if (control === null) continue;
    const controlAttrs = control[2] ?? '';
    if (/(?<![\w\]])required(?![\w=])|\[required\]=/.test(controlAttrs)) continue;
    rows.push(`${relative(root, file).replaceAll('\\', '/')}: field "${/controlId="([^"]+)"/.exec(attrs)?.[1] ?? '?'}" (${control[1]}) — the wrapper says required, the control has no validator`);
  }
}
console.log(rows.join('\n'));
console.log(`${rows.length} marked-required field(s) without a validator on the control, of ${fields} marked-required fields`);
process.exit(rows.length > 0 && process.argv.includes('--fail') ? 1 : 0);
