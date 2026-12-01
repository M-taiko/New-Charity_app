import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AuthService } from '@core/auth/auth.service';
import { MotionService } from '@core/motion/motion.service';
import { ThemeService } from '@core/theme/theme.service';
import { PopoverFocusDirective } from '@core/popover/popover-focus.directive';
import { IconComponent } from '@shared/ui/icon/icon.component';
import { AvatarComponent } from '@shared/ui/avatar/avatar.component';

/**
 * The user chip in the top bar and its menu (plan 19.1): who is signed in,
 * their profile, their activity, the appearance and motion preferences, and
 * the way out.
 *
 * The menu (redesigned 2026-12) is a header popover of our own
 * (popover.scss) — fixed under the bar over a click-away backdrop, with the
 * page scroll-locked while it is open. It stays open through a toggle (the
 * PrimeNG popup menu used to shut after every click), walks with the arrow
 * keys, closes on Escape, and gives the focus back to the chip.
 */
@Component({
  selector: 'app-user-menu',
  standalone: true,
  imports: [TranslatePipe, RouterLink, IconComponent, AvatarComponent, PopoverFocusDirective],
  template: `
    <button
      type="button"
      class="topbar__icon-btn user-chip"
      (click)="toggle()"
      [title]="allRoles()"
      [attr.aria-haspopup]="'menu'"
      [attr.aria-expanded]="open()"
    >
      <!-- W20 (round 6, F-146): no aria-label override — the visible name IS part of
           the accessible name; the menu hint rides along, visually hidden -->
      <span class="u-visually-hidden">{{ 'user.menu' | translate }}</span>
      <!-- R4-07: initials whenever there is no usable photo; the first role
           plus "+N", with every role in the tooltip -->
      <span class="user-chip__avatar">
        <app-avatar [name]="name()" [picture]="pictureUrl()" [size]="36" />
      </span>
      <span class="user-chip__text">
        <span class="user-chip__name">{{ name() }}</span>
        <span class="user-chip__role">
          {{ firstRole() }}
          @if (moreRolesCount() > 0) {
            <span class="u-bidi">+{{ moreRolesCount() }}</span>
          }
        </span>
      </span>
    </button>

    @if (open()) {
      <div class="popover-backdrop" (click)="open.set(false)" aria-hidden="true"></div>
      <div
        #panel
        class="user-menu__panel popover-panel"
        role="menu"
        [attr.aria-label]="'user.menu' | translate"
        appPopoverFocus
        (closed)="open.set(false)"
        (keydown)="onKeydown($event)"
      >
        <!-- who is signed in -->
        <div class="user-menu__head">
          <span class="user-menu__avatar">
            <app-avatar [name]="name()" [picture]="pictureUrl()" [size]="44" />
          </span>
          <span class="user-menu__who">
            <span class="user-menu__name">{{ name() }}</span>
            <span class="user-menu__email u-bidi" dir="ltr">{{ email() }}</span>
            <span class="user-menu__roles">{{ allRoles() }}</span>
          </span>
        </div>

        <div class="user-menu__items">
          <a class="user-menu__item" role="menuitem" data-accent="hr" routerLink="/profile" (click)="open.set(false)">
            <span class="popover-tile">
              <app-icon name="profile" [size]="16" />
            </span>
            <span>{{ 'nav.profile' | translate }}</span>
          </a>
          <a class="user-menu__item" role="menuitem" data-accent="custodies" routerLink="/activity/mine" (click)="open.set(false)">
            <span class="popover-tile">
              <app-icon name="activity" [size]="16" />
            </span>
            <span>{{ 'nav.my_activity' | translate }}</span>
          </a>
        </div>

        <!-- the toggles: the menu stays open, the row itself shows the state -->
        <p class="popover-label">{{ 'user.preferences' | translate }}</p>
        <div class="user-menu__items">
          <button type="button" class="user-menu__item" role="menuitem" data-accent="gold" (click)="theme.toggle()">
            <span class="popover-tile">
              <app-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" [size]="16" />
            </span>
            <span>{{ (theme.theme() === 'dark' ? 'common.light_theme' : 'common.dark_theme') | translate }}</span>
          </button>
          <button type="button" class="user-menu__item" role="menuitem" data-accent="tasks" (click)="cycleMotion()">
            <span class="popover-tile">
              <app-icon name="bolt" [size]="16" />
            </span>
            <span class="user-menu__item-text">{{ 'user.motion' | translate }}</span>
            <span class="user-menu__value">{{ motionLabel() }}</span>
          </button>
        </div>

        <div class="user-menu__sep"></div>
        <div class="user-menu__items">
          <button type="button" class="user-menu__item user-menu__item--danger" role="menuitem" (click)="logout()">
            <span class="popover-tile user-menu__tile--danger">
              <app-icon name="logout" [size]="16" />
            </span>
            <span>{{ 'auth.logout' | translate }}</span>
          </button>
        </div>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserMenuComponent implements OnDestroy {
  private auth = inject(AuthService);
  private motion = inject(MotionService);
  private translate = inject(TranslateService);

  /** the theme row reads the current mode in the template */
  readonly theme = inject(ThemeService);

  private panel = viewChild<ElementRef<HTMLElement>>('panel');

  readonly open = signal(false);

  readonly name = computed(() => this.auth.me()?.name ?? '');
  readonly email = computed(() => this.auth.me()?.email ?? '');

  /** every role, joined for menus and tooltips (RD-2.2 user chip) */
  readonly allRoles = computed(() => (this.auth.me()?.roles ?? []).join(this.t('common.list_separator')));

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
    return this.t(key);
  });

  private t(key: string): string {
    const result = this.translate.instant(key);
    return result !== key ? result : key;
  }

  toggle(): void {
    this.open.update((open) => !open);
  }

  /** full → lite → off → full, the order the old menu cycled in */
  cycleMotion(): void {
    const level = this.motion.level();
    this.motion.set(level === 'full' ? 'lite' : level === 'lite' ? 'off' : 'full');
  }

  logout(): void {
    this.open.set(false);
    this.auth.logout();
  }

  /** the menu pattern: ↑ ↓ walk the items, Home/End jump — the focus follows */
  onKeydown(event: KeyboardEvent): void {
    const root = this.panel()?.nativeElement;
    const items = root ? (Array.from(root.querySelectorAll<HTMLElement>('[role="menuitem"]')) ?? []) : [];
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
    items[next].focus();
  }

  /** an outside click shuts the menu — for what the backdrop cannot reach */
  private readonly outsideClick = (event: MouseEvent): void => {
    const root = this.panel()?.nativeElement;
    const chip = event.target as Node | null;
    if (root && chip && !root.contains(chip) && !(chip instanceof Element && chip.closest('.user-chip'))) {
      this.open.set(false);
    }
  };

  constructor() {
    document.addEventListener('click', this.outsideClick);
  }

  ngOnDestroy(): void {
    document.removeEventListener('click', this.outsideClick);
  }
}
