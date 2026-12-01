// Maintenance requests list (plan 20, T3-71 row actions).
// T4-20: async-page states; T4-24: shared row-actions component.
import { ChangeDetectionStrategy, Component, inject, resource, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { AuthService } from '@core/auth/auth.service';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { AsyncPageComponent } from '@shared/ui/async-page/async-page.component';
import { StatTileComponent } from '@shared/ui/stat-tile/stat-tile.component';
import { DataTableComponent, TableCellDirective } from '@shared/ui/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/ui/empty-state/empty-state.component';
import { ConfirmDeleteComponent } from '@shared/ui/confirm-delete/confirm-delete.component';
import { RowActionsComponent } from '@shared/ui/row-actions/row-actions.component';
import type { RowActionItem } from '@shared/ui/row-actions/row-actions.component';
import type { ListResponse } from '@shared/models/api.models';
import { EnumLabelPipe } from '@shared/pipes/enum-label.pipe';
import { StatusStampComponent } from '@shared/ui/status-stamp/status-stamp.component';

interface Row {
  id: number;
  title: string;
  location: string | null;
  priority: string;
  status: string;
  reported_by: string | null;
  assigned_to: string | null;
  created_at: string | null;
}

/** procurement.maintenance.list_title (plan 20, T3-71 row actions). */
@Component({
  selector: 'app-maintenance-list-page',
  standalone: true,
  imports: [ StatusStampComponent, EnumLabelPipe,TranslatePipe, RouterLink, ButtonModule,
    PageHeaderComponent, AsyncPageComponent, StatTileComponent, DataTableComponent, TableCellDirective, 
    EmptyStateComponent, ConfirmDeleteComponent, RowActionsComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header [title]="'procurement.maintenance.list_title' | translate" accent="procurement" iconName="shopping-cart">
      <div actions class="u-flex u-gap-2">
        <p-button [label]="'procurement.maintenance.create' | translate" size="small" routerLink="/procurement/maintenance/new" />
      </div>
    </app-page-header>

    <app-async-page [resource]="data" variant="list">
      @if ((data.hasValue() ? data.value() : null); as page) {
        <div class="kpi-grid">
          <app-stat-tile [label]="'procurement.maintenance.pending'" [value]="summaryValue('pending')" accent="procurement" iconName="shopping-cart" />
          <app-stat-tile [label]="'procurement.maintenance.in_progress'" [value]="summaryValue('in_progress')" iconName="inProgress" accent="procurement" />
          <app-stat-tile [label]="'procurement.maintenance.resolved'" [value]="summaryValue('resolved')" iconName="approved" accent="procurement" />
        </div>

        <app-data-table [phoneFirst]="['title', 'status']"
        [exportQuery]="tableExportQuery()" listUrl="/maintenance-requests"
          [tableKey]="tableKey"
          [columns]="columns"
          [rows]="page.data"
          [total]="page.meta.total"
          [perPage]="params().per_page"
          [loading]="data.isLoading()"
          (pageChange)="onPage($event)"
        >
          <div toolbar class="u-flex u-gap-2 u-flex-wrap"></div>
          <ng-template appCell="title" let-row>{{ row.title ?? '—' }}</ng-template>
          <ng-template appCell="location" let-row>{{ row.location ?? '—' }}</ng-template>
          <ng-template appCell="priority" let-row><span class="stamp">{{ row.priority | enumLabel: 'priority' }}</span></ng-template>
          <ng-template appCell="status" let-row><app-status-stamp [status]="row.status" namespace="maintenance_request" /></ng-template>
          <ng-template appCell="reported_by" let-row>{{ row.reported_by ?? '—' }}</ng-template>
          <ng-template appCell="actions" let-row><app-row-actions [actions]="actionsFor(row)" /></ng-template>
          <div empty>
            <app-empty-state [title]="'procurement.maintenance.empty' | translate" [text]="'common.no_data' | translate" accent="procurement" iconName="shopping-cart" />
          </div>
        </app-data-table>
      }
    </app-async-page>

    <app-confirm-delete #deleteDlg [path]="deletePath()" [entity]="deleteEntity()" (deleted)="data.reload()" />
  `,
})
export class MaintenanceListPage {
  private http = inject(HttpClient);
  readonly auth = inject(AuthService);

  readonly deleteDlg = viewChild.required(ConfirmDeleteComponent);

  readonly tableKey = 'maintenance-list.component';

  readonly columns = [
    { field: 'title', header: 'procurement.maintenance.col_title', sortable: true },
    { field: 'location', header: 'procurement.maintenance.col_location', sortable: true },
    { field: 'priority', header: 'procurement.maintenance.col_priority', sortable: true },
    { field: 'status', header: 'common.status', sortable: true },
    { field: 'reported_by', header: 'procurement.maintenance.col_reporter', sortable: true },
    { field: 'actions', header: 'common.actions', sortable: false },
  ];


  /** the export replays EXACTLY the params this list was fetched with
   *  (minus paging) — the file always matches the table on screen */
  tableExportQuery(): Record<string, string> {
    const query = cleanParams(this.params());
    delete query.page;
    delete query.per_page;
    return query;
  }

  params = signal({ page: 1, per_page: 25, q: '', status: 'all' });

  deletePath = signal('');
  deleteEntity = signal('');

  data = resource<ListResponse<Row>, { page: number; per_page: number; q: string; status: string }>({
    loader: () =>
      firstValueFrom(this.http.get<ListResponse<Row>>('/maintenance-requests', { params: cleanParams(this.params()) })),
  });

  /** T3-71: view + managers-only remove (mirrors the sibling purchase rule) */
  actionsFor(row: Row): RowActionItem[] {
    return [
      { icon: 'eye', label: 'common.view', severity: 'info', route: ['/procurement/maintenance', row.id] },
      {
        icon: 'trash',
        label: 'common.delete',
        severity: 'danger',
        visible: this.auth.can('may_manage_procurement'),
        handler: () => { this.openDelete(row); },
      },
    ];
  }

  /** T3-71: managers can remove a request (mirrors the sibling purchase rule) */
  openDelete(row: Row): void {
    this.deletePath.set(`/maintenance-requests/${row.id}/delete`);
    this.deleteEntity.set(row.title);
    this.deleteDlg().open();
  }

  summaryValue(key: string): string {
    const value = this.data.value()?.meta.summary?.[key];
    return typeof value === 'number' || typeof value === 'string' ? String(value) : '0';
  }

  setParam(key: string, value: string): void {
    this.params.update((p) => ({ ...p, [key]: value, page: 1 }));
    this.data.reload();
  }

  onSearch(term: string): void { this.setParam('q', term); }

  onPage(event: { page: number; per_page: number; sort?: string }): void {
    // p-table re-emits onLazyLoad on every render — only reload on real changes
    const current = this.params();
    const sort = event.sort ?? '';
    if (current.page === event.page && current.per_page === event.per_page && (current as { sort?: string }).sort === sort) {
      return;
    }
    this.params.update((p) => ({ ...p, page: event.page, per_page: event.per_page, sort }));
    this.data.reload();
  }
}

function cleanParams(params: Record<string, string | number>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== '' && value !== 'all') {
      result[key] = String(value);
    }
  }
  return result;
}
