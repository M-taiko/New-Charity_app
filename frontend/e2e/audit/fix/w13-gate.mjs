// FIX ROUND / W13 — run once (from frontend/): the contrast gate also fails on a decorative token used
// as a text colour in the block styles (the *-fg hues and the semantic --color-* hues: 2.5:1–3.4:1 text).
//   node e2e/audit/fix/w13-gate.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const file = 'scripts/check-contrast.mjs';
let text = readFileSync(file, 'utf8');
if (text.includes('NOT_TEXT')) {
  console.log('already');
  process.exit(0);
}
const anchor = "console.log(rows.join('\\n'));";
if (text.split(anchor).length !== 2) throw new Error('anchor not found once');
const block = `// W13 (round 6): the *-fg hues and the semantic --color-* hues are decorative fills, not text
// colours — a color: that uses one in the block styles is the defect the audit measured.
const BLOCKS = resolve(here, '../src/styles/03-blocks');
const NOT_TEXT = [
  /color:\\\\s*var\\\\(--status-(active|info|warning|danger|neutral)-fg\\\\)/,
  /color:\\\\s*var\\\\(--color-(success|danger|warning|info)\\\\)/,
];
for (const entry of readdirSync(BLOCKS)) {
  if (!entry.endsWith('.scss')) continue;
  const file = join(BLOCKS, entry);
  const scss = readFileSync(file, 'utf8');
  scss.split('\\n').forEach((line, i) => {
    const comment = line.trim().startsWith('//') || line.trim().startsWith('*') || line.trim().startsWith('/*');
    if (comment) return;
    for (const pattern of NOT_TEXT) {
      if (pattern.test(line)) {
        failures.push(\`\${relative(resolve(here, '../..'), file)}:\${i + 1} a decorative token used as a text colour: \${line.trim()}\`);
      }
    }
  });
}

`;
text = text.replace(anchor, block + anchor);
text = text.replace("import { readFileSync } from 'node:fs';", "import { readFileSync, readdirSync } from 'node:fs';");
text = text.replace("import { resolve, dirname } from 'node:path';", "import { join, relative, resolve, dirname } from 'node:path';");
writeFileSync(file, text);
console.log('patched');
