import { Directive, ElementRef, OnDestroy, OnInit, inject, output } from '@angular/core';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The keyboard behaviour of a header popover — the notification panel, the
 * user menu. The focus moves into the panel as it opens, Tab stays inside it,
 * Escape closes it, and when the panel leaves the focus goes back to the
 * control that opened it. A popover with a backdrop is modal for as long as it
 * is open; this is what makes it so for the keyboard too.
 *
 *   <div class="… popover-panel" role="dialog" tabindex="-1" appPopoverFocus (closed)="close()">
 */
@Directive({
  selector: '[appPopoverFocus]',
  host: { '(keydown)': 'onKeydown($event)' },
})
export class PopoverFocusDirective implements OnInit, OnDestroy {
  /** Escape — the panel's owner closes it */
  readonly closed = output();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** what had the focus when the panel opened — the bell, the user chip */
  private opener: HTMLElement | null = null;

  ngOnInit(): void {
    this.opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // one beat later: the panel is in the DOM, its first control can take the focus
    queueMicrotask(() => {
      if (!this.host.nativeElement.contains(document.activeElement)) {
        (this.focusables()[0] ?? this.host.nativeElement).focus({ preventScroll: true });
      }
    });
  }

  /** the panel is gone: the opener gets the focus back — unless the user already put it elsewhere */
  ngOnDestroy(): void {
    const opener = this.opener;
    this.opener = null;
    const current = document.activeElement;
    const focusWasInside = current === document.body || this.host.nativeElement.contains(current);
    if (opener?.isConnected && focusWasInside) {
      opener.focus({ preventScroll: true });
    }
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.closed.emit();
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }
    const focusables = this.focusables();
    if (focusables.length === 0) {
      event.preventDefault();
      this.host.nativeElement.focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    const atStart = active === first || active === this.host.nativeElement;
    if (event.shiftKey && atStart) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /** the panel's controls in tab order — only the ones on screen */
  private focusables(): HTMLElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
  }
}
