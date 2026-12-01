// FIX ROUND / W13 — run once (from frontend/): every *-fg token used as TEXT colour becomes its *-text
// twin (the -fg values are decorative fills; as text they measured 2.5:1–3.4:1). The money and insight
// and stamp values keep their meaning — the darker text twins carry it at AA.
//   node e2e/audit/fix/w13-fg-tokens.mjs
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const files = ['src/styles/03-blocks/stat-tile.scss', 'src/styles/03-blocks/money.scss', 'src/styles/03-blocks/dashboard-bento.scss', 'src/styles/03-blocks/page-states.scss'];
const SWAP = [
  ['var(--status-active-fg)', 'var(--status-active-text)'],
  ['var(--status-warning-fg)', 'var(--status-warning-text)'],
  ['var(--status-danger-fg)', 'var(--status-danger-text)'],
  ['var(--status-info-fg)', 'var(--status-info-text)'],
];
for (const file of files) {
  let text = readFileSync(file, 'utf8');
  let count = 0;
  for (const [from, to] of SWAP) {
    const hits = text.split(from).length - 1;
    count += hits;
    text = text.split(from).join(to);
  }
  if (count > 0) {
    writeFileSync(file, text);
  }
  console.log(count, file);
}

// page-states' login footer and the money pipes' tokens are read from the audit's table; check the others by eye:
// .money--pos/.neg/.info and the login footer are in money.scss / login.scss
for (const extra of ['src/styles/03-blocks/login.scss']) {
  let text = readFileSync(extra, 'utf8');
  const before = text;
  text = text.replace(/color: var\(--palette-light\);\s*\n(\s*)opacity: 0\.7;/, 'color: var(--palette-cream);\n$1opacity: 1;');
  if (text !== before) {
    writeFileSync(extra, text);
    console.log('login footer', extra);
  } else {
    console.log('login footer: no palette-light/0.7 rule found — checking…');
  }
}
