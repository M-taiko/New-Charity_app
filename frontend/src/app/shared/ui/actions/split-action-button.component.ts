import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { SplitButtonModule } from 'primeng/splitbutton';
import type { MenuItem } from 'primeng/api';
import type { ActionKind } from './action-kind';
import { sameMenuItems } from '@shared/lib/menu-items';
import { actionStyle } from './action-kind';
import { ActionIconComponent } from './action-button.component';

/**
 * D-03: the semantic SPLIT action button — creation variants ("for me /
 * for agent / transfer…") live here, inside the header's ONE primary slot.
 * Severity, variant and icon come from the action-kind map exactly like
 * `app-action-button`; pages never touch a raw `p-splitbutton`.
 */
@Component({
  selector: 'app-split-action-button',
  standalone: true,
  imports: [TranslatePipe, SplitButtonModule, ActionIconComponent],
  template: `
    <p-splitbutton
      appendTo="body"
      [label]="label() === '' ? undefined : (label() | translate)"
      [severity]="style().severity"
      [outlined]="style().variant === 'outlined'"
      [styleClass]="style().variant === 'soft' ? 'p-button-soft' : ''"
      [size]="size()"
      [model]="stableMenu()"
      [expandAriaLabel]="'nav.expand' | translate"
      (onDropdownClick)="onDropdownClick($event)"
      (onClick)="action.emit($event)"
    >
      @if (style().icon) {
        <app-action-icon [name]="style().icon!" />
      }
    </p-splitbutton>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SplitActionButtonComponent {
  /** the primary action's kind — decides severity, variant and icon (T6-13) */
  kind = input.required<ActionKind>();
  /** i18n key for the default (left) action */
  label = input('');
  /** the dropdown items — the creation variants */
  menu = input.required<MenuItem[]>();

  /** the menu as PrimeNG sees it: a page rebuilds it on every change detection, and the same
   *  menu is not a change (menu-items.ts) — else the items were re-created under the pointer */
  readonly stableMenu = computed(() => this.menu(), { equal: sameMenuItems });
  size = input<'small' | 'large' | undefined>(undefined);

  action = output<MouseEvent>();

  private readonly destroyRef = inject(DestroyRef);

  style = computed(() => actionStyle(this.kind()));

  /**
   * W8 (round 6): PrimeNG's menu gives the focus back to the split button's HOST when it closes — and
   * that host cannot take the focus, so it dropped to `<body>`. The arrow button takes it back instead,
   * as soon as the menu is gone (Escape, outside click, a chosen item).
   */
  onDropdownClick(event: MouseEvent): void {
    const arrow = event.currentTarget;
    const menuId = arrow instanceof HTMLElement ? arrow.getAttribute('aria-controls') : null;
    if (!(arrow instanceof HTMLElement) || menuId === null) {
      return;
    }
    let shown = false;
    const observer = new MutationObserver(() => {
      if (document.getElementById(menuId) !== null) {
        shown = true;
        return;
      }
      if (!shown) {
        return;
      }
      observer.disconnect();
      if (arrow.isConnected) {
        arrow.focus();
      }
    });
    observer.observe(document.body, { childList: true });
    this.destroyRef.onDestroy(() => {
      observer.disconnect();
    });
  }
}
