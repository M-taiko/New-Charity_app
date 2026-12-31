import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AuthService } from '@core/auth/auth.service';
import { InstallService } from '@core/install/install.service';
import { MotionService } from '@core/motion/motion.service';
import { ThemeService } from '@core/theme/theme.service';
import { ZadPopoverDirective } from '@core/zad/zad-popover.directive';
import { zadUi } from '@core/zad/zad-ui';
import { AvatarComponent } from '@shared/ui/avatar/avatar.component';

/**
 * The account button of the top bar and its popover (plan 19.1): who is signed
 * in, their profile, their activity, the appearance and motion preferences, and
 * the way out. The popover is the Zad UI pattern's `#account` — opened and
 * closed by its script; `appZadPopover` moves the focus in and back — and it
 * stays open through a toggle: the row itself shows the state.
 */
@Component({
  selector: 'li[app-user-menu]',
  standalone: true,
  imports: [TranslatePipe, RouterLink, AvatarComponent, ZadPopoverDirective],
  template: `
    <button
      type="button"
      class="z-btn-bar z-account"
      data-zad-popover="account"
      data-zad-autofocus="false"
      [attr.aria-haspopup]="'menu'"
      [attr.aria-expanded]="false"
      [attr.title]="allRoles()"
    >
      <!-- W20 (round 6, F-146): no aria-label override — the visible name IS part of
           the accessible name; the menu hint rides along, visually hidden -->
      <span class="u-visually-hidden">{{ 'user.menu' | translate }}</span>
      <!-- R4-07: initials whenever there is no usable photo; the first role
           plus "+N", with every role in the tooltip -->
      <span class="user-chip__avatar">
        <app-avatar [name]="name()" [picture]="pictureUrl()" [size]="28" fallback="initials" [brand]="true" />
      </span>
      <span class="z-account-text">
        <span class="z-account-name">{{ name() }}</span>
        <span class="z-account-tenant">
          {{ firstRole() }}
          @if (moreRolesCount() > 0) {
            <span class="u-bidi">+{{ moreRolesCount() }}</span>
          }
        </span>
      </span>
      <i class="pi pi-angle-down z-chevron" aria-hidden="true"></i>
    </button>

    <div
      class="z-popover z-popover--bar user-menu__panel"
      id="account"
      role="menu"
      [attr.aria-label]="'user.menu' | translate"
      appZadPopover
      (keydown)="onKeydown($event)"
    >
      <!-- who is signed in -->
      <div class="z-popover-head user-menu__head">
        <span class="user-menu__avatar">
          <app-avatar [name]="name()" [picture]="pictureUrl()" [size]="56" fallback="initials" [brand]="true" />
        </span>
        <span class="user-menu__who">
          <span class="user-menu__name">{{ name() }}</span>
          <span class="user-menu__email u-bidi" dir="ltr">{{ email() }}</span>
          <span class="user-menu__roles">{{ allRoles() }}</span>
        </span>
      </div>

      <ul class="z-menu">
        <li>
          <a class="z-menu-item" role="menuitem" routerLink="/profile" (click)="close()">
            <i class="pi pi-user" aria-hidden="true"></i>
            <span>{{ 'nav.profile' | translate }}</span>
          </a>
        </li>
        <li>
          <a class="z-menu-item" role="menuitem" routerLink="/activity/mine" (click)="close()">
            <i class="pi pi-history" aria-hidden="true"></i>
            <span>{{ 'nav.my_activity' | translate }}</span>
          </a>
        </li>
      </ul>

      <!-- the toggles: the menu stays open, the row itself shows the state -->
      <p class="user-menu__label">{{ 'user.preferences' | translate }}</p>
      <ul class="z-menu">
        <li>
          <button type="button" class="z-menu-item" role="menuitem" (click)="theme.toggle()">
            <i class="pi" [class]="theme.theme() === 'dark' ? 'pi pi-sun' : 'pi pi-moon'" aria-hidden="true"></i>
            <span>{{ (theme.theme() === 'dark' ? 'common.light_theme' : 'common.dark_theme') | translate }}</span>
          </button>
        </li>
        <li>
          <button type="button" class="z-menu-item" role="menuitem" (click)="cycleMotion()">
            <i class="pi pi-bolt" aria-hidden="true"></i>
            <span>{{ 'user.motion' | translate }}</span>
            <span class="z-menu-end">{{ motionLabel() }}</span>
          </button>
        </li>
        <!-- only while the browser offers it: not installed yet, and able to install -->
        @if (install.available()) {
          <li>
            <button type="button" class="z-menu-item" role="menuitem" (click)="installApp()">
              <i class="pi pi-download" aria-hidden="true"></i>
              <span>{{ 'user.install' | translate }}</span>
            </button>
          </li>
        }
      </ul>

      <div class="z-menu-sep"></div>
      <ul class="z-menu">
        <li>
          <button type="button" class="z-menu-item z-menu-item-danger" role="menuitem" (click)="logout()">
            <i class="pi pi-sign-out" aria-hidden="true"></i>
            <span>{{ 'auth.logout' | translate }}</span>
          </button>
        </li>
      </ul>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserMenuComponent {
  private auth = inject(AuthService);
  private motion = inject(MotionService);
  private translate = inject(TranslateService);

  /** the theme row reads the current mode in the template */
  readonly theme = inject(ThemeService);
  readonly install = inject(InstallService);

  readonly name = computed(() => this.auth.me()?.name ?? '');
  readonly email = computed(() => this.auth.me()?.email ?? '');

  /** every role, joined for menus and tooltips (RD-2.2 user chip) */
  readonly allRoles = computed(() => (this.auth.me()?.roles ?? []).join(this.translate.instant('common.list_separator')));

  /** R4-07: the role line shows ONE role — all of them were joined and then
   * truncated to "مدير، محاسب، مندوب، باحث اج…" */
  readonly firstRole = computed(() => (this.auth.me()?.roles ?? [])[0] ?? '');

  readonly moreRolesCount = computed(() => Math.max(0, (this.auth.me()?.roles ?? []).length - 1));

  /** profile picture served from the public storage disk (T3-103); null → initials */
  readonly pictureUrl = computed(() => {
    const path = this.auth.me()?.profile_picture;
    return path ? `/storage/${path}` : null;
  });

  /** the motion level as a word ("كاملة" / "مبسطة" / "معطلة") — the row's value */
  readonly motionLabel = computed(() => {
    const level = this.motion.level();
    const key = level === 'full' ? 'user.motion_full' : level === 'lite' ? 'user.motion_lite' : 'user.motion_off';
    return this.translate.instant(key);
  });

  /** full → lite → off → full, the order the old menu cycled in */
  cycleMotion(): void {
    const level = this.motion.level();
    this.motion.set(level === 'full' ? 'lite' : level === 'lite' ? 'off' : 'full');
  }

  installApp(): void {
    this.close();
    void this.install.prompt();
  }

  logout(): void {
    this.close();
    this.auth.logout();
  }

  /** a click inside a popover is not an outside click — the pattern leaves it open, so a link out closes it itself */
  close(): void {
    zadUi()?.popover('account', false);
  }

  /** the menu pattern: ↑ ↓ walk the items, Home/End jump — the focus follows */
  onKeydown(event: KeyboardEvent): void {
    const root = event.currentTarget;
    const items = root instanceof HTMLElement ? Array.from(root.querySelectorAll<HTMLElement>('[role="menuitem"]')) : [];
    if (items.length === 0) {
      return;
    }
    const current = items.indexOf(document.activeElement as HTMLElement);
    let next = -1;
    switch (event.key) {
      case 'ArrowDown':
        next = (current + 1) % items.length;
        break;
      case 'ArrowUp':
        next = current <= 0 ? items.length - 1 : current - 1;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = items.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    items[next]?.focus();
  }
}
