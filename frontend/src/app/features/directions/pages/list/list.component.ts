import { ActionButtonComponent } from '@shared/ui/actions/action-button.component';
import { ChangeDetectionStrategy, Component, computed, inject, resource, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import type { HttpErrorResponse } from '@angular/common/http';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { reloadList } from '@shared/lib/list-state';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { CheckboxModule } from 'primeng/checkbox';
import { SelectModule } from 'primeng/select';
import { ToastService } from '@core/errors/toast.service';
import { ApiClient } from '@core/http/api-client';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { AsyncPageComponent, type LoadableResource } from '@shared/ui/async-page/async-page.component';
import { StatTileComponent } from '@shared/ui/stat-tile/stat-tile.component';
import { EmptyStateComponent } from '@shared/ui/empty-state/empty-state.component';
import { RowActionsComponent, type RowActionItem } from '@shared/ui/row-actions/row-actions.component';
import { FormDialogComponent } from '@shared/ui/form-dialog/form-dialog.component';
import { FieldComponent } from '@shared/ui/field/field.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { ConfirmDeleteComponent } from '@shared/ui/confirm-delete/confirm-delete.component';
import type { ActionResponse, ItemResponse } from '@shared/models/api.models';
import type { TableColumn } from '@shared/ui/data-table/data-table.component';
import { DataTableComponent, TableCellDirective } from '@shared/ui/data-table/data-table.component';

interface FlatNode {
  id: number; kind: 'category' | 'item'; name: string; code: string | null; level?: number;
  is_active: boolean; order: number; path: string; default_amount?: string | null;
  itemsCount: number; isActive: boolean; parent_id: number | null; spent?: string; description?: string | null;
}

interface CategoryRow {
  id: number; kind: 'category'; name: string; code: string | null; level: number;
  parent_id: number | null; is_active: boolean; order: number; path: string;
  children_count: number; items_count: number; spent?: string; description?: string | null;
}

interface ItemRow {
  id: number; kind: 'item'; name: string; code: string | null; parent_id: number;
  is_active: boolean; order: number; default_amount: string | null; path: string; spent?: string; description?: string | null;
}

interface DirectionsData {
  categories: CategoryRow[];
  items: ItemRow[];
  stats: { roots: number; total_categories: number; total_items: number; inactive: number };
}

/**
 * Directions management (plan 20, T3-30): the four-level tree with inline
 * editing — create/edit per node, item parent (expense_category_id) + order
 * editable, toggle item status, delete category/item with the server's
 * restriction messages surfaced.
 */
@Component({
  selector: 'app-direction-list',
  standalone: true,
  imports: [ActionButtonComponent,
    TranslatePipe, FormsModule, ButtonModule, InputTextModule, InputNumberModule, CheckboxModule,
    SelectModule, PageHeaderComponent, AsyncPageComponent, DataTableComponent, TableCellDirective, 
    StatTileComponent, EmptyStateComponent, RowActionsComponent,
    FormDialogComponent, FieldComponent, ConfirmDeleteComponent, MoneyPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header [title]="'direction.list.title' | translate" accent="reports" iconName="direction">
      <div actions>
        <app-action-button kind="create" label="direction.list.add_root" size="small" (action)="newNode(null, 'category')" />
      </div>
    </app-page-header>

    <app-async-page [resource]="pageResource" variant="list" [empty]="isEmpty">
      @if (safeValue(); as d) {
        <div class="kpi-grid">
          <app-stat-tile [label]="'direction.list.roots'" [value]="d.stats.roots" iconName="direction" />
          <app-stat-tile [label]="'direction.list.total_categories'" [value]="d.stats.total_categories" iconName="tree" />
          <app-stat-tile [label]="'direction.list.total_items'" [value]="d.stats.total_items" iconName="records" />
          <app-stat-tile [label]="'direction.list.inactive'" [value]="d.stats.inactive" iconName="closed" />
        </div>

        <!-- W4 (round 6): the whole visible tree on one page, no pager — collapsing and expanding is
             how it is shortened. Through the pager a category's children often sat on another page,
             so nothing seemed to happen; and a tree is not sorted column by column. -->
        <app-data-table [phoneFirst]="['name', 'is_active']" mode="static" [staticPaginated]="false" [paginate]="false" [autoFilters]="true" [columns]="columns" [rows]="visibleNodes()" [title]="'direction.list.title'" [emptyLabel]="'direction.list.empty'">
          <span toolbar class="ledger-table__spacer"></span>
          <div toolbar class="u-flex u-gap-2">
            <p-button [label]="'direction.list.expand_all' | translate" size="small" [text]="true" (onClick)="setAllCollapsed(false)" />
            <p-button [label]="'direction.list.collapse_all' | translate" size="small" [text]="true" (onClick)="setAllCollapsed(true)" />
          </div>
          <ng-template appCell="name" let-row><span class="u-flex u-gap-1 u-flex-wrap">
  @if (row.kind === 'category' && (childCounts().get(row.id) ?? 0) > 0) {
    <!-- T5-04: intentionally a raw button — this is a tree-disclosure
         control whose aria-expanded belongs on the button itself;
         neither p-button nor app-row-actions forwards that attribute -->
    <button
      type="button"
      class="row-actions__btn"
      [attr.aria-expanded]="!isCollapsed(row.id)"
      [attr.aria-label]="(isCollapsed(row.id) ? 'direction.list.expand' : 'direction.list.collapse') | translate"
      [title]="(isCollapsed(row.id) ? 'direction.list.expand' : 'direction.list.collapse') | translate"
      (click)="toggleNode(row.id)"
    >
      <i
        class="pi pi-angle-right"
        aria-hidden="true"
        [style.transform]="isCollapsed(row.id) ? 'none' : 'rotate(90deg)'"
      ></i>
    </button>
  }
  <span>{{ row.name }}</span>
  @if (row.kind === 'category' && isCollapsed(row.id)) {
    <span class="stamp stamp--neutral" aria-hidden="true">+{{ childCounts().get(row.id) }}</span>
  }
  @if (isOrphan(row)) {
    <span class="stamp stamp--neutral" [title]="'direction.list.no_category_hint' | translate">{{ 'direction.list.no_category' | translate }}</span>
  }
</span></ng-template>
          <ng-template appCell="code" let-row><span class="u-bidi">{{ row.code ?? '—' }}</span></ng-template>
          <ng-template appCell="level" let-row>{{ row.level }}</ng-template>
          <ng-template appCell="items_count" let-row>{{ row.itemsCount }}</ng-template>
          <ng-template appCell="default_amount" let-row>{{ row.default_amount ? (row.default_amount | money: false) : '—' }}</ng-template>
          <ng-template appCell="spent" let-row>{{ row.spent | money: false }}</ng-template>
          <ng-template appCell="is_active" let-row><span class="stamp" [class.stamp--success]="row.isActive" [class.stamp--neutral]="!row.isActive">
  {{ (row.isActive ? 'common.true' : 'common.false') | translate }}
</span></ng-template>
          <ng-template appCell="actions" let-row><app-row-actions [actions]="actionsFor(row)" /></ng-template>
        </app-data-table>
      }
      <div empty>
        <app-empty-state [title]="'direction.list.empty' | translate" [text]="'common.no_data' | translate" />
      </div>
    </app-async-page>

    <app-form-dialog [header]="formTitle()" [submitLabel]="'common.save'" [sending]="sending()" [(visible)]="dialogOpen" (submit)="save()">
      <div class="u-column u-gap-3">
        <app-field label="direction.form.name" controlId="node-name" [required]="true">
          <input pInputText id="node-name" class="u-full" [(ngModel)]="form.name" name="name" required />
        </app-field>
        <app-field label="direction.form.code" controlId="node-code">
          <input pInputText id="node-code" class="u-full u-bidi" [(ngModel)]="form.code" name="code" />
        </app-field>
        @if (form.kind === 'item') {
          <app-field label="direction.form.default_amount" controlId="node-amount">
            <p-inputnumber [locale]="'en-US'" inputId="node-amount" [(ngModel)]="form.default_amount" name="default_amount" mode="decimal" [minFractionDigits]="2" styleClass="u-full" />
          </app-field>
          <app-field label="direction.form.parent" controlId="node-parent" [required]="true">
            <p-select [ariaLabelledBy]="'node-parent-label'" appendTo="body"
              inputId="node-parent"
              [options]="categoryOptions()"
              optionLabel="path"
              optionValue="id"
              [(ngModel)]="form.parent_id"
              name="expense_category_id"
              styleClass="u-full"
            required />
          </app-field>
        }
        <app-field label="direction.form.order" controlId="node-order" [required]="true">
          <p-inputnumber [locale]="'en-US'" inputId="node-order" [(ngModel)]="form.order" name="order" [min]="1" styleClass="u-full" required />
        </app-field>
        @if (form.kind === 'item') {
          <app-field label="direction.form.active" controlId="node-active">
            <p-checkbox [(ngModel)]="form.is_active" name="is_active" [binary]="true" inputId="node-active" />
          </app-field>
        }
      </div>
    </app-form-dialog>

    <!-- T3-30: the server refuses to delete a category with children/items or an item with expenses -->
    <app-confirm-delete #deleteDlg [path]="deletePath()" [entity]="deleteEntity()" (deleted)="data.reload()" />
  `,
})
export class DirectionListPage {
  private http = inject(HttpClient);
  private api = inject(ApiClient);
  private toast = inject(ToastService);

  readonly deleteDlg = viewChild.required(ConfirmDeleteComponent);

  dialogOpen = false;
  sending = signal(false);
  form = { id: null as number | null, kind: 'category' as 'category' | 'item', name: '', code: '', parent_id: null as number | null, order: 1, default_amount: null as number | null, is_active: true, description: null as string | null };

  deletePath = signal('');
  deleteEntity = signal('');

  /** the tree table (T4-21) — no column sorts (W4): a tree reads parent under child, not column by column */
  readonly columns: TableColumn[] = [
    { field: 'name', header: 'common.name', sortable: false },
    { field: 'code', header: 'direction.form.code', sortable: false },
    { field: 'level', header: 'direction.list.col_level', sortable: false },
    { field: 'items_count', header: 'direction.list.col_items', sortable: false },
    { field: 'default_amount', header: 'direction.form.default_amount', sortable: false, numeric: true },
    { field: 'spent', header: 'direction.list.col_spent', sortable: false, numeric: true },
    { field: 'is_active', header: 'direction.list.col_active', sortable: false },
    { field: 'actions', header: 'common.actions' },
  ];

  /** collapsed category keys ("category:<id>") — parents whose subtree is hidden */
  readonly collapsed = signal<ReadonlySet<string>>(new Set<string>());

  data = resource<DirectionsData, unknown>({
    loader: () => firstValueFrom(this.http.get<ItemResponse<DirectionsData>>('/expense-items')).then((r) => r.data),
  });

  /** (data.hasValue() ? data.value() : null) throws on an errored resource — null keeps the template alive */
  readonly safeValue = computed(() => {
    try {
      return this.data.value() ?? null;
    } catch {
      return null;
    }
  });

  /** T4-20: a non-throwing resource view — raw ResourceRef.value() throws on a failed load */
  readonly pageResource: LoadableResource = {
    value: () => this.safeValue() ?? undefined,
    error: () => {
      try {
        return this.data.error();
      } catch {
        return undefined;
      }
    },
    isLoading: () => this.data.isLoading(),
    reload: () => {
      this.data.reload();
    },
  };

  isEmpty = (): boolean => this.safeValue() !== null && this.visibleNodes().length === 0;

  /** item-parent choices: every category, labeled with its full path */
  categoryOptions(): { id: number; path: string }[] {
    const d = this.safeValue();
    return (d?.categories ?? []).map((c) => ({ id: c.id, path: c.path }));
  }

  /** every category's id */
  private readonly categoryIds = computed<ReadonlySet<number>>(() => new Set((this.safeValue()?.categories ?? []).map((c) => c.id)));

  /**
   * An item whose category no longer exists. It has no place in the tree: no
   * chevron, nothing to collapse, and — its path being its own name — the sort
   * used to put such items in front of the whole tree. With more of them than
   * one page holds, the first page showed no category at all, and expand and
   * collapse looked dead. They now come after the tree, marked.
   */
  isOrphan(node: FlatNode): boolean {
    return node.kind === 'item' && (node.parent_id === null || !this.categoryIds().has(node.parent_id));
  }

  /** every node (categories + items): the tree in path order, then the items without a category */
  readonly flatNodes = computed<FlatNode[]>(() => {
    const d = this.safeValue();
    if (!d) {
      return [];
    }
    const cats: FlatNode[] = d.categories.map((c) => ({ ...c, itemsCount: c.items_count, isActive: c.is_active }));
    const items: FlatNode[] = d.items.map((i) => ({ ...i, itemsCount: 0, isActive: i.is_active }));
    const after = (n: FlatNode): number => (this.isOrphan(n) ? 1 : 0);
    return [...cats, ...items].sort((a, b) => after(a) - after(b) || a.path.localeCompare(b.path, 'ar'));
  });

  /** direct-children count per category id (child categories + items) */
  readonly childCounts = computed<Map<number, number>>(() => {
    const counts = new Map<number, number>();
    for (const n of this.flatNodes()) {
      if (n.parent_id !== null) {
        counts.set(n.parent_id, (counts.get(n.parent_id) ?? 0) + 1);
      }
    }
    return counts;
  });

  /** nodes the user sees: everything whose ancestors are all expanded */
  readonly visibleNodes = computed<FlatNode[]>(() => {
    const collapsed = this.collapsed();
    if (collapsed.size === 0) {
      return this.flatNodes();
    }
    const categoriesById = new Map((this.safeValue()?.categories ?? []).map((c) => [c.id, c]));
    const isHidden = (n: FlatNode): boolean => {
      let parentId = n.parent_id ?? null;
      while (parentId !== null) {
        if (collapsed.has(`category:${parentId}`)) {
          return true;
        }
        parentId = categoriesById.get(parentId)?.parent_id ?? null;
      }
      return false;
    };
    return this.flatNodes().filter((n) => !isHidden(n));
  });

  isCollapsed(categoryId: number): boolean {
    return this.collapsed().has(`category:${categoryId}`);
  }

  /** collapse/expand one parent's subtree */
  toggleNode(categoryId: number): void {
    const key = `category:${categoryId}`;
    const next = new Set(this.collapsed());
    if (next.has(key)) {
      next.delete(key);
    } else {
      next.add(key);
    }
    this.collapsed.set(next);
  }

  /** collapse/expand every parent that has children */
  setAllCollapsed(collapsed: boolean): void {
    if (!collapsed) {
      this.collapsed.set(new Set<string>());
      return;
    }
    const keys = this.flatNodes()
      .filter((n) => n.kind === 'category' && (this.childCounts().get(n.id) ?? 0) > 0)
      .map((n) => `category:${n.id}`);
    this.collapsed.set(new Set(keys));
  }

  formTitle(): string {
    return this.form.kind === 'item'
      ? (this.form.id ? 'direction.form.edit_item' : 'direction.form.new_item')
      : (this.form.id ? 'direction.form.edit_category' : 'direction.form.new_category');
  }

  /** T4-24: add child / edit / toggle item status / delete */
  actionsFor(node: FlatNode): RowActionItem[] {
    return [
      {
        icon: 'plus',
        label: 'direction.list.add_child',
        handler: () => { this.newNode(node.id, 'category'); },
        visible: node.kind === 'category' && (node.level ?? 1) < 3,
      },
      {
        icon: 'tag',
        label: 'direction.form.new_item',
        handler: () => { this.newNode(node.id, 'item'); },
        visible: node.kind === 'category',
      },
      { icon: 'pencil', label: 'common.edit', handler: () => { this.editNode(node); } },
      { icon: 'check', label: 'direction.list.toggle_active', handler: () => { this.toggleStatus(node); }, visible: node.kind === 'item' },
      { icon: 'trash', label: 'common.delete', severity: 'danger', handler: () => { this.openDelete(node); } },
    ];
  }

  newNode(parentId: number | null, kind: 'category' | 'item'): void {
    this.form = { id: null, kind, name: '', code: '', parent_id: parentId, order: 1, default_amount: null, is_active: true, description: null };
    this.dialogOpen = true;
  }

  editNode(node: { id: number; kind: string; name: string; code: string | null; is_active: boolean; order: number; default_amount?: string | null; parent_id?: number | null; description?: string | null }): void {
    this.form = {
      id: node.id,
      kind: node.kind === 'item' ? 'item' : 'category',
      name: node.name,
      code: node.code ?? '',
      parent_id: node.parent_id ?? null,
      order: node.order,
      default_amount: node.default_amount ? parseFloat(node.default_amount) : null,
      is_active: node.is_active,
      description: node.description ?? null,
    };
    this.dialogOpen = true;
  }

  /** N-06: the item whose status is being toggled (its id, or null) — a toggle sent twice ends where it started */
  toggling = signal<number | null>(null);

  /** POST /expense-items/{id}/toggle-status — items only (T3-30) */
  toggleStatus(node: { id: number }): void {
    if (this.toggling() !== null) {
      return;
    }
    this.toggling.set(node.id);
    void firstValueFrom(this.api.action(`/expense-items/${node.id}/toggle-status`))
      .then((res) => {
        this.toast.success(res.message);
        reloadList(this.data);
      })
      .catch((err: unknown) => {
        this.toast.apiError((err as HttpErrorResponse).error?.message ?? 'errors.generic', (err as HttpErrorResponse).error?.code);
      })
      .finally(() => { this.toggling.set(null); });
  }

  openDelete(node: { id: number; kind: string; name: string }): void {
    const base = node.kind === 'item' ? 'expense-items' : 'expense-categories';
    this.deletePath.set(`/${base}/${node.id}/delete`);
    this.deleteEntity.set(node.name);
    this.deleteDlg().open();
  }

  save(): void {
    if (this.sending()) {
      return;
    }
    this.sending.set(true);
    const isItem = this.form.kind === 'item';
    const base = isItem ? 'expense-items' : 'expense-categories';
    const body: Record<string, unknown> = {
      name: this.form.name,
      code: this.form.code || null,
      order: this.form.order,
    };
    if (isItem) {
      // the API requires expense_category_id on item create AND update
      body.expense_category_id = this.form.parent_id;
      body.default_amount = this.form.default_amount;
      body.is_active = this.form.is_active;
    } else {
      // always sent: an update without them would move the category to the top level and clear its description
      body.parent_id = this.form.parent_id;
      body.description = this.form.description;
    }
    const id = this.form.id;
    const request$ = id
      ? this.http.post<ActionResponse>(`/${base}/${id}/update`, body)
      : this.http.post<ActionResponse>(`/${base}`, body);
    void firstValueFrom(request$)
      .then((res) => {
        this.sending.set(false);
        this.toast.success(res.message);
        this.dialogOpen = false;
        this.data.reload();
      })
      .catch((err: unknown) => {
        this.sending.set(false);
        this.toast.apiError((err as HttpErrorResponse).error?.message ?? 'errors.generic');
      });
  }
}
