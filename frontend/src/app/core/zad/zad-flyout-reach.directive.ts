import { Directive, ElementRef, inject, OnDestroy } from '@angular/core';

/** the pattern opens a flyout 120ms after its item is rested on; this looks once it is open */
const OPEN_DELAY_MS = 120;
const RECHECK_AFTER_MS = OPEN_DELAY_MS + 60;

/**
 * Keeps the rail's flyout open while the pointer is on the item that opened it.
 *
 * The pattern's script closes an open flyout 250ms after the pointer leaves the
 * span between it and the item that opened it — and that span is measured from
 * the item that opened it *before*. Resting on another rail item outside that
 * span starts the close timer; the new flyout is placed 120ms later, but nothing
 * cancels the timer, so a pointer that has come to rest on the item sees its
 * flyout open and shut a moment later. The script is frozen, so this asks it to
 * measure again once the new flyout is up: one more pointer position, the one
 * the pointer already has, re-read against the flyout now on screen.
 *
 *   <div class="z-nav-rail-list" appZadFlyoutReach>
 */
@Directive({
  selector: '[appZadFlyoutReach]',
  host: { '(mouseover)': 'onMouseover($event)' },
})
export class ZadFlyoutReachDirective implements OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private recheck: ReturnType<typeof setTimeout> | null = null;

  ngOnDestroy(): void {
    this.clear();
  }

  onMouseover(event: MouseEvent): void {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const item = target.closest('.z-nav-rail-item[data-zad-flyout]');
    if (!item || !this.host.nativeElement.contains(item)) {
      return;
    }
    this.clear();
    const { clientX, clientY } = event;
    this.recheck = setTimeout(() => {
      this.recheck = null;
      if (item.classList.contains('is-open')) {
        document.body.dispatchEvent(new MouseEvent('mousemove', { clientX, clientY, bubbles: true }));
      }
    }, RECHECK_AFTER_MS);
  }

  private clear(): void {
    if (this.recheck !== null) {
      clearTimeout(this.recheck);
      this.recheck = null;
    }
  }
}
