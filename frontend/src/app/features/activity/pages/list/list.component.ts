// activity.title (plan 20) — T4-20: async-page states.
import { ChangeDetectionStrategy, Component, inject, resource, signal, computed } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { EnumLabelPipe } from '@shared/pipes/enum-label.pipe';
import { AsyncPageComponent } from '@shared/ui/async-page/async-page.component';
import { DataTableComponent, TableCellDirective } from '@shared/ui/data-table/data-table.component';
import { apiFilterDefs, filterParams, type TableQuery } from '@shared/lib/table-filters';
import { reloadList } from '@shared/lib/list-state';
import { EmptyStateComponent } from '@shared/ui/empty-state/empty-state.component';
import type { ListResponse } from '@shared/models/api.models';
import { DatetimeCellComponent } from '@shared/ui/datetime-cell/datetime-cell.component';

interface Row {
  id: number;
  user: string | null;
  event: string;
  event_label?: string;
  subject_label: string | null;
  subject_id: number | null;
  user_role: string | null;
  ip_address: string | null;
  subject_type: string | null;
  description: string | null;
  created_at: string | null;
}

/** activity.title (plan 20). */
@Component({
  selector: 'app-list-page',
  standalone: true,
  imports: [EnumLabelPipe, DatetimeCellComponent, 
    TranslatePipe,
    PageHeaderComponent, AsyncPageComponent, DataTableComponent, TableCellDirective, 
    EmptyStateComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header [title]="'activity.title' | translate" accent="tasks" iconName="activity" />

    <app-async-page [resource]="data" variant="list">
      @if ((data.hasValue() ? data.value() : null); as page) {
        <app-data-table
        [exportQuery]="tableExportQuery()" listUrl="/activity-logs"
        [phoneFirst]="['created_at', 'event']"
          [tableKey]="tableKey"
          [columns]="columns"
          [rows]="page.data"
          [total]="page.meta.total"
          [perPage]="params().per_page"
          [loading]="data.isLoading()"
          [filters]="metaFilters()"
          (queryChange)="onQuery($event)"
        >
          <div toolbar class="u-flex u-gap-2 u-flex-wrap"></div>
          <ng-template appCell="created_at" let-row><app-datetime-cell [value]="row.created_at" /></ng-template>
          <ng-template appCell="user" let-row>
            {{ row.user ?? '—' }}
            @if (row.user_role) { <div class="u-small u-muted">{{ row.user_role }}</div> }
          </ng-template>
          <ng-template appCell="ip_address" let-row><span class="u-bidi u-small">{{ row.ip_address ?? '—' }}</span></ng-template>
          <ng-template appCell="event" let-row>{{ row.event_label ?? (row.event | enumLabel: 'activity_event') }}</ng-template>
          <ng-template appCell="subject" let-row>
            @if (row.subject_label) { {{ row.subject_label }} @if (row.subject_id) { <span class="u-bidi u-muted u-small">#{{ row.subject_id }}</span> } } @else { — }
          </ng-template>
          <ng-template appCell="description" let-row>{{ row.description ?? '—' }}</ng-template>
          <div empty>
            <app-empty-state [title]="'activity.empty' | translate" [text]="'common.no_data' | translate" />
          </div>
        </app-data-table>
      }
    </app-async-page>
  `,
})
export class ActivityListPage {
  private http = inject(HttpClient);

  readonly tableKey = 'list.component';

  readonly columns = [
    { field: 'created_at', header: 'activity.col_time', sortable: true },
    { field: 'user', header: 'activity.col_user', sortable: true },
    { field: 'event', header: 'activity.col_event', sortable: true },
    { field: 'subject', header: 'activity.col_subject', sortable: false },
    { field: 'description', header: 'activity.col_description', sortable: true },
    { field: 'ip_address', header: 'activity.col_ip', sortable: false },
  ];


  /** the export replays EXACTLY the params this list was fetched with
   *  (minus paging) — the file always matches the table on screen */
  tableExportQuery(): Record<string, string> {
    const query = { ...cleanParams(this.params()), ...filterParams(this.filterBag) };
    delete query.page;
    delete query.per_page;
    return query;
  }

  params = signal({ page: 1, per_page: 25, sort: '', q: '', status: 'all' });

  data = resource<ListResponse<Row>, { page: number; per_page: number; q: string; status: string }>({
    loader: () =>
      firstValueFrom(this.http.get<ListResponse<Row>>('/activity-logs', { params: { ...cleanParams(this.params()), ...filterParams(this.filterBag) } })),
  });

  summaryValue(key: string): string {
    const value = this.data.value()?.meta.summary?.[key];
    return typeof value === 'number' || typeof value === 'string' ? String(value) : '0';
  }

  setParam(key: string, value: string): void {
    this.params.update((p) => ({ ...p, [key]: value, page: 1 }));
    this.data.reload();
  }

  onSearch(term: string): void { this.setParam('q', term); }

  /** the filters the endpoint declares */
  readonly metaFilters = computed(() => apiFilterDefs(this.data.hasValue() ? this.data.value().meta : null));
  private filterBag: Record<string, unknown> = {};

  /** the search, the filters, the sort and the page all reach the server */
  onQuery(query: TableQuery): void {
    this.filterBag = query.filters;
    this.params.update((p) => ({ ...p, page: query.page, per_page: query.perPage, sort: query.sort, q: query.q }));
    reloadList(this.data);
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
