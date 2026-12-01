import { Directive, DoCheck, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Dialog } from 'primeng/dialog';

/**
 * W8 (round 6): the focus comes back after a dialog closes. PrimeNG 20.4 never does that — on hide it
 * removes the container that held the focused element, and the focus drops to `<body>`: for keyboard
 * and screen-reader users the page was "lost" after every dialog.
 *
 * Put on a `p-dialog`: whatever had the focus when the dialog opened gets it back once the overlay is
 * gone (`onHide` fires after the leave animation). When that is no longer on the page — the list was
 * reloaded, the row is gone — the page's main region takes it (`#main-content`, tabindex="-1").
 *
 *   <p-dialog appDialogFocusRestore …>                       — the marker
 *   <p-dialog appDialogFocusRestore [appDialogFocusRestoreTarget]="row" …> — and where the focus must go
 */
@Directive({
  selector: 'p-dialog[appDialogFocusRestore]',
})
export class DialogFocusRestoreDirective implements DoCheck {
  /** where the focus goes back to (a row, a button); null = whatever had it when the dialog opened */
  appDialogFocusRestoreTarget = input<HTMLElement | null>(null);
  /** false = this close must not bring the focus back: a dialog or a page this one opened takes it */
  restoreFocus = input(true);

  private readonly dialog = inject(Dialog);
  /** what had the focus when the dialog opened — read before PrimeNG moves it inside */
  private opener: HTMLElement | null = null;
  private shown = false;

  constructor() {
    this.dialog.onHide.pipe(takeUntilDestroyed()).subscribe(() => {
      // one beat later: the dialog's own DOM is gone, and with it the element the focus was on
      setTimeout(() => {
        this.restore();
      }, 0);
    });
  }

  /**
   * PrimeNG's `visible` is a plain input (no signal to follow). It is read here on every check: the
   * moment it turns true is the same change detection that wrote the binding — before the dialog's
   * own focus call, which PrimeNG defers by a few milliseconds.
   */
  ngDoCheck(): void {
    if (this.dialog.visible) {
      if (!this.shown) {
        this.shown = true;
        this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      }
    } else {
      this.shown = false;
    }
  }

  private restore(): void {
    if (!this.restoreFocus()) {
      return;
    }
    // the user (or a dialog opened from this one) already put the focus somewhere that is still on
    // screen: it stays there
    const current = document.activeElement;
    if (current instanceof HTMLElement && current !== document.body && current.getClientRects().length > 0 && current.closest('.p-dialog') !== null) {
      return;
    }
    const target = this.appDialogFocusRestoreTarget() ?? this.opener;
    if (target?.isConnected) {
      target.focus();
      if (document.activeElement === target) {
        return;
      }
    }
    document.querySelector<HTMLElement>('#main-content')?.focus();
  }
}
