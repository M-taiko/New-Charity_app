import type { PrimeNG } from 'primeng/config';

/** what PrimeNG keeps under its `aria` key */
type AriaStrings = Readonly<Record<string, string>>;

/** the `primeng` object of the translation file, as PrimeNG's `Translation` keys */
export type PrimeNgStrings = { readonly aria?: AriaStrings } & Readonly<Record<string, unknown>>;

/**
 * W10 (round 6): PrimeNG's own words in Arabic. `providePrimeNG()` carried no `translation`, so every
 * string PrimeNG renders itself came out in English — the pager's labels and "Rows per page", the date
 * picker's «Choose Date» and its weekday and month names, «No results found», «dropdown trigger».
 *
 * The words live in `ar.json` under `primeng` (the keys of PrimeNG's `Translation`) and are handed over
 * once the Arabic translations have loaded. PrimeNG merges a translation one level deep: `aria` is
 * merged here key by key, so the built-in keys the translation file does not name stay in place.
 */
export function applyPrimeNgTranslations(strings: PrimeNgStrings, triggerLabel: string, primeNg: PrimeNG): void {
  if (typeof strings !== 'object' || strings === null) {
    return;
  }
  const { aria, ...rest } = strings;
  const builtInAria = primeNg.getTranslation('aria');
  primeNg.setTranslation({
    ...rest,
    aria: { ...(typeof builtInAria === 'object' && builtInAria !== null ? (builtInAria as AriaStrings) : {}), ...(aria ?? {}) },
  });
  // «dropdown trigger» is written into PrimeNG's select template; the pass-through replaces it
  primeNg.pt.set({ ...(primeNg.pt() ?? {}), select: { dropdown: { 'aria-label': triggerLabel } } });
}
