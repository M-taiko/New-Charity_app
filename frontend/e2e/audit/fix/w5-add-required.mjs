// FIX ROUND / W5 — run once: give every control the `required` validator its wrapper already claims.
// 57 fields (almost all in dialog forms) were marked required on the <app-field> wrapper only; the control
// itself stayed "valid" while empty, so nothing could stop the submit and the page's handler returned
// without a word. The scan `w5-scan-required.mjs` lists them.
//   node e2e/audit/fix/w5-add-required.mjs            (from frontend/, run once)
import { readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = 'src/app';
const walk = (dir) => readdirSync(dir).flatMap((entry) => {
  const full = join(dir, entry);
  if (statSync(full).isDirectory()) return walk(full);
  return entry.endsWith('.ts') ? [full] : [];
});
import { readdirSync, statSync } from 'node:fs';

const CONTROL = /<(input|textarea|p-select|p-multiselect|p-inputnumber|p-datepicker|p-checkbox)\b([^>]*)?>/g;
let changed = 0;
for (const file of walk(root)) {
  const text = readFileSync(file, 'utf8');
  /** each replacement: [start of the control tag, end of the control tag (after ">")] */
  const edits = [];
  for (const field of text.matchAll(/<app-field\b([^>]*)>([\s\S]*?)<\/app-field>/g)) {
    const attrs = field[1];
    if (!/\[required\]="true"|(?<![\w\]])required(?![\w=])/.test(attrs)) continue;
    const body = field[2];
    for (const control of body.matchAll(CONTROL)) {
      if (/(?<![\w\]])required(?![\w=])|\[required\]=/.test(control[2] ?? '')) break;
      const start = field.index + field[0].indexOf(body) + control.index;
      const tag = control[0];
      const end = start + tag.length;
      const selfClosing = tag.endsWith('/>');
      edits.push({ start: selfClosing ? end - 2 : end - 1, insert: ' required' });
      break;
    }
  }
  if (edgesFor(edits) === 0) continue;
  let next = text;
  for (const edit of edits.sort((a, b) => b.start - a.start)) {
    next = next.slice(0, edit.start) + edit.insert + next.slice(edit.start);
  }
  writeFileSync(file, next);
  changed += edits.length;
  console.log(`${relative(root, file).replaceAll('\\', '/')}: ${edits.length}`);
}
function edgesFor(edits) { return edits.length; }
console.log(`${changed} control(s) now carry the required validator their wrapper claims`);
