import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { iconClass } from '@shared/ui/icon/icon-class';
import type { NavSection } from './nav-model';
import { NavRowComponent } from './nav-row.component';
import { NavStateService } from './nav-state.service';

/**
 * A section of a module: its heading (glyph, name, the pending count of its queues) and
 * the page rows under it, rolled open and shut by the pattern's grid-row
 * animation. The section of the page on screen opens by itself; the pattern's
 * script toggles the same class on a click, so the two always agree.
 */
@Component({
  selector: 'app-nav-section',
  standalone: true,
  imports: [TranslatePipe, NavRowComponent],
  template: `
    <div class="z-nav-section" [class.z-nav-section--loose]="loose()" [class.is-current]="current()">
      @if (!loose()) {
        <button
          type="button"
          class="z-nav-heading-toggle"
          (click)="toggle($event)"
          [attr.aria-expanded]="isOpen()"
        >
          <i class="z-nav-icon" [class]="iconClass(section().icon)" aria-hidden="true"></i>
          <span class="z-nav-heading-text">{{ section().label | translate }}</span>
          @if (state.sectionCount(section()); as count) {
            <span class="z-nav-count z-num">{{ count }}</span>
          }
          <i class="pi pi-angle-down z-nav-chevron" aria-hidden="true"></i>
        </button>
      }
      <div class="z-nav-collapsible" [class.is-open]="isOpen()">
        <div class="z-nav-collapsible-inner">
          <div class="z-nav-list">
            @for (page of section().pages; track page.key) {
              <app-nav-row [page]="page" [inModule]="inModule()" />
            }
          </div>
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavSectionComponent {
  readonly state = inject(NavStateService);

  section = input.required<NavSection>();

  /** a loose section is only a list — the pages that sit directly under the module */
  loose = input(false);

  /** in the rail's flyout every section stands open: the panel is there to pick a page from */
  unfolded = input(false);

  readonly isOpen = computed(() => this.loose() || this.unfolded() || this.state.isSectionOpen(this.section()));

  readonly iconClass = iconClass;

  /** the page on screen is one of its own: the heading says so, folded or not */
  readonly current = computed(() => !this.loose() && this.state.activeSection()?.key === this.section().key);

  /** its rows hang under a module (not under Quick access) */
  inModule = input(true);

  /**
   * The click stops here: this app owns what is open (the page's section, the
   * ones opened by hand). The pattern's script toggles the same class from its
   * own listener on the root — heard after this one, it would find the section
   * already open and fold it straight back.
   */
  toggle(event: MouseEvent): void {
    event.stopPropagation();
    this.state.toggleSection(this.section());
  }
}
