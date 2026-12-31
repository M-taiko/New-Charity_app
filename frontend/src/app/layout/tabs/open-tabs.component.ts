import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { DOCUMENT, LocationStrategy } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { filter, fromEvent } from 'rxjs';
import { AuthService } from '@core/auth/auth.service';
import { zadUi } from '@core/zad/zad-ui';

/**
 * The top bar's open-page tabs — a working set, not a history (the Zad UI
 * pattern): a page is kept there only by a Ctrl+click (Cmd+click) on a link of
 * the sidebar; visiting a page records nothing; closing a tab only takes it out
 * of the bar; the set survives a reload. The pattern's script draws the strip
 * (`li > a` + a close button) into this host and keeps it under `zad-tabs`.
 *
 * What only this app can do around it: a tab's link is routed through Angular
 * rather than the browser (and a Ctrl+click on a sidebar link is routed the
 * same way, so the kit — which hears the click next — only keeps the tab); the
 * tab of the page on screen is marked after every navigation; the close
 * buttons are named in the app's language; and the set leaves with the person
 * who kept it.
 */
@Component({
  selector: 'ul[app-open-tabs]',
  standalone: true,
  template: ``,
  /* the pattern's own element: its script fills `.z-topbar .z-tabs` and hides it while empty */
  host: { class: 'z-tabs', '[attr.aria-label]': 'label' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OpenTabsComponent {
  private router = inject(Router);
  private document = inject(DOCUMENT);
  private location = inject(LocationStrategy);
  private auth = inject(AuthService);
  private translate = inject(TranslateService);
  private host = inject<ElementRef<HTMLUListElement>>(ElementRef);

  /** the strip's name for assistive technology */
  readonly label = this.translate.instant('nav.open_pages');

  /** the path of the page on screen — the tab marked current */
  private readonly current = signal('');

  private signedIn = false;

  constructor() {
    // heard before the pattern's own capture-phase listener on <body>
    fromEvent<MouseEvent>(this.document, 'click', { capture: true })
      .pipe(takeUntilDestroyed())
      .subscribe((event) => {
        this.route(event);
      });

    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        this.current.set(event.urlAfterRedirects.split('#')[0].split('?')[0] ?? '');
      });

    effect(() => {
      this.current();
      untracked(() => {
        this.markCurrent();
      });
    });

    // the set belongs to the person who kept it: it leaves when they do
    effect(() => {
      const signedIn = this.auth.me() !== null;
      if (this.signedIn && !signedIn) {
        untracked(() => {
          this.clear();
        });
      }
      this.signedIn = signedIn;
    });

    // the script draws the tabs; each is named and marked as it appears
    afterNextRender(() => {
      const drawn = new MutationObserver(() => {
        this.refresh();
      });
      drawn.observe(this.host.nativeElement, { childList: true });
      this.refresh();
    });
  }

  private route(event: MouseEvent): void {
    if (event.button !== 0 || event.shiftKey || event.altKey) {
      return;
    }
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const tab = target.closest('.z-topbar .z-tabs > li > a');
    // a tab opened in a new browser window is the browser's own business
    if (tab && (event.ctrlKey || event.metaKey)) {
      return;
    }
    const kept =
      event.ctrlKey || event.metaKey
        ? target.closest('a.z-nav-link, a.z-nav-root-link, a.z-nav-rail-item:not([data-zad-flyout])')
        : null;
    const link = tab ?? kept;
    const href = link?.getAttribute('href');
    if (!link || !href) {
      return;
    }
    event.preventDefault();
    void this.router.navigateByUrl(this.inside(href));
  }

  /** the router's own address of a link — its `href` carries the app's base (`/app/`) */
  private inside(href: string): string {
    const base = this.location.getBaseHref();
    return base && href.startsWith(base) ? href.slice(base.length - 1) : href;
  }

  /** the tab of the page on screen — or of the record under it (`/custodies/42` is under `/custodies`) — carries `aria-current` */
  private markCurrent(): void {
    const here = this.current();
    if (here === '') {
      return;
    }
    this.host.nativeElement.querySelectorAll<HTMLAnchorElement>('li > a').forEach((tab) => {
      const path = this.inside(tab.getAttribute('href') ?? '');
      const matches = path !== '' && (here === path || here.startsWith(`${path}/`));
      if (matches) {
        tab.setAttribute('aria-current', 'page');
      } else {
        tab.removeAttribute('aria-current');
      }
    });
  }

  /** the pattern names a tab's close button in English: the app's language names it here */
  private refresh(): void {
    this.host.nativeElement.querySelectorAll('li').forEach((item) => {
      const link = item.querySelector<HTMLAnchorElement>(':scope > a');
      const close = item.querySelector<HTMLButtonElement>(':scope > .z-tab-close');
      if (!link || !close) {
        return;
      }
      close.setAttribute(
        'aria-label',
        this.translate.instant('nav.close_tab', { tab: link.textContent?.trim() ?? '' }),
      );
    });
    this.markCurrent();
  }

  private clear(): void {
    const tabs = zadUi()?.tabs;
    if (!tabs) {
      return;
    }
    tabs.list().forEach((tab) => {
      zadUi()?.tabs.close(tab.href);
    });
  }
}
