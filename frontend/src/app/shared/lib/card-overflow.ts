import { effect, ElementRef, inject, type Signal } from '@angular/core';

/**
 * A table's card clips what it holds (its corners, the scrolling table). A panel of its toolbar
 * reaches past a short table — an empty one is lower than its own filters — so the card stops
 * clipping while the panel is open. Call it from the constructor of the component in the toolbar.
 */
export function letCardOverflow(open: Signal<boolean>): void {
  const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  effect((onCleanup) => {
    if (!open()) {
      return;
    }
    const card = host.closest('.ledger-table');
    card?.classList.add('ledger-table--panel-open');
    onCleanup(() => { card?.classList.remove('ledger-table--panel-open'); });
  });
}
