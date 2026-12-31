import { ChangeDetectionStrategy, Component, HostListener, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { InstallService } from '@core/install/install.service';
import { ThemeService } from '@core/theme/theme.service';
import { ShellComponent } from '@layout/shell/shell.component';

/**
 * The root. Its one child is the shell, which wraps the router outlet and is
 * never torn down: the shell (top bar, sidebar) never disappears, and a route
 * change is an INSTANT SPA swap — the new page's content replaces the old one
 * in place (plan 19).
 *
 * <body> is the Zad UI pattern's root element, `zad`: every token, base rule
 * and its script are scoped to it, and `zad-nav-primary` (the coloured shell)
 * is the pattern's default look, and the app's only one. The classes are set here rather than written in
 * index.html on purpose: the script mounts itself on the first `.zad` it finds
 * as it loads, and it must not find a root before the shell's markup exists.
 * The shell mounts it once it has rendered.
 *
 * The previous version re-animated the whole <body> from `opacity: 0` on
 * every navigation and fired a View Transition whose callback did nothing,
 * so it cross-faded to an empty outlet: the page went fully blank and faded
 * back in on every click. Route chunks are now preloaded
 * (`withPreloading(PreloadAllModules)`) and the optional "full motion"
 * cross-fade is the router's own `withViewTransitions()`, which keeps the
 * OLD page on screen until the new route has actually rendered.
 */
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [ShellComponent],
  template: `<app-shell />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  constructor() {
    inject(DOCUMENT).body.classList.add('zad', 'zad-nav-primary');
    // reads the saved theme and paints `zad-dark` on the root with it
    inject(ThemeService);
    // the browser offers the installation once, soon after load — listen from the start
    inject(InstallService);
  }

  /**
   * Nothing in the app is draggable except table column headers (T6-17):
   * kill every native drag (links, images, icons, selected text) at the
   * source. Reordering a table column starts on the header cell, which
   * PrimeNG drives itself and which lives outside this listener's concern.
   */
  @HostListener('document:dragstart', ['$event'])
  onDragStart(event: DragEvent): void {
    const target = event.target as HTMLElement | null;
    if (!target) {
      return;
    }
    if (target.closest('th[pReorderableColumn]')) {
      return; // the one allowed drag: reordering table columns
    }
    event.preventDefault();
  }
}
