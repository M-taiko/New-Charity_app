/**
 * The Zad UI pattern's shell behaviour: `ZadUI`, the global its frozen script
 * installs (src/assets/zad/js/zad-ui.js, typed by the d.ts beside it). It is
 * event-delegated on the `.zad` root — <body> — so it survives every re-render,
 * and it is mounted ONCE, after the shell's markup is in the DOM (the shell
 * component does it).
 *
 * The state it owns lives on the root and is data-attribute driven: the theme
 * (`zad-dark`), the nav mode (`data-zad-nav`), the coloured sidebar
 * (`zad-nav-primary`), the open drawer and the mobile sheet, the open-page tabs
 * (`zad-tabs`) and the accordion. ThemeService is this app's source of truth for
 * the theme and keeps the pattern's key in step.
 *
 * The sidebar has ONE mode here (full, in the brand's colour): the app offers no
 * switch for the pattern's others, so a choice kept from when it did is dropped
 * before the script restores it — nothing on screen could undo it.
 */

/** where the script keeps the sidebar's mode and colour */
const SIDEBAR_CHOICE_KEYS = ['zad-nav', 'zad-nav-docked', 'zad-nav-theme'] as const;

/** the mounted instance, on the `.zad` root */
export function zadUi(): ZadMountedApi | undefined {
  return document.body.ZadUI;
}

/**
 * Mount the pattern on <body>. Safe to call again: the script remembers its
 * root, so a second call does nothing and no listener is registered twice.
 */
export function mountZadUi(): ZadMountedApi | undefined {
  try {
    for (const key of SIDEBAR_CHOICE_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // storage is blocked: the script reads nothing from it either
  }
  return window.ZadUI?.mount(document.body);
}
