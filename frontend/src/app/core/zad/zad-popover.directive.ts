import { Directive, ElementRef, inject, output, type OnDestroy } from '@angular/core';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The keyboard side of a pattern popover. ZadUI opens and closes a `.z-popover`
 * by toggling its `is-open` class — from a `data-zad-popover` trigger, an
 * outside click or Escape — and leaves the focus where it was. This watches that
 * class: the focus moves into the panel as it opens, Tab stays inside it,
 * Escape closes it (ZadUI's own handling; nothing to do here), and when it
 * closes the focus goes back to the control that opened it.
 *
 *   <div class="z-popover z-popover--bar" id="account" appZadPopover (closed)="reset()">
 */
@Directive({
  selector: '[appZadPopover]',
  host: { '(keydown)': 'onKeydown($event)' },
})
export class ZadPopoverDirective implements OnDestroy {
  /** the panel just opened — by its trigger, a shortcut or `ZadUI.popover(id, true)` */
  readonly opened = output();

  /** the panel just closed — by Escape, an outside click, a chosen item or `ZadUI.popover(id, false)` */
  readonly closed = output();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly observer = new MutationObserver(() => {
    this.sync();
  });

  private isOpen = false;

  /** where the focus goes back to — the bell, the account button, or what had it before a shortcut */
  private opener: HTMLElement | null = null;

  constructor() {
    this.observer.observe(this.host.nativeElement, { attributes: true, attributeFilter: ['class'] });
  }

  ngOnDestroy(): void {
    this.observer.disconnect();
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Tab') {
      return;
    }
    const focusables = this.focusables();
    if (focusables.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === this.host.nativeElement)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private sync(): void {
    const open = this.host.nativeElement.classList.contains('is-open');
    if (open === this.isOpen) {
      return;
    }
    this.isOpen = open;
    if (open) {
      this.opened.emit();
      // the control that opens the panel is where the focus goes back to; a panel with
      // no control of its own (the palette's shortcut) returns it to where the user was
      this.opener = this.trigger() ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      // one beat later: the panel is on screen, its first control can take the focus
      queueMicrotask(() => {
        if (!this.host.nativeElement.contains(document.activeElement)) {
          (this.focusables()[0] ?? this.host.nativeElement).focus({ preventScroll: true });
        }
      });
      return;
    }
    this.closed.emit();
    const opener = this.opener;
    this.opener = null;
    const current = document.activeElement;
    const focusWasInside = current === document.body || this.host.nativeElement.contains(current);
    if (opener?.isConnected && focusWasInside) {
      opener.focus({ preventScroll: true });
    }
  }

  private trigger(): HTMLElement | null {
    const id = this.host.nativeElement.id;
    return id ? (document.querySelector<HTMLElement>(`[data-zad-popover="${id}"]`) ?? null) : null;
  }

  /** the panel's controls in tab order — only the ones on screen */
  private focusables(): HTMLElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => el.getClientRects().length > 0,
    );
  }
}
