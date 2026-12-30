import { ICON_MAP } from './icon-map';

/**
 * The class list of an icon — the only way to write a PrimeIcons glyph.
 *
 * `name` is a semantic key of ICON_MAP (`custody`, `success`, `myExpense`) or a
 * PrimeIcons glyph written straight (`angle-down`, `star-fill`). A key maps to
 * its glyph; anything else passes through, so every `pi pi-…` in the app is
 * built through here and check-icons can vouch for it.
 */
export function iconClass(name: string): string {
  const glyphs: Readonly<Record<string, string>> = ICON_MAP;
  return `pi pi-${glyphs[name] ?? name}`;
}
