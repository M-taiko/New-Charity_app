import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { NavRowComponent } from './nav-row.component';
import { NavStateService } from './nav-state.service';

/**
 * The starred pages, as a list of their own: in the full sidebar (directly
 * under Home) and in the rail's Quick access flyout — the pattern's
 * `z-nav-quick-list`, with its note while nothing is starred.
 */
@Component({
  selector: 'app-nav-quick-list',
  standalone: true,
  imports: [TranslatePipe, NavRowComponent],
  template: `
    <div class="z-nav-list z-nav-quick-list">
      @for (page of state.quickAccess(); track page.key) {
        <app-nav-row [page]="page" />
      } @empty {
        <p class="z-nav-quick-empty">{{ 'nav.quick_empty' | translate }}</p>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavQuickListComponent {
  readonly state = inject(NavStateService);
}
