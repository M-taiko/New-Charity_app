import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet, type ActivatedRouteSnapshot } from '@angular/router';
import { fromEvent } from 'rxjs';
import { filter } from 'rxjs';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AuthService } from '@core/auth/auth.service';
import { pendingRequests } from '@core/http/progress-state';
import { ThemeService } from '@core/theme/theme.service';
import { ZadPopoverDirective } from '@core/zad/zad-popover.directive';
import { mountZadUi } from '@core/zad/zad-ui';
import { ToastHostComponent } from '@shared/ui/toast-host/toast-host.component';
import { BroadcastBannerComponent } from '../broadcast-banner/broadcast-banner.component';
import { CrumbsComponent } from '../crumbs/crumbs.component';
import { NavComponent } from '../nav/nav.component';
import { NavStateService } from '../nav/nav-state.service';
import { TopbarComponent } from '../topbar/topbar.component';

/** the route-data flag of the pages that stand without the chrome (login, the error pages) — see app.routes.ts */
const SHELLLESS_DATA_KEY = 'shellless';

/**
 * The Zad UI pattern's shell (plan 19 + D-01): the fixed top bar, the
 * navigation column (full sidebar, slim rails, the overlay drawer, the phone
 * sheet), the dock pill that closes, opens and switches it, and the workspace —
 * the ground-coloured card the page scrolls inside, under a sticky breadcrumb.
 *
 * The shell is mounted once and lives for as long as the app: the pattern's
 * script (ZadUI) is mounted here after the first render, with the top bar in
 * the DOM — it measures the bar — and so a shell torn down on logout and
 * rebuilt on login would leave it pointing at dead nodes. The pages that stand
 * without it (login, the error pages) simply hide the chrome (`data:
 * [shellless]: true` on their routes).
 */
