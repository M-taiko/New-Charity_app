// Employee list (plan 20) — async-page states (T4-20) + row actions linking
// every employee to their salary history and the edit form (T4-04.4). No
// delete action: no employee-delete endpoint exists in the API.
import { ChangeDetectionStrategy, Component, computed, inject, resource, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { SectionNavComponent } from '@shared/ui/section-nav/section-nav.component';
import { AsyncPageComponent } from '@shared/ui/async-page/async-page.component';
import { DataTableComponent, TableCellDirective } from '@shared/ui/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/ui/empty-state/empty-state.component';
import { RowActionsComponent } from '@shared/ui/row-actions/row-actions.component';
import type { RowActionItem } from '@shared/ui/row-actions/row-actions.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { apiFilterDefs, filterParams, type TableQuery } from '@shared/lib/table-filters';
import { reloadList } from '@shared/lib/list-state';
import { ActionButtonComponent } from '@shared/ui/actions/action-button.component';
import { DatetimeCellComponent } from '@shared/ui/datetime-cell/datetime-cell.component';
import { CanDirective } from '@core/permissions/permissions';
import type { ListResponse } from '@shared/models/api.models';
import { StatusStampComponent } from '@shared/ui/status-stamp/status-stamp.component';

interface Row {
  id: number;
  name: string | null;
  department: string | null;
  job_title: string | null;
  hire_date: string | null;
  salary: string;
  status: string;
}

/** hr.employees.title (plan 20). */
@Component({
  selector: 'app-employees-page',
  standalone: true,
  imports: [ActionButtonComponent, CanDirective, DatetimeCellComponent, StatusStampComponent, SectionNavComponent,
    TranslatePipe,
    PageHeaderComponent, AsyncPageComponent, DataTableComponent, TableCellDirective, 
    EmptyStateComponent, MoneyPipe, RowActionsComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header [title]="'hr.employees.title' | translate" accent="hr" iconName="briefcase">
      <div actions><app-action-button kind="create" label="hr.employees.add" size="small" [appCan]="'may_manage_hr'" [route]="['/hr/employees', 'new']" /></div>
    </app-page-header>

    <app-section-nav module="hr" />

    <app-async-page [resource]="data" variant="list">
      @if ((data.hasValue() ? data.value() : null); as page) {
        <app-data-table [phoneFirst]="['name', 'status', 'salary']"
        [exportQuery]="tableExportQuery()" listUrl="/hr/employees"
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
          <ng-template appCell="name" let-row>{{ row.name ?? '—' }}</ng-template>
          <ng-template appCell="department" let-row>{{ row.department ?? '—' }}</ng-template>
          <ng-template appCell="job_title" let-row>{{ row.job_title ?? '—' }}</ng-template>
          <ng-template appCell="hire_date" let-row>@if (row.hire_date) { <app-datetime-cell [value]="row.hire_date" [withTime]="false" /> } @else { — }</ng-template>
          <ng-template appCell="salary" let-row><span class="u-bidi">{{ row.salary | money: false }}</span></ng-template>
          <ng-template appCell="status" let-row><app-status-stamp [status]="row.status" namespace="employee_status" /></ng-template>
          <ng-template appCell="actions" let-row><app-row-actions [actions]="actionsFor(row)" /></ng-template>
          <div empty>
            <app-empty-state [title]="'hr.employees.empty' | translate" [text]="'common.no_data' | translate" accent="hr" iconName="briefcase" />
          </div>
        </app-data-table>
      }
    </app-async-page>
  `,
})
export class EmployeesPage {
  private http = inject(HttpClient);

  readonly tableKey = 'employees.component';

  readonly columns = [
    { field: 'name', header: 'hr.employees.col_name', sortable: true },
    { field: 'department', header: 'hr.employees.col_department', sortable: true },
    { field: 'job_title', header: 'hr.employees.col_title', sortable: true },
    { field: 'hire_date', header: 'hr.employees.hire_date', sortable: true },
    { field: 'salary', header: 'hr.salaries.detail.base', sortable: true, numeric: true },
    { field: 'status', header: 'common.status', sortable: true },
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

  params = signal({ page: 1, per_page: 25, q: '', status: 'all', sort: '' });

  data = resource<ListResponse<Row>, { page: number; per_page: number; q: string; status: string }>({
    loader: () =>
      firstValueFrom(this.http.get<ListResponse<Row>>('/hr/employees', { params: { ...cleanParams(this.params()), ...filterParams(this.filterBag) } })),
  });

  /** T4-04.4: salary history (real route /hr/employees/:id/salaries) + edit form */
  actionsFor(row: Row): RowActionItem[] {
    return [
      { icon: 'history', label: 'hr.salaries.history_title', route: ['/hr/employees', row.id, 'salaries'] },
      { icon: 'pencil', label: 'common.edit', route: ['/hr/employees', row.id, 'edit'] },
    ];
  }

  /** the filters the endpoint declares: status and department */
  readonly metaFilters = computed(() => apiFilterDefs(this.data.value()?.meta));
  private filterBag: Record<string, unknown> = {};

  /** the search, the filters, the sort and the page all reach the server */
  onQuery(query: TableQuery): void {
    this.filterBag = query.filters;
    this.params.update((p) => ({ ...p, page: query.page, per_page: query.perPage, sort: query.sort, q: query.q }));
    reloadList(this.data);
  }
}

function cleanParams(params: Record<string, unknown>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== '' && value !== 'all') {
      result[key] = String(value);
    }
  }
  return result;
}
