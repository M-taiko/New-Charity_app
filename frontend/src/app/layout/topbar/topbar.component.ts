import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AuthService } from '@core/auth/auth.service';
import { ThemeService } from '@core/theme/theme.service';
import { offline } from '@core/http/progress-state';
import { CommandPaletteComponent } from '../command-palette/command-palette.component';
import { NotificationBellComponent } from '../notification-bell/notification-bell.component';
import { OpenTabsComponent } from '../tabs/open-tabs.component';
import { UserMenuComponent } from '../user-menu/user-menu.component';

/**
 * The top bar of the Zad UI pattern, in its fixed order: logo → open-page tabs (a working
 * set kept with Ctrl+click) → dark toggle → notifications → account, then the
 * phone's menu button (the pattern's script turns it into the sheet's close).
 * The pattern's search box and language menu are not offered here: the command
 * palette answers to Ctrl+K, and the app ships one language. The theme toggle is
 * driven by the pattern's script; ThemeService stays the theme's source of truth.
 */
@Component({
  selector: 'app-topbar',
  standalone: true,
  imports: [
    RouterLink,
    TranslatePipe,
    OpenTabsComponent,
    CommandPaletteComponent,
    NotificationBellComponent,
    UserMenuComponent,
  ],
  template: `
    <header class="z-topbar">
      <!-- the brand: the NS stamp and the organisation's name -->
      <a class="z-logo app-logo" routerLink="/dashboard" [attr.aria-label]="'nav.dashboard' | translate">
        <svg class="app-logo__mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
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
        <span class="app-logo__text">
          <!-- W17 (round 6, F-142): the name is clamped in the bar — the full text rides along for the pointer -->
          <span class="app-logo__name" [attr.title]="orgName()">{{ orgName() }}</span>
          <span class="app-logo__tagline">{{ 'nav.brand_tagline' | translate }}</span>
        </span>
      </a>

      <!-- the open-page tabs: a working set the pattern's script keeps (Ctrl+click in the sidebar) -->
      <ul app-open-tabs></ul>

      <ul class="z-bar-items">
        @if (offlineFlag()) {
          <li>
            <span class="z-tag z-tag-warn" role="status"
              ><i class="pi pi-wifi" aria-hidden="true"></i>{{ 'errors.offline_title' | translate }}</span
            >
          </li>
        }
        <li>
          <button
            type="button"
            class="z-btn-bar"
            data-zad-toggle="theme"
            [attr.aria-pressed]="theme.theme() === 'dark'"
            [attr.aria-label]="(theme.theme() === 'dark' ? 'common.light_theme' : 'common.dark_theme') | translate"
            [attr.data-zad-tooltip]="
              (theme.theme() === 'dark' ? 'common.light_theme' : 'common.dark_theme') | translate
            "
          >
            <i
              class="pi"
              data-zad-theme-icon
              [class]="theme.theme() === 'dark' ? 'pi pi-sun' : 'pi pi-moon'"
              aria-hidden="true"
            ></i>
          </button>
        </li>
        <li app-notification-bell></li>
        <li app-user-menu></li>
      </ul>
      <button type="button" class="z-menu-button" [attr.aria-label]="'nav.open_menu' | translate"><span></span></button>
    </header>

    <app-command-palette />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TopbarComponent {
  readonly theme = inject(ThemeService);
  readonly offlineFlag = offline;

  private auth = inject(AuthService);
  private translate = inject(TranslateService);

  readonly orgName = computed(() => {
    const name = this.auth.me()?.organization.name ?? '';
    return name !== '' ? name : this.translate.instant('common.org_name');
  });
}
