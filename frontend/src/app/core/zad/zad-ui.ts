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
 * The sidebar's modes — full, slim with names, slim, closed — are the script's: the
 * dock pill on its edge switches them and the script remembers the choice. Its colour
 * is the brand's alone: a neutral one kept from before is dropped at the mount, for
 * nothing on screen could undo it.
 */

/** where the script keeps the sidebar's colour */
const SIDEBAR_COLOUR_KEY = 'zad-nav-theme';

/** the sidebar of a user who has not chosen a mode: the narrow one, icons with names under them */
const DEFAULT_NAV_MODE = 'slim-plus';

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
    localStorage.removeItem(SIDEBAR_COLOUR_KEY);
  } catch {
    // storage is blocked: the script reads nothing from it either
  }
  // the script starts from the root's mode, then puts the user's saved one over it
  if (!zadUi()) {
    document.body.setAttribute('data-zad-nav', DEFAULT_NAV_MODE);
  }
  return window.ZadUI?.mount(document.body);
}
