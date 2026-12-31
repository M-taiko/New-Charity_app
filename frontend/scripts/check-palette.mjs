// check-palette (plan 10.1.6 / RD-1.2): the built CSS may only contain the
// Stitch "Naguib Selim Foundation" palette (light + dark), black-with-alpha
// (shadows/scrim), transparent and currentColor. Catches accidental greys and
// blends. Any new color must land in _tokens.scss FIRST, then here.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

const PALETTE = new Set([
  // ── Beige & gold / espresso & gold (Stitch "لوحة ألوان نجيب سليم" → _tokens.scss):
  //    surfaces, text, the primary, the gold line, both ramps and the shell ──
  '#2d1600', '#633f19', '#50453b', '#7e562e', '#d4c3b7', '#fff8f5', '#e9e2d4', '#f6ece6',
  '#17130f', '#1f1b17', '#231f1b', '#2e2925', '#6b5d52', '#fcf2eb', '#c4b2a5', '#9d8e83',
  '#6f6358', '#1a1611', '#110d0a', '#e2d3bd', '#8f6a42', '#281900', '#1f1300', '#140b00',
  '#dfd6c5', '#dbd4c7', '#cdc6ba', '#caa662', '#f0e6e0', '#4f3113', '#82756a', '#393430',
  '#eae1db', '#f1bc8c', '#492904', '#f7cda6', '#e6dcd5', '#e2d8d2', '#dccdc2', '#fff1e4',
  '#ffe4cc', '#ffd0a6', '#e0a874', '#312d28', '#3f3a36', '#201c19', '#2f2b27',
  // ── Light palette (Stitch 1.md → _tokens.scss + Appendix B) ──
  '#f8fafc', '#e2e8f0', '#f1f5f9', '#ffffff', '#fff',
  '#e11d48', '#10b981', '#f59e0b', '#d97706', '#3b82f6',
  '#ecfdf5', '#eff6ff', '#fffbeb', '#fff1f2',
  '#f43f5e', '#ef4444',
  // status pill / soft-button TEXT foregrounds (B-03 — AA on the tints)
  '#047857', '#b45309', '#be123c', '#1d4ed8',
  // ── Chart palette (light) ──
  '#2563eb', '#15803d', '#dc2626', '#cbd5e1',
  // ── Tinted summary-card borders (light) ──
  '#bfdbfe', '#fecdd3', '#a7f3d0', '#fde68a',
  // ── Dark palette (RD-1.1 dark table) ──
  '#34d399', '#fb7185', '#fbbf24', '#60a5fa',
  '#4ade80', '#f87171', '#93c5fd',
  // ── PrimeNG preset semantic scale steps (brand-preset.ts) ──
  '#d1fae5', '#6ee7b7', '#0b8a61', '#087a54', '#064e3b',
  '#ffe4e6', '#fda4af', '#be123c', '#9f1239', '#4c0519',
  '#fef3c7', '#fcd34d', '#b45309', '#92400e', '#451a03',
  '#dbeafe', '#1d4ed8', '#172554',
  // ── Module accent set (light + dark variants) ──
  '#0e7168', '#6d4fc1', '#9c4a1f', '#4848a0',
  '#5ec6ba', '#e0a43c', '#a68fec', '#d98e5f', '#9090e8',
  // ── Sidebar icon accents (_tokens.scss): the rows without a module of the
  //    eight — gold home, sky transfers, fuchsia directions, slate admin — and
  //    the 400-level solid tiles. The rest of the tiles reuse palette colours.
  '#0284c7', '#38bdf8', '#a21caf', '#e879f9', '#475569', '#94a3b8', '#fb923c',
  // ── Zad ramps and shell tints (_tokens.scss): the neutral and brand ramps the
  //    pattern's --z-* steps are re-pointed at (styles/05-zad/_remap.scss), the
  //    resolved shell tints, and the channel steps beside them
  '#efefef', '#e0dfdf',
]);

// The Zad UI pattern (src/styles/zad/, a frozen copy) ships its own ramps; what
// it declares is allowed with it. The tokens this app paints from are re-pointed
// at the palette above (styles/05-zad/_remap.scss) — the rest is never read.
for (const file of cssFiles(resolve(root, 'src', 'styles', 'zad'))) {
  const source = readFileSync(file, 'utf8').toLowerCase();
  for (const match of source.matchAll(/#[0-9a-f]{3,8}\b/g)) {
    PALETTE.add(match[0]);
  }
  // …and its rgb()/rgba() literals, which the minifier rewrites as 6- or 8-digit hex
  for (const [, r, g, b, alpha] of source.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)/g)) {
    const toHex = (value) => Math.round(Number(value)).toString(16).padStart(2, '0');
    const rgb = `${toHex(r)}${toHex(g)}${toHex(b)}`;
    PALETTE.add(`#${rgb}`);
    if (alpha !== undefined) {
      PALETTE.add(`#${rgb}${toHex(Number.parseFloat(alpha) * 255)}`);
    }
  }
}

/** black with an optional alpha channel — shadows and modal scrims only */
function isShadowBlack(color) {
  return /^#0{3}(?:[0-9a-f]{1})?$|^#000000(?:[0-9a-f]{2})?$/.test(color);
}

function* cssFiles(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      yield* cssFiles(full);
    } else if (entry.endsWith('.css')) {
      yield full;
    }
  }
}

const offenders = new Map();
const dist = resolve(root, 'dist');
try {
  for (const file of cssFiles(dist)) {
    const css = readFileSync(file, 'utf8').toLowerCase();
    for (const match of css.matchAll(/#[0-9a-f]{3,8}\b/g)) {
      const color = match[0];
      if (!PALETTE.has(color) && !isShadowBlack(color)) {
        offenders.set(color, (offenders.get(color) ?? 0) + 1);
      }
    }
  }
} catch {
  console.warn('check-palette: dist/ not built yet — skipping');
  process.exit(0);
}

if (offenders.size > 0) {
  console.error('check-palette: colors outside the eight brand colors found:');
  for (const [color, count] of offenders) {
    console.error(`  ${color} x${count}`);
  }
  process.exit(1);
}
console.log('check-palette: OK');
