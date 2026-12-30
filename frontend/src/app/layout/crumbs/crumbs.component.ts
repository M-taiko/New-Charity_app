import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { iconClass } from '@shared/ui/icon/icon-class';
import { NavStateService } from '../nav/nav-state.service';
import { crumbTrail, type Crumb } from './breadcrumb';

/**
 * The breadcrumb (D-02): the open page's path as the sidebar tells it — its
 * section, the pages above the record, then the page — sticky inside the
 * workspace. The pattern's script adds `is-stuck` once the page has scrolled
 * under it; each separator travels inside its crumb's step, so a trail that
 * wraps never leaves a chevron at the end of a line.
 */
@Component({
  selector: 'app-crumbs',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  template: `
    <nav class="z-crumbs" [attr.aria-label]="'a11y.breadcrumb' | translate">
      <ol>
        <li>
          <div class="z-crumb-pill">
            @for (crumb of trail(); track $index; let first = $first; let last = $last) {
              <span class="z-crumb-step">
                @if (!first) {
                  <i class="pi pi-angle-right z-crumb-sep" aria-hidden="true"></i>
                }
                @if (crumb.route === null) {
                  <!-- a heading with no page of its own, or the page on screen: not a link -->
                  <span class="z-crumb" [class.is-current]="last" [attr.aria-current]="last ? 'page' : null">
                    <i class="pi" [class]="iconClass(crumb.icon)" aria-hidden="true"></i>
                    <span class="z-crumb-label">{{ labelOf(crumb) }}</span>
                  </span>
                } @else {
                  <a class="z-crumb" [routerLink]="crumb.route">
                    <i class="pi" [class]="iconClass(crumb.icon)" aria-hidden="true"></i>
                    <span class="z-crumb-label">{{ labelOf(crumb) }}</span>
                  </a>
                }
              </span>
            }
          </div>
        </li>
      </ol>
    </nav>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CrumbsComponent {
  private nav = inject(NavStateService);
  private translate = inject(TranslateService);

  readonly iconClass = iconClass;

  readonly trail = computed<readonly Crumb[]>(() => crumbTrail(this.nav.path(), this.nav.model()));

  labelOf(crumb: Crumb): string {
    return crumb.raw ?? this.translate.instant(crumb.labelKey);
  }
}
