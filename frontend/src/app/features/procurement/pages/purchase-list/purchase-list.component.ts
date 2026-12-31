// Purchase requests list (plan 20, T3-70 row actions).
// T4-20: async-page states; T4-24: shared row-actions component.
import { ActionButtonComponent } from '@shared/ui/actions/action-button.component';
import { ChangeDetectionStrategy, Component, inject, resource, signal, viewChild, computed } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { AsyncPageComponent } from '@shared/ui/async-page/async-page.component';
import { StatTileComponent } from '@shared/ui/stat-tile/stat-tile.component';
import { DataTableComponent, TableCellDirective } from '@shared/ui/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/ui/empty-state/empty-state.component';
import { ConfirmDeleteComponent } from '@shared/ui/confirm-delete/confirm-delete.component';
import { RowActionsComponent } from '@shared/ui/row-actions/row-actions.component';
import type { RowActionItem } from '@shared/ui/row-actions/row-actions.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import type { ListResponse } from '@shared/models/api.models';
import { EnumLabelPipe } from '@shared/pipes/enum-label.pipe';
import { StatusStampComponent } from '@shared/ui/status-stamp/status-stamp.component';
import { apiFilterDefs, filterParams, type TableQuery } from '@shared/lib/table-filters';
import { DatetimeCellComponent } from '@shared/ui/datetime-cell/datetime-cell.component';
import { reloadList } from '@shared/lib/list-state';

interface Row {
  id: number;
  title: string;
  category: string | null;
  priority: string;
  estimated_cost: string | null;
  can_delete: boolean;
  status: string;
  requested_by: string | null;
  created_at: string | null;
}

