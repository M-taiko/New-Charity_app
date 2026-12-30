import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { iconClass } from '@shared/ui/icon/icon-class';
import type { NavPage } from './nav-model';
import { NavModuleComponent } from './nav-module.component';
import { NavQuickListComponent } from './nav-quick-list.component';
import { NavStateService } from './nav-state.service';

/**
 * The sidebar's menu, in the markup the Zad UI pattern renders it with (its own
 * `zad-render.js` is the source): Home, Quick access directly under it, then
 * the modules as an accordion. The same list fills the docked sidebar and the
 * phone sheet — the sidebar has one mode, so the pattern's rails are not drawn.
 */
@Component({
  selector: 'app-nav',
  standalone: true,
  imports: [
    RouterLink,
    TranslatePipe,
    NavModuleComponent,
    NavQuickListComponent,
  ],
  template: `
    <div class="z-nav-menu z-nav-vertical">
      <nav [attr.aria-label]="'nav.main_aria' | translate">
        <div class="z-nav-root-links">
          @for (page of state.model().roots; track page.key; let i = $index) {
            <a
              class="z-nav-root-link"
              [class.is-active]="isActive(page)"
              [routerLink]="page.route"
              [attr.aria-current]="state.activeKey() === page.key ? 'page' : null"
            >
              <i class="z-nav-icon" [class]="iconClass(page.icon)" aria-hidden="true"></i>
              <span class="z-nav-label">{{ page.label | translate }}</span>
            </a>
            @if (i === 0) {
              <!-- Quick access directly under Home: its own item, collapsible. Folded and unfolded
                   here — the pattern's script handles the other headings, but not this one -->
              <button
                type="button"
                class="z-nav-quick-header"
                (click)="state.toggleQuick()"
                [attr.aria-expanded]="state.quickOpen()"
              >
                <i class="z-nav-icon pi pi-star-fill" aria-hidden="true"></i>
                <span class="z-nav-label">{{ 'nav.quick_access' | translate }}</span>
                @if (state.quickAccess().length > 0) {
                  <span class="z-nav-count z-num">{{ state.quickAccess().length }}</span>
                }
                <i class="pi pi-angle-down z-nav-chevron" aria-hidden="true"></i>
              </button>
              <div class="z-nav-collapsible" [class.is-open]="state.quickOpen()">
                <div class="z-nav-collapsible-inner">
                  <app-nav-quick-list />
                </div>
              </div>
            }
          }
        </div>
        <div class="z-nav-accordion">
          @for (module of state.model().modules; track module.key) {
            <div appNavModule [module]="module"></div>
          }
        </div>
      </nav>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavComponent {
  readonly state = inject(NavStateService);

  readonly iconClass = iconClass;

  isActive(page: NavPage): boolean {
    return this.state.activePage()?.key === page.key;
  }
}
