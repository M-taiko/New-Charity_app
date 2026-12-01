import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { MenuModule } from 'primeng/menu';
import type { MenuItem } from 'primeng/api';
import { iconHref } from '@shared/ui/icon/icon-symbol';
import { sameMenuItems } from '@shared/lib/menu-items';

/** Row action severity follows the action-kind map (T6-13): danger red, success green, warn amber, info blue-teal. */
export type RowActionSeverity = 'default' | 'danger' | 'success' | 'warn' | 'info';

/** One row action: route link or handler, icon button with visible label on small screens. */
export interface RowActionItem {
  /** tabler icon name, e.g. 'eye' */
  readonly icon: string;
  /** i18n key */
  readonly label: string;
  readonly severity?: RowActionSeverity;
  readonly visible?: boolean;
  readonly disabled?: boolean;
  /** routerLink commands — renders an <a> */
  readonly route?: readonly unknown[];
  /** click handler — renders a <button> */
  readonly handler?: () => void;
}

/**
 * The one row-actions pattern (T4-24): icon buttons with tooltip +
 * aria-label; destructive actions last and visually distinct; collapses into
 * a labelled "⋯" dropdown under 640 px so touch rows stay tappable.
 */
@Component({
  selector: 'app-row-actions',
  standalone: true,
  imports: [TranslatePipe, RouterLink, MenuModule],
  template: `
    <div class="row-actions">
      @for (slot of iconSlots(); track $index) {
        @if (slot; as action) {
          @if (action.route; as route) {
            <a
              class="row-actions__btn"
              [class]="rowActionClass(action)"
              [class.row-actions__btn--disabled]="action.disabled === true"
              [title]="action.label | translate"
              [attr.aria-label]="action.label | translate"
              [routerLink]="route"
              [attr.tabindex]="action.disabled === true ? -1 : null"
              [attr.aria-disabled]="action.disabled === true ? true : null"
            >
              <svg width="16" height="16" aria-hidden="true">
                <use [attr.href]="iconHref(action.icon)" />
              </svg>
            </a>
          } @else {
            <button
              type="button"
              class="row-actions__btn"
              [class]="rowActionClass(action)"
              [title]="action.label | translate"
              [attr.aria-label]="action.label | translate"
              [disabled]="action.disabled === true"
              (click)="action.handler?.()"
            >
              <svg width="16" height="16" aria-hidden="true">
                <use [attr.href]="iconHref(action.icon)" />
              </svg>
            </button>
          }
        } @else {
          <span class="row-actions__placeholder" aria-hidden="true"></span>
        }
      }
    </div>

    <div class="row-actions-menu">
      <button
        type="button"
        class="row-actions__btn"
        [attr.aria-label]="'common.actions' | translate"
        [attr.aria-expanded]="menuOpen"
        (click)="menu.toggle($event)"
      >
        <svg width="16" height="16" aria-hidden="true">
          <use href="assets/icons/sprite.svg#tabler-dots" />
        </svg>
      </button>
      <!-- W8 (round 6): the popup every header menu uses. It is put under <body>, so it flips and stays
           inside the window — the hand-rolled panel sat inside the table cell, under three
           overflow:hidden ancestors, and the last rows' menus were cut off. Escape and an outside
           click close it (PrimeNG's), and the focus goes back to the button. -->
      <p-menu #menu appendTo="body" popup="true" [model]="menuItems()" (onShow)="menuOpen = true" (onHide)="close()">
        <!-- one line per item: the sprite glyph is a block (the reset), so without the
             inline-flex row it took a line of its own above the label -->
        <ng-template pTemplate="item" let-item>
          <span class="row-actions-menu__item">
            <svg width="16" height="16" aria-hidden="true">
              <use [attr.href]="iconHref(item.id ?? '')" />
            </svg>
            <span class="row-actions-menu__item-label">{{ item.label }}</span>
          </span>
        </ng-template>
      </p-menu>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.row-actions-host--all-visible]': 'menuActions().length === 0',
    class: 'row-actions-host',
  },
})
export class RowActionsComponent {
  /** sprite href builder exposed to the template (B-01) */
  readonly iconHref = iconHref;

  private translate = inject(TranslateService);

  actions = input.required<RowActionItem[]>();
  /** D-06: how many actions render as inline icons — the rest live in "⋯".
   *  Fixed slots keep icons from jumping between rows. */
  max = input(2);

  /** true while the "⋯" popup is open (the button's aria-expanded) */
  menuOpen = false;

  visibleActions = computed(() => this.actions().filter((a) => a.visible !== false));

  /**
   * The "⋯" popup's items (W8): the same actions as PrimeNG menu items. The icon's name rides in
   * `id` — the item template draws it from the sprite, as the inline icons do — and the severity
   * class lands on the item, where the styles find it.
   */
  menuItems = computed<MenuItem[]>(() =>
    this.menuActions().map((action) => ({
      id: action.icon,
      label: this.translate.instant(action.label),
      disabled: action.disabled === true,
      styleClass: this.rowMenuClass(action),
      ...(action.route ? { routerLink: [...action.route] } : {}),
      ...(action.handler ? { command: () => {
        action.handler?.();
      } } : {}),
    })),
    // a page rebuilds its actions on every change detection; the same menu is not a change —
    // else PrimeNG re-created the items under the pointer and neither a hover nor a click landed
    { equal: sameMenuItems },
  );

  /**
   * R2-05: FIXED inline slots — slot i is always visibleActions()[i], never
   * shifted by an absent earlier action. Missing slots render an invisible
   * placeholder of the same width, so the view icon never jumps between rows
   * and every row keeps the same height (no wrapping).
   */
  iconSlots = computed<(RowActionItem | null)[]>(() => {
    const slots: (RowActionItem | null)[] = [];
    const actions = this.visibleActions();
    for (let i = 0; i < this.max(); i++) {
      slots.push(actions[i] ?? null);
    }
    return slots;
  });

  /** actions beyond the inline slots — the ⋯ menu carries them */
  menuActions = computed(() => this.visibleActions().slice(this.max()));

  /** icon-button class per action severity (T6-13) */
  rowActionClass(action: RowActionItem): string {
    return action.severity && action.severity !== 'default'
      ? `row-actions__btn row-actions__btn--${action.severity}`
      : 'row-actions__btn';
  }

  /** dropdown-item class per action severity (T6-13) */
  rowMenuClass(action: RowActionItem): string {
    return action.severity && action.severity !== 'default'
      ? `row-actions-menu__item row-actions-menu__item--${action.severity}`
      : 'row-actions-menu__item';
  }

  /** the popup closed (PrimeNG's Escape, outside click or a chosen item) */
  close(): void {
    this.menuOpen = false;
  }
}
