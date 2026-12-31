import type { MenuItem } from 'primeng/api';

/**
 * Do two PrimeNG menu models describe the same menu?
 *
 * A page builds a row's menu in its template (`[actions]="actionsFor(row)"`,
 * `[model]="rowMenu(row)"`), which runs on EVERY change detection and hands
 * over a fresh array of fresh objects each time. PrimeNG rebuilds the menu
 * whenever the model's identity changes, and the hover on an item is itself a
 * change-detection cycle: the item under the pointer was replaced before a
 * hover or a click could land — an open menu that drew fine and did nothing.
 *
 * The shared menu components compare their model with this function (a
 * `computed`'s `equal`), so an equal-but-fresh model is not a change. Handlers
 * are compared by presence only: a page re-creates them with the same
 * behaviour on every cycle, and the kept items still call the page's code.
 */
export function sameMenuItems(a: readonly MenuItem[] | null | undefined, b: readonly MenuItem[] | null | undefined): boolean {
  if (a === b) {
    return true;
  }
  if (!a || !b || a.length !== b.length) {
    return false;
  }
  return a.every((item, index) => sameMenuItem(item, b[index]));
}

function sameMenuItem(a: MenuItem, b: MenuItem): boolean {
  return (
    a.id === b.id &&
    a.label === b.label &&
    a.icon === b.icon &&
    a.separator === b.separator &&
    a.disabled === b.disabled &&
    a.visible === b.visible &&
    a.styleClass === b.styleClass &&
    a.routerLinkActive === b.routerLinkActive &&
    typeof a.command === typeof b.command &&
    sameRoute(a.routerLink, b.routerLink) &&
    sameRoute(a.url, b.url) &&
    sameMenuItems(a.items, b.items)
  );
}

/** routerLink commands: equal when every command is the same primitive */
function sameRoute(a: unknown, b: unknown): boolean {
  if (a === b) {
    return true;
  }
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
    return false;
  }
  return a.every((command, index) => command === b[index]);
}
