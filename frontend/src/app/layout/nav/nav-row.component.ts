import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { iconClass } from '@shared/ui/icon/icon-class';
import type { NavPage } from './nav-model';
import { NavStateService } from './nav-state.service';

/**
 * One page row of the sidebar: the link with its glyph, and its star — the way
 * into Quick access. The pattern's script (ZadUI) marks the row on click and
 * toggles the star's class; both are also bound here from the navigation's
 * state, so a star and the active row survive a route change and a reload.
 *
 * A page kept in Quick access is lit there alone: under its section it reads
 * as any other page, or the same route would show two lit rows.
 * On a fine pointer the star waits out of sight until the row is hovered.
 */
@Component({
  selector: 'app-nav-row',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  template: `
    <div class="z-nav-row" [class.is-active]="lit()">
      <a class="z-nav-link" [routerLink]="page().route" [attr.aria-current]="lit() && exact() ? 'page' : null">
        <i class="z-nav-icon" [class]="iconClass(page().icon)" aria-hidden="true"></i>
        <span class="z-nav-label">{{ page().label | translate }}</span>
      </a>
      <button
        type="button"
        class="z-nav-star"
        [class.is-on]="starred()"
        [class.is-quiet]="!starred()"
        (click)="toggleFavourite($event)"
        [attr.aria-pressed]="starred()"
        [attr.aria-label]="
          (starred() ? 'nav.unfavourite' : 'nav.favourite') | translate: { page: page().label | translate }
        "
      >
        <i class="pi" [class]="starred() ? 'pi pi-star-fill' : 'pi pi-star'" aria-hidden="true"></i>
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavRowComponent {
  readonly state = inject(NavStateService);

  readonly iconClass = iconClass;

  page = input.required<NavPage>();

  /** true under a module's sections; a row of Quick access is not */
  inModule = input(false);

  readonly starred = computed(() => this.state.isFavourite(this.page()));

  /** the row is the page on screen, or this is its lit place because it is kept in Quick access */
  readonly lit = computed(() => {
    const here = this.state.activePage()?.key === this.page().key;
    return here && (!this.inModule() || !this.starred());
  });

  /** aria-current="page" only while the address is the page's own, not a record under it */
  readonly exact = computed(() => this.state.activeKey() === this.page().key);

  /** the star is this app's state (it is remembered); the click stops here, so the pattern's script does not toggle the class a second time */
  toggleFavourite(event: MouseEvent): void {
    event.stopPropagation();
    this.state.toggleFavourite(this.page());
  }
}
