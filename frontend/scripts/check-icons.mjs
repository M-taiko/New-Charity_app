// check-icons (B-01): every icon a template or a map names must be a glyph of
// the Zad UI pattern's icon set — PrimeIcons, shipped frozen with the pattern
// (src/styles/zad/icons/primeicons.css). A blank icon slot is a silent visual
// bug — this makes it a build failure instead.
//
// Covered usages:
//   - ICON_MAP itself (key → PrimeIcons glyph)
//   - `name="x"` on <app-icon …> in inline templates
//   - `icon: 'x'` object members (action kinds, nav items, stamp shapes,
//     row actions, dashboards)
//   - `iconName: 'x'` / `iconName="x"`
//   - `iconClass('x')` calls and static `pi pi-x` classes written in templates
//
// A name is a semantic key of ICON_MAP or a glyph written straight; either way
// what it resolves to must exist in the font.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

// ── 1. ICON_MAP + the PrimeIcons font ────────────────────────────────────
const mapSource = readFileSync(resolve(root, 'src/app/shared/ui/icon/icon-map.ts'), 'utf8');
const iconMap = new Map();
for (const [, key, value] of mapSource.matchAll(/^\s{2}([A-Za-z0-9_]+):\s*'([a-z0-9-]+)',/gm)) {
  iconMap.set(key, value);
}

const fontSource = readFileSync(resolve(root, 'src/styles/zad/icons/primeicons.css'), 'utf8');
const glyphs = new Set([...fontSource.matchAll(/^\.pi-([a-z0-9-]+)::before/gm)].map((m) => m[1]));

const problems = [];

for (const [key, glyph] of iconMap) {
  if (!glyphs.has(glyph)) {
    problems.push(`ICON_MAP.${key} -> 'pi-${glyph}' is not a PrimeIcons glyph`);
  }
}

/** semantic key or glyph written straight -> the glyph */
function resolveIcon(name) {
  return iconMap.get(name) ?? name;
}

// ── 2. scan src/app/**/*.ts for usages ─────────────────────────────────
function* tsFiles(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      yield* tsFiles(full);
    } else if (entry.endsWith('.ts') && !entry.endsWith('.spec.ts')) {
      yield full;
    }
  }
}

const used = new Map(); // name -> [locations]
function record(name, where) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) {
    return; // dynamic expressions, i18n keys, css… only plain icon ids
  }
  if (!used.has(name)) {
    used.set(name, []);
  }
  used.get(name).push(where);
}

for (const file of tsFiles(resolve(root, 'src/app'))) {
  const source = readFileSync(file, 'utf8');
  const rel = file.slice(root.length + 1);

  // <app-icon name="x" …> (multiline inline templates)
  for (const tag of source.matchAll(/<app-icon\b[^>]*>/gs)) {
    const name = tag[0].match(/\bname="([a-z0-9-]+)"/);
    if (name) {
      record(name[1], `${rel} <app-icon>`);
    }
  }
  // iconName="x" on any element (host bindings of icon inputs)
  for (const m of source.matchAll(/\biconName="([a-z0-9-]+)"/g)) {
    record(m[1], `${rel} iconName=`);
  }
  // icon: 'x' object members (action-kind map, nav items, stamps, rows)
  for (const m of source.matchAll(/\bicon:\s*'([a-z0-9-]+)'/g)) {
    record(m[1], `${rel} icon:`);
  }
  // iconClass('x') — a glyph asked for by name
  for (const m of source.matchAll(/\biconClass\('([a-z0-9-]+)'\)/g)) {
    record(m[1], `${rel} iconClass()`);
  }
  // static `pi pi-x` classes written straight into a template
  for (const m of source.matchAll(/class="[^"]*\bpi pi-([a-z0-9-]+)\b/g)) {
    record(m[1], `${rel} pi pi-`);
  }
}

for (const [name, locations] of used) {
  const glyph = resolveIcon(name);
  if (!glyphs.has(glyph)) {
    const note = iconMap.has(name)
      ? `ICON_MAP key '${name}' -> 'pi-${glyph}' is not a PrimeIcons glyph`
      : `'${name}' resolves to 'pi-${glyph}', which is not a PrimeIcons glyph — add it to ICON_MAP or pick a glyph the font has`;
    problems.push(`${note}\n    used at: ${[...new Set(locations)].slice(0, 5).join(', ')}`);
  }
}

if (problems.length > 0) {
  console.error(`check-icons: ${problems.length} unresolved icon reference(s):`);
  for (const problem of problems) {
    console.error(`  ✗ ${problem}`);
  }
  process.exit(1);
}
console.log(`check-icons: OK (${used.size} used names, ${glyphs.size} PrimeIcons glyphs)`);
