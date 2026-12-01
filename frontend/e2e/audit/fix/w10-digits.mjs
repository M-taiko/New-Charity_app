// FIX ROUND / W10 — run once (from frontend/): every p-inputnumber gets `[locale]="'en-US'"` and the two
// paginations `[paginatorLocale]="'en-US'"`, so the digits PrimeNG prints are Western like every app pipe
// (an Arabic machine's browser would otherwise give Arabic-Indic digits in these controls only).
//   node e2e/audit/fix/w10-digits.mjs
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const walk = (dir) => readdirSync(dir).flatMap((entry) => {
  const full = join(dir, entry);
  if (statSync(full).isDirectory()) return walk(full);
  return entry.endsWith('.ts') ? [full] : [];
});

/** the end of the tag that starts at `from` (a `>` outside quotes), or -1 */
const tagEnd = (text, from) => {
  let quote = '';
  for (let i = from; i < text.length; i++) {
    const ch = text[i];
    if (quote !== '') {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
    } else if (ch === '>') {
      return i;
    }
  }
  return -1;
};

/** add `attribute` to every `<${tag}` in the file whose tag does not carry it yet */
const addToTag = (text, tag, attribute, probe) => {
  let count = 0;
  let index = text.indexOf(`<${tag}`);
  while (index !== -1) {
    // a backtick opens the component's template; from there quotes are template quotes
    const start = index;
    let quote = '';
    let end = -1;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (quote === '' && (ch === '"' || ch === "'")) quote = ch;
      else if (quote !== '' && ch === quote) quote = '';
      else if (quote === '' && ch === '>') { end = i; break; }
    }
    if (end === -1) throw new Error(`tag not closed at ${start}`);
    const element = text.slice(start, end + 1);
    if (!element.includes(probe)) {
      text = `${text.slice(0, start + tag.length + 1)} ${attribute}${text.slice(start + tag.length + 1)}`;
      count += 1;
      end += attribute.length + 1;
    }
    index = text.indexOf(`<${tag}`, end);
  }
  return { text, count };
};

let total = 0;
for (const file of walk('src/app')) {
  let text = readFileSync(file, 'utf8');
  const before = text;
  const numbers = addToTag(text, 'p-inputnumber', `[locale]="'en-US'"`, '[locale]');
  text = numbers.text;
  total += numbers.count;
  let said = numbers.count;
  if (text.includes('<p-paginator')) {
    const paginators = addToTag(text, 'p-paginator', `[paginatorLocale]="'en-US'"`, 'paginatorLocale');
    text = paginators.text;
    total += paginators.count;
    said += paginators.count;
  }
  if (text !== before) {
    writeFileSync(file, text);
    console.log(said, file.replaceAll('\\', '/'));
  }
}
console.log(`${total} control(s) carry the Western locale now`);
