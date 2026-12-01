// FIX ROUND / W13 — run once (from frontend/): the sixteen remaining `color:` declarations that read a
// decorative token become their AA text twins — stamps, toast icons, the insight deltas, the row-action
// hovers (the plan's own row for data-table.scss:201–221), the login error text and the tile circle.
//   node e2e/audit/fix/w13-text-twins.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const SWAPS = [
  ['color: var(--color-success);', 'color: var(--status-active-text);'],
  ['color: var(--color-danger);', 'color: var(--status-danger-text);'],
  ['color: var(--color-warning);', 'color: var(--status-warning-text);'],
  ['color: var(--color-info);', 'color: var(--status-info-text);'],
  ['color: var(--status-active-fg);', 'color: var(--status-active-text);'],
  ['color: var(--status-danger-fg);', 'color: var(--status-danger-text);'],
  ['color: var(--status-warning-fg);', 'color: var(--status-warning-text);'],
  ['color: var(--status-info-fg);', 'color: var(--status-info-text);'],
  ['color: var(--status-neutral-fg);', 'color: var(--status-neutral-text);'],
];
const FILES = [
  'src/styles/03-blocks/dashboard-bento.scss',
  'src/styles/03-blocks/data-table.scss',
  'src/styles/03-blocks/login.scss',
  'src/styles/03-blocks/stamp.scss',
  'src/styles/03-blocks/stat-tile.scss',
  'src/styles/03-blocks/toast-host.scss',
];
for (const file of FILES) {
  let text = readFileSync(file, 'utf8');
  let count = 0;
  for (const [from, to] of SWAPS) {
    // only a text-colour declaration, not a border or a background
    const hits = text.split(`\n${from}`).length - 1;
    count += hits;
    text = text.split(`\n${from}`).join(`\n${to}`);
  }
  if (count > 0) writeFileSync(file, text);
  console.log(count, file);
}
