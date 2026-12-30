import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { iconClass } from '@shared/ui/icon/icon-class';
import type { NavModule } from './nav-model';
import { NavSectionComponent } from './nav-section.component';
import { NavStateService } from './nav-state.service';

/**
 * A module of the sidebar's accordion: its heading (icon, name, arrow — sticky
 * while open) and, under it, the loose pages and the sections. The heading's
 * title is bold while the open page is one of its own. What is unfolded is the
 * pattern's rule and its script's doing (ZadUI): the module of the page on
 * screen, and one opened by hand.
 */
@Component({
  /* on the pattern's own element: the kit looks modules up as the accordion's direct children */
  selector: 'div[appNavModule]',
  host: { class: 'z-nav-module' },
  standalone: true,
  imports: [TranslatePipe, NavSectionComponent],
  template: `
    <button type="button" class="z-nav-header" aria-expanded="false">
      <span class="z-nav-module-title" [class.is-active]="state.activeModule()?.key === module().key">
        <i class="z-nav-icon" [class]="iconClass(module().icon)" aria-hidden="true"></i>
        <span class="z-nav-label">{{ module().label | translate }}</span>
      </span>
      <i class="pi pi-angle-down" aria-hidden="true"></i>
    </button>
    <div class="z-nav-header-body">
      <div class="z-nav-collapsible">
        <div class="z-nav-collapsible-inner">
          @if (module().loose.length > 0) {
            <app-nav-section [section]="looseSection()" [loose]="true" />
          }
          @for (section of module().sections; track section.key) {
            <app-nav-section [section]="section" />
          }
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavModuleComponent {
  readonly state = inject(NavStateService);

  readonly iconClass = iconClass;

  module = input.required<NavModule>();

  /** the module's loose pages, wrapped as the list the section renders */
  readonly looseSection = computed(() => ({
    key: `${this.module().key}/loose`,
    label: '',
    icon: '',
    pages: this.module().loose,
    badgeKeys: [],
  }));
}
