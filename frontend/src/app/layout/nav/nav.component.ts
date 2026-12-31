import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ZadFlyoutReachDirective } from '@core/zad/zad-flyout-reach.directive';
import { iconClass } from '@shared/ui/icon/icon-class';
import type { NavModule, NavPage, NavSection } from './nav-model';
import { NavModuleComponent } from './nav-module.component';
import { NavQuickListComponent } from './nav-quick-list.component';
import { NavSectionComponent } from './nav-section.component';
import { NavStateService } from './nav-state.service';

/**
 * The sidebar's menu, in the markup the Zad UI pattern renders it with (its own
 * `zad-render.js` is the source): Home, Quick access directly under it, then
 * the modules as an accordion. The same list fills the docked sidebar, the
 * overlay drawer and the phone sheet; the slim modes draw the icon rail, whose
 * items open their module in a flyout.
 */
@Component({
  selector: 'app-nav',
  standalone: true,
  imports: [
    RouterLink,
    TranslatePipe,
    NavModuleComponent,
    NavQuickListComponent,
    NavSectionComponent,
    ZadFlyoutReachDirective,
  ],
  template: `
    @if (variant() === 'vertical') {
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
    } @else {
      <div class="z-nav-rail">
        <div class="z-nav-scroll">
          <div class="z-nav-rail-list" appZadFlyoutReach>
            @for (page of state.model().roots; track page.key; let i = $index) {
              <a
                class="z-nav-rail-item"
                [class.is-selected]="isActive(page)"
                [routerLink]="page.route"
                [attr.aria-current]="isActive(page) ? 'page' : null"
              >
                <i class="z-nav-rail-icon" [class]="iconClass(page.icon)" aria-hidden="true"></i>
                <span class="z-nav-rail-label">{{ page.label | translate }}</span>
              </a>
              @if (i === 0) {
                <button type="button" class="z-nav-rail-item" data-zad-flyout="z-fly-quick" aria-haspopup="true" aria-expanded="false">
                  <i class="z-nav-rail-icon pi pi-star-fill" aria-hidden="true"></i>
                  <span class="z-nav-rail-label">{{ 'nav.quick_access' | translate }}</span>
                </button>
              }
            }
            @for (module of state.model().modules; track module.key; let i = $index) {
              <button
                type="button"
                class="z-nav-rail-item"
                [class.is-selected]="isActiveModule(module)"
                [attr.data-zad-flyout]="'z-fly-' + i"
                [attr.data-zad-cols]="module.sections.length >= 4 ? 2 : 1"
                aria-haspopup="true"
                aria-expanded="false"
              >
                <i class="z-nav-rail-icon" [class]="iconClass(module.icon)" aria-hidden="true"></i>
                <span class="z-nav-rail-label">{{ module.label | translate }}</span>
              </button>
            }
          </div>
        </div>
        <!-- the flyout's sources: the pattern's script copies one into the flyout when its item is rested on -->
        <div>
          <div class="z-nav-panel" id="z-fly-quick" hidden>
            <app-nav-quick-list />
          </div>
          @for (module of state.model().modules; track module.key; let i = $index) {
            <div class="z-nav-panel" [id]="'z-fly-' + i" hidden>
              @if (module.loose.length > 0) {
                <app-nav-section [section]="looseOf(module)" [loose]="true" />
              }
              @for (section of module.sections; track section.key) {
                <app-nav-section [section]="section" [unfolded]="true" />
              }
            </div>
          }
        </div>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavComponent {
  readonly state = inject(NavStateService);

  readonly iconClass = iconClass;

  /** `vertical` fills the sidebar, the drawer and the sheet; `rail` is the slim modes' icon column */
  variant = input<'vertical' | 'rail'>('vertical');

  private readonly looseSections = new WeakMap<NavModule, NavSection>();

  isActive(page: NavPage): boolean {
    return this.state.activePage()?.key === page.key;
  }

  isActiveModule(module: NavModule): boolean {
    return this.state.activeModule()?.key === module.key;
  }

  /** the module's loose pages as the list the section renders — one object per module, so rows are not rebuilt per change */
  looseOf(module: NavModule): NavSection {
    let section = this.looseSections.get(module);
    if (!section) {
      section = { key: `${module.key}/loose`, label: '', icon: '', pages: module.loose, badgeKeys: [] };
      this.looseSections.set(module, section);
    }
    return section;
  }
}