/** procurement.purchase.list_title (plan 20, T3-70 row actions). */
@Component({
  selector: 'app-purchase-list-page',
  standalone: true,
  imports: [ActionButtonComponent, StatusStampComponent, EnumLabelPipe, TranslatePipe,
    PageHeaderComponent, AsyncPageComponent, StatTileComponent, DataTableComponent, TableCellDirective, 
    EmptyStateComponent, ConfirmDeleteComponent, DatetimeCellComponent, MoneyPipe, RowActionsComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header [title]="'procurement.purchase.list_title' | translate" accent="procurement" iconName="shopping-cart">
      <div actions class="u-flex u-gap-2">
        <app-action-button kind="create" label="procurement.purchase.create" size="small" [route]="['/procurement/purchase/new']" />
      </div>
    </app-page-header>

    <app-async-page [resource]="data" variant="list">
      @if ((data.hasValue() ? data.value() : null); as page) {
        <div class="kpi-grid">
          <app-stat-tile [label]="'procurement.purchase.pending'" [value]="summaryValue('pending')" accent="procurement" iconName="shopping-cart" />
          <app-stat-tile [label]="'procurement.purchase.approved'" [value]="summaryValue('approved')" iconName="approved" accent="procurement" />
          <app-stat-tile [label]="'procurement.purchase.purchased'" [value]="summaryValue('purchased')" iconName="suppliers" accent="procurement" />
          <app-stat-tile [label]="'procurement.purchase.total_spent'" [value]="summaryValue('total_spent')" [money]="true" iconName="sum" accent="procurement" />
        </div>

        <app-data-table [phoneFirst]="['title', 'status', 'estimated_cost']"
        [exportQuery]="tableExportQuery()" listUrl="/purchase-requests"
          [tableKey]="tableKey"
          [columns]="columns"
          [rows]="page.data"
          [total]="page.meta.total"
          [perPage]="params().per_page"
          [loading]="data.isLoading()"
          [filters]="metaFilters()"
          [filtered]="pageFiltered"
          (clearFilters)="clearPageFilters()"
          (queryChange)="onQuery($event)"
        >
          <div toolbar class="u-flex u-gap-2 u-flex-wrap"></div>
          <ng-template appCell="title" let-row><span [attr.title]="row.title ?? ''" class="u-truncate">{{ row.title ?? '—' }}</span></ng-template>
          <ng-template appCell="category" let-row>{{ row.category | enumLabel: 'purchase_category' }}</ng-template>
          <ng-template appCell="priority" let-row><span class="stamp">{{ row.priority | enumLabel: 'priority' }}</span></ng-template>
          <ng-template appCell="estimated_cost" let-row><span class="u-bidi">{{ row.estimated_cost === null ? '—' : (row.estimated_cost | money: false) }}</span></ng-template>
          <ng-template appCell="status" let-row><app-status-stamp [status]="row.status" namespace="purchase_request" /></ng-template>
          <ng-template appCell="requested_by" let-row>{{ row.requested_by ?? '—' }}</ng-template>
          <ng-template appCell="created_at" let-row><app-datetime-cell [value]="row.created_at" [withTime]="false" /></ng-template>
          <ng-template appCell="actions" let-row><app-row-actions [actions]="actionsFor(row)" /></ng-template>
          <div empty>
            <!-- N-08: no request at all yet — the first one is one click away.
                 The button is for every signed-in user, because that is what
                 the server allows today (its store() checks no permission) -->
            <app-empty-state
              [title]="'procurement.purchase.empty_first' | translate"
              [hint]="'procurement.purchase.empty_first_hint' | translate"
              accent="procurement"
              iconName="shopping-cart"
              [actionLabel]="'procurement.purchase.create_first'"
              [actionRoute]="firstRequestRoute"
            />
          </div>
        </app-data-table>
      }
    </app-async-page>

    <app-confirm-delete #deleteDlg [path]="deletePath()" [entity]="deleteEntity()" (deleted)="data.reload()" />
  `,
})
export class PurchaseListPage {
  private http = inject(HttpClient);

  readonly deleteDlg = viewChild.required(ConfirmDeleteComponent);

  readonly tableKey = 'purchase-list.component';

  readonly columns = [
    { field: 'title', header: 'procurement.purchase.col_title', sortable: true },
    { field: 'category', header: 'procurement.purchase.col_category', sortable: true },
    { field: 'priority', header: 'procurement.purchase.col_priority', sortable: true },
    { field: 'estimated_cost', header: 'procurement.purchase.col_cost', sortable: true, numeric: true },
    { field: 'status', header: 'common.status', sortable: true },
    { field: 'requested_by', header: 'procurement.purchase.col_requester', sortable: true },
    { field: 'created_at', header: 'common.date', sortable: true, sortKey: 'date' },
    { field: 'actions', header: 'common.actions', sortable: false },
  ];


  /** the export replays EXACTLY the params this list was fetched with
   *  (minus paging) — the file always matches the table on screen */
  tableExportQuery(): Record<string, string> {
    const query = { ...cleanParams(this.params()), ...filterParams(this.filterBag) };
    delete query.page;
    delete query.per_page;
    return query;
  }

  params = signal({ page: 1, per_page: 25, q: '', status: 'all' });

  readonly metaFilters = computed(() => apiFilterDefs(this.data.hasValue() ? this.data.value().meta : null));
  private filterBag: Record<string, unknown> = {};

  deletePath = signal('');
  deleteEntity = signal('');

  data = resource<ListResponse<Row>, { page: number; per_page: number; q: string; status: string }>({
    loader: () =>
      firstValueFrom(this.http.get<ListResponse<Row>>('/purchase-requests', { params: { ...cleanParams(this.params()), ...filterParams(this.filterBag) } })),
  });

  actionsFor(row: Row): RowActionItem[] {
    return [
      { icon: 'eye', label: 'common.view', severity: 'info', route: ['/procurement/purchase', row.id] },
      {
        icon: 'trash',
        label: 'common.delete',
        severity: 'danger',
        visible: row.can_delete,
        handler: () => { this.openDelete(row); },
      },
    ];
  }

  openDelete(row: Row): void {
    this.deletePath.set(`/purchase-requests/${row.id}/delete`);
    this.deleteEntity.set(row.title);
    this.deleteDlg().open();
  }

  summaryValue(key: string): string {
    const value = this.data.value()?.meta.summary?.[key];
    return typeof value === 'number' || typeof value === 'string' ? String(value) : '0';
  }

  setParam(key: string, value: string): void {
    this.params.update((p) => ({ ...p, [key]: value, page: 1 }));
    reloadList(this.data);
  }

  onSearch(term: string): void { this.setParam('q', term); }

  /** N-08: where the empty state's call to action goes */
  readonly firstRequestRoute: readonly unknown[] = ['/procurement', 'purchase', 'new'];

  /** N-08: the status chips filter outside the table — the table must know, to say "no results" and not "no data" */
  pageFiltered = (): boolean => this.params().status !== 'all';

  /** N-08: the table's "clear the filters" clears the chips too */
  clearPageFilters(): void {
    if (this.params().status === 'all') {
      return;
    }
    this.params.update((p) => ({ ...p, status: 'all', page: 1 }));
    reloadList(this.data);
  }

  /**
   * N-08: the table's search box reaches the server. It used to be typed into
   * nothing: the table emitted its query and nobody listened. W1 (round 6): the
   * table announces each change once — the page, the page size and the sort
   * travel in the same query as the text.
   */
  onQuery(query: TableQuery): void {
    this.filterBag = query.filters;
    this.params.update((p) => ({ ...p, q: query.q, page: query.page, per_page: query.perPage, sort: query.sort }));
    reloadList(this.data);
  }

}

function cleanParams(params: Record<string, unknown>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === 'string' || typeof value === 'number') {
      if (value !== '' && value !== 'all') {
        result[key] = String(value);
      }
    }
  }
  return result;
}