@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    TranslatePipe,
    TopbarComponent,
    NavComponent,
    CrumbsComponent,
    BroadcastBannerComponent,
    ToastHostComponent,
    ZadPopoverDirective,
  ],
  template: `
    <a class="skip-link" href="#main-content">{{ 'a11y.skip_to_content' | translate }}</a>

    <app-topbar />

    <aside class="z-nav-column" [attr.aria-label]="'nav.main_aria' | translate">
      <div class="z-nav-menu">
        <div class="z-nav-scroll" data-zad-nav-slot="z-nav-static"><app-nav /></div>
      </div>
      <div class="z-nav-menu" data-zad-nav-slot="rail"><app-nav variant="rail" /></div>
    </aside>

    <!-- the rail's flyout: the pattern's script fills its panel from the module rested on -->
    <div class="z-nav-flyout" role="menu">
      <div class="z-nav-flyout-header"><i class="pi pi-folder z-nav-icon" aria-hidden="true"></i><span></span></div>
      <div class="z-nav-flyout-body"><div class="z-nav-panel"></div></div>
    </div>

    <div class="z-nav-drawer z-nav-menu">
      <div class="z-nav-drawer-header">
        <div class="z-nav-drawer-brand">
          <span class="z-logo">
            <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
              <rect x="4" y="4" width="56" height="56" fill="none" stroke="currentColor" stroke-width="3" />
              <text
                x="32"
                y="42"
                text-anchor="middle"
                font-family="Georgia, serif"
                font-size="26"
                font-weight="700"
                fill="currentColor"
              >
                NS
              </text>
            </svg>
          </span>
          <span class="z-nav-drawer-tenant">{{ orgName() }}</span>
        </div>
        <button
          type="button"
          class="z-btn z-btn-text z-btn-rounded z-btn-icon-only"
          data-zad-drawer-close
          [attr.aria-label]="'nav.close_menu' | translate"
        >
          <i class="pi pi-times" aria-hidden="true"></i>
        </button>
      </div>
      <div class="z-nav-drawer-body z-nav-scroll" data-zad-nav-slot="z-nav-drawer-body">
        <app-nav />
      </div>
    </div>

    <div class="z-nav-drawer z-nav-sheet z-nav-menu">
      <div class="z-nav-drawer-header">
        <div class="z-nav-drawer-brand">
          <span class="z-logo">
            <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
              <rect x="4" y="4" width="56" height="56" fill="none" stroke="currentColor" stroke-width="3" />
              <text
                x="32"
                y="42"
                text-anchor="middle"
                font-family="Georgia, serif"
                font-size="26"
                font-weight="700"
                fill="currentColor"
              >
                NS
              </text>
            </svg>
          </span>
          <span class="z-nav-drawer-tenant">{{ orgName() }}</span>
        </div>
        <button
          type="button"
          class="z-btn z-btn-text z-btn-rounded z-btn-icon-only"
          data-zad-sheet-close
          [attr.aria-label]="'nav.close_menu' | translate"
        >
          <i class="pi pi-times" aria-hidden="true"></i>
        </button>
      </div>
      <div class="z-nav-drawer-body z-nav-scroll" data-zad-nav-slot="z-nav-sheet-body">
        <app-nav />
      </div>
    </div>
    <div class="z-overlay-mask"></div>
    <div class="z-sheet-mask"></div>
    <div class="z-nav-edge"></div>

    <div class="z-dock">
      <button type="button" class="z-dock-arrow" data-zad-dock-toggle [attr.aria-label]="'nav.dock_toggle' | translate">
        <i class="pi pi-angle-double-left" aria-hidden="true"></i>
      </button>
      <button
        type="button"
        data-zad-popover="dock-menu"
        data-zad-autofocus="false"
        [attr.aria-label]="'nav.sidebar_layout' | translate"
        [attr.aria-expanded]="false"
      >
        <i class="pi pi-sliders-h" aria-hidden="true"></i>
      </button>
    </div>

    <div class="z-dock-menu z-popover" id="dock-menu" role="menu" [attr.aria-label]="'nav.sidebar_layout' | translate" appZadPopover>
      <h3>{{ 'nav.sidebar_layout' | translate }}</h3>
      <button type="button" class="z-dock-option" role="menuitemradio" data-zad-mode="static">
        <span class="z-dock-thumb" data-zad-mode="static"></span>
        <span class="z-dock-option-label">{{ 'nav.mode_static' | translate }}</span>
        <i class="pi pi-check z-dock-check" aria-hidden="true"></i>
      </button>
      <button type="button" class="z-dock-option" role="menuitemradio" data-zad-mode="slim-plus">
        <span class="z-dock-thumb" data-zad-mode="slim-plus"></span>
        <span class="z-dock-option-label">{{ 'nav.mode_slim_plus' | translate }}</span>
        <i class="pi pi-check z-dock-check" aria-hidden="true"></i>
      </button>
      <button type="button" class="z-dock-option" role="menuitemradio" data-zad-mode="slim">
        <span class="z-dock-thumb" data-zad-mode="slim"></span>
        <span class="z-dock-option-label">{{ 'nav.mode_slim' | translate }}</span>
        <i class="pi pi-check z-dock-check" aria-hidden="true"></i>
      </button>
      <button type="button" class="z-dock-option" role="menuitemradio" data-zad-mode="overlay">
        <span class="z-dock-thumb" data-zad-mode="overlay"></span>
        <span class="z-dock-option-label">{{ 'nav.mode_overlay' | translate }}</span>
        <i class="pi pi-check z-dock-check" aria-hidden="true"></i>
      </button>
    </div>

    <main class="z-content" id="main-content" tabindex="-1">
      <div class="z-workspace">
        <div class="z-workspace-inner">
          @if (!shellless()) {
            <app-crumbs />
            <app-broadcast-banner />
          }
          <!-- the layout's content slot is a .z-page: the pattern's page rhythm comes from it -->
          <section [class.z-page]="!shellless()"><router-outlet /></section>
        </div>
      </div>
    </main>

    <!-- X-06: field agents record expenses on phones — a labelled
         floating button (icon + "تسجيل مصروف"), PHONES ONLY; not on the
         expense pages, which carry their own -->
    @if (canQuickExpense() && !onExpenses()) {
      <a class="agent-fab" routerLink="/expenses/new">
        <i class="pi pi-plus" aria-hidden="true"></i>
        <span>{{ 'dashboard.agent.quick_expense' | translate }}</span>
      </a>
    }

    <!-- UX-6.1: slim global progress line while any API call is in flight -->
    <div
      class="app-progress"
      role="progressbar"
      [attr.aria-label]="'common.loading' | translate"
      [class.app-progress--active]="pending() > 0"
    ></div>

    <!-- the one toast host for the whole app -->
    <app-toast-host />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  private router = inject(Router);
  private auth = inject(AuthService);
  private translate = inject(TranslateService);
  private nav = inject(NavStateService);

  /** X-06: the quick-expense FAB shows for spenders (agents) on phones */
  readonly canQuickExpense = computed(() => this.auth.can('may_spend'));

  /** the page on screen is one of the expenses' — the list, the form, a record */
  readonly onExpenses = signal(this.readOnExpenses());

  /** UX-6.1 */
  readonly pending = pendingRequests;

  /** the page on screen stands without the chrome (login, the error pages) */
  readonly shellless = signal(this.readShellless());

  constructor() {
    // the pattern's behaviour, mounted once the shell's markup is in the DOM;
    // the page on screen is then marked in the menu, and again after every
    // navigation and every rebuild of the menu (once its rows are drawn)
    afterNextRender(() => {
      mountZadUi();
      this.nav.activateInShell();
    });
    afterRenderEffect(() => {
      this.nav.marked();
      untracked(() => {
        this.nav.activateInShell();
      });
    });

    // the top bar's own toggle reports through the root — ThemeService stays the source of truth
    const theme = inject(ThemeService);
    fromEvent<CustomEvent<{ dark: boolean }>>(document.body, 'zad:theme')
      .pipe(takeUntilDestroyed())
      .subscribe((event) => {
        theme.set(event.detail.dark ? 'dark' : 'light');
      });

    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.shellless.set(this.readShellless());
        this.onExpenses.set(this.readOnExpenses());
      });

    effect(() => {
      document.body.classList.toggle('zad-shellless', this.shellless());
    });
  }

  private readOnExpenses(): boolean {
    return /^\/expenses(?:[/?#]|$)/.test(this.router.url);
  }

  /** the page on screen carries `data.shellless` somewhere along its route tree */
  private readShellless(): boolean {
    let route: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    while (route) {
      if (route.data[SHELLLESS_DATA_KEY] === true) {
        return true;
      }
      route = route.firstChild;
    }
    return false;
  }

  readonly orgName = computed(() => {
    const name = this.auth.me()?.organization.name ?? '';
    return name !== '' ? name : this.translate.instant('common.org_name');
  });
}
