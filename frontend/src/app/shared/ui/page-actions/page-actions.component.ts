import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { MenuModule } from 'primeng/menu';
import type { MenuItem } from 'primeng/api';
import { ActionButtonComponent } from '@shared/ui/actions/action-button.component';
import { actionStyle, type ActionKind } from '@shared/ui/actions/action-kind';
import { iconClass } from '@shared/ui/icon/icon-class';
import { TranslateService } from '@ngx-translate/core';

/** One page-level action for the header action bar (T7-10). */
export interface PageAction {
  /** look + icon come from the action-kind map, never the page */
  kind: ActionKind;
  /** i18n key */
  label: string;
  /** navigate instead of running a handler */
  route?: readonly unknown[];
  queryParams?: Record<string, unknown>;
  run?: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** false hides the action entirely (role checks) */
  visible?: boolean;
  /** R5-01: always lives in the More menu, never as a button (e.g. print on a page that has a real primary) */
  menu?: boolean;
}

/** kinds that may occupy the single primary slot */
const PRIMARY_KINDS: readonly string[] = ['save', 'create', 'submit', 'apply', 'send'];

/**
 * The page action bar (T7-10): enforces the header rule instead of trusting
 * it — at most ONE primary action and TWO secondary actions render as
 * buttons, everything else folds into a "More" menu. Pages declare WHAT the
 * actions are; this component decides where they land.
 *
 * R5-01: the row of buttons is `.page-actions` itself. The flex + gap classes
 * used to sit on this component's HOST, around a plain block div — a flex row
 * with a single child — so the buttons inside touched with no gap at all.
 */
@Component({
  selector: 'app-page-actions',
  standalone: true,
  imports: [MenuModule, ActionButtonComponent],
  template: `
    <div class="page-actions">
      @for (action of visibleActions(); track action.label) {
        <app-action-button
          [kind]="action.kind"
          [label]="action.label"
          size="small"
          [route]="action.route ?? null"
          [queryParams]="action.queryParams ?? null"
          [loading]="action.loading ?? false"
          [disabled]="action.disabled ?? false"
          (action)="runAction(action)"
        />
      }
      @if (overflowActions().length > 0) {
        <app-action-button kind="more" [label]="'common.more'" size="small" [withIcon]="false" (action)="moreMenu.toggle($event)" />
        <p-menu #moreMenu appendTo="body" [model]="overflowItems()" popup="true" />
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageActionsComponent {
  private router = inject(Router);
  private translate = inject(TranslateService);

  pageActions = input.required<PageAction[]>();

  private open = computed(() => this.pageActions().filter((a) => a.visible !== false));

  /** the first primary action renders as THE primary button; extras overflow */
  private primary = computed(() => {
    // an action pinned to the menu can never be the primary
    const candidates = this.open().filter((a) => !a.menu);
    const primaries = candidates.filter((a) => PRIMARY_KINDS.includes(a.kind));
    if (primaries.length > 1 && typeof ngDevMode !== 'undefined' && ngDevMode) {
      // eslint-disable-next-line no-console -- dev-time rule check (T7-10)
      console.warn(`[page-actions] ${primaries.length} primary actions declared — only the first renders as primary, the rest moved to More`);
    }
    return primaries[0] ?? null;
  });

  visibleActions = computed<PageAction[]>(() => {
    const primary = this.primary();
    const buttons = this.open().filter((a) => !a.menu && a !== primary).slice(0, primary ? 2 : 3);
    return primary ? [primary, ...buttons] : buttons;
  });

  overflowActions = computed<PageAction[]>(() => {
    const visible = new Set(this.visibleActions());
    // menu-pinned actions come first, in the order the page listed them
    const pinned = this.open().filter((a) => a.menu);
    return [...pinned, ...this.open().filter((a) => !a.menu && !visible.has(a))];
  });

  overflowItems = computed<MenuItem[]>(() =>
    this.overflowActions().map((action) => ({
      label: this.translate.instant(action.label),
      icon: iconClass(actionStyle(action.kind).icon ?? ''),
      ...(actionStyle(action.kind).severity === 'danger' ? { styleClass: 'app-menu__item--danger' } : {}),
      disabled: action.disabled || action.loading,
      command: () => { this.runAction(action); },
    })),
  );

  runAction(action: PageAction): void {
    if (action.route) {
      void this.router.navigate(action.route as never[], action.queryParams ? { queryParams: action.queryParams } : undefined);
      return;
    }
    action.run?.();
  }
}
