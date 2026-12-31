// hr.kpi.title (plan 20). T4-20: async-page states; T4-23: dialog fields via
// app-field.
import { ActionButtonComponent } from '@shared/ui/actions/action-button.component';
import { ChangeDetectionStrategy, Component, inject, resource, signal, computed } from '@angular/core';
import { CanDirective } from '@core/permissions/permissions';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { HttpClient } from '@angular/common/http';
import type { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { InputNumberModule } from 'primeng/inputnumber';
import { ToastService } from '@core/errors/toast.service';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { SectionNavComponent } from '@shared/ui/section-nav/section-nav.component';
import { AsyncPageComponent } from '@shared/ui/async-page/async-page.component';
import { DataTableComponent, TableCellDirective } from '@shared/ui/data-table/data-table.component';
import { apiFilterDefs, filterParams, type TableQuery } from '@shared/lib/table-filters';
import { reloadList } from '@shared/lib/list-state';
import { EmptyStateComponent } from '@shared/ui/empty-state/empty-state.component';
import { FieldComponent } from '@shared/ui/field/field.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import type { ListResponse, ActionResponse } from '@shared/models/api.models';
import { FormDialogComponent } from '@shared/ui/form-dialog/form-dialog.component';

import { DatePickerModule } from 'primeng/datepicker';
import { DatetimePipe } from '@shared/pipes/datetime.pipe';
import { toIsoDate } from '@shared/lib/date';

interface Row {
  id: number;
  employee: string | null;
  name: string;
  target: string;
  actual: string;
  percentage: number;
  period_start: string | null;
  period_end: string | null;
}

/** hr.kpi.title (plan 20). */
@Component({
  selector: 'app-kpi-page',
  standalone: true,
  imports: [ActionButtonComponent, CanDirective, SectionNavComponent,
    TranslatePipe, FormsModule,
    InputTextModule, SelectModule, InputNumberModule, DatePickerModule, DatetimePipe,
    PageHeaderComponent, AsyncPageComponent, DataTableComponent, TableCellDirective, 
    EmptyStateComponent, MoneyPipe, FormDialogComponent, FieldComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header [title]="'hr.kpi.title' | translate" accent="hr" iconName="briefcase">
      <div actions><app-action-button kind="create" label="hr.kpi.add" size="small" [appCan]="'may_manage_hr'" (action)="dialogOpen.set(true)" /></div>
    </app-page-header>

    <app-section-nav module="hr" />

    <app-async-page [resource]="data" variant="list">
      @if ((data.hasValue() ? data.value() : null); as page) {
        <app-data-table
        [exportQuery]="tableExportQuery()" listUrl="/hr/kpi"
        [phoneFirst]="['employee', 'name', 'target']"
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
          <ng-template appCell="employee" let-row>{{ row.employee ?? '—' }}</ng-template>
          <ng-template appCell="name" let-row>{{ row.name ?? '—' }}</ng-template>
          <ng-template appCell="target" let-row><span class="u-bidi">{{ row.target | money: false }}</span></ng-template>
          <ng-template appCell="actual" let-row><span class="u-bidi">{{ row.actual | money: false }}</span></ng-template>
          <ng-template appCell="percentage" let-row><span class="u-bidi">{{ row.percentage }}%</span></ng-template>
          <ng-template appCell="period_end" let-row><span class="u-bidi">{{ row.period_start | datetime: false }} - {{ row.period_end | datetime: false }}</span></ng-template>
          <ng-template appCell="level" let-row>
            <span class="stamp" [class.stamp--success]="row.percentage >= 90" [class.stamp--info]="row.percentage >= 75 && row.percentage < 90"
              [class.stamp--pending]="row.percentage >= 60 && row.percentage < 75" [class.stamp--danger]="row.percentage < 60">{{ levelOf(row.percentage) | translate }}</span>
          </ng-template>
          <div empty>
            <app-empty-state [title]="'hr.kpi.empty' | translate" [text]="'common.no_data' | translate" accent="hr" iconName="briefcase" />
          </div>
        </app-data-table>
      }
    </app-async-page>

    <app-form-dialog [header]="'hr.kpi.add' | translate" [submitLabel]="'common.save' | translate" [(visible)]="dialogOpen" [sending]="sending()" (submit)="submit()">
      <div class="u-column u-gap-3">
        <app-field label="hr.employees.user" controlId="kpi-emp" [required]="true">
          <p-select [ariaLabelledBy]="'kpi-emp-label'" appendTo="body" inputId="kpi-emp" [options]="employees" optionLabel="name" optionValue="id" [(ngModel)]="form.employee_id" name="employee_id" styleClass="u-full" required />
        </app-field>
        <app-field label="hr.kpi.name" controlId="kpi-name" [required]="true">
          <input pInputText id="kpi-name" [(ngModel)]="form.metric_name" name="metric_name" class="u-full" required />
        </app-field>
        <app-field label="hr.kpi.target" controlId="kpi-target" [required]="true">
          <p-inputnumber [locale]="'en-US'" inputId="kpi-target" [(ngModel)]="form.target_value" name="target_value" mode="decimal" styleClass="u-full" required />
        </app-field>
        <app-field label="hr.kpi.actual" controlId="kpi-actual" [required]="true">
          <p-inputnumber [locale]="'en-US'" inputId="kpi-actual" [(ngModel)]="form.actual_value" name="actual_value" mode="decimal" styleClass="u-full" required />
        </app-field>
        <app-field label="hr.kpi.period_start" controlId="kpi-from" [required]="true">
          <p-datepicker appendTo="body" inputId="kpi-from" name="period_start" [(ngModel)]="form.period_start" [showIcon]="true" required styleClass="u-full" />
        </app-field>
        <app-field label="hr.kpi.period_end" controlId="kpi-to" [required]="true" [error]="periodError() ? ('hr.kpi.period_error' | translate) : null">
          <p-datepicker appendTo="body" inputId="kpi-to" name="period_end" [(ngModel)]="form.period_end" [showIcon]="true" required styleClass="u-full" />
        </app-field>
      </div>
    </app-form-dialog>
  `,
})
export class KpiPage {
  private http = inject(HttpClient);
  private toast = inject(ToastService);

  readonly tableKey = 'kpi.component';

  readonly columns = [
    { field: 'employee', header: 'hr.kpi.col_employee', sortable: true },
    { field: 'name', header: 'hr.kpi.col_name', sortable: true },
    { field: 'target', header: 'hr.kpi.col_target', sortable: true, numeric: true },
    { field: 'actual', header: 'hr.kpi.col_actual', sortable: true, numeric: true },
    { field: 'percentage', header: 'hr.kpi.col_percent', sortable: true },
    { field: 'period_end', header: 'hr.salaries.detail.period', sortable: false },
    { field: 'level', header: 'hr.kpi.level', sortable: false },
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
      firstValueFrom(this.http.get<ListResponse<Row>>('/hr/kpi', { params: { ...cleanParams(this.params()), ...filterParams(this.filterBag) } })),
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


  dialogOpen = signal(false);
  sending = signal(false);
  form = emptyKpi();
  readonly periodError = signal(false);

  /** the same four levels as the Blade page */
  levelOf(percentage: number): string {
    return percentage >= 90 ? 'hr.kpi.levels.excellent' : percentage >= 75 ? 'hr.kpi.levels.good' : percentage >= 60 ? 'hr.kpi.levels.fair' : 'hr.kpi.levels.weak';
  }

  employees: { id: number; name: string }[] = [];
  constructor() {
    void firstValueFrom(this.http.get<ListResponse<{ id: number; name: string | null }>>('/hr/employees', { params: { per_page: '100' } }))
      .then((page) => (this.employees = page.data.map((e) => ({ id: e.id, name: e.name ?? '#' + e.id }))));
  }

  submit(): void {
    if (this.sending()) {
      return;
    }
    if (this.form.employee_id === null || this.form.metric_name === '') { return; }
    const from = toIsoDate(this.form.period_start);
    const to = toIsoDate(this.form.period_end);
    this.periodError.set(from === null || to === null || to <= from);
    if (this.periodError()) { return; }
    this.sending.set(true);
    void firstValueFrom(this.http.post<ActionResponse>('/hr/kpi', { ...this.form, period_start: from, period_end: to })).then((res) => {
      this.sending.set(false);
      this.toast.success(res.message);
      this.dialogOpen.set(false);
      this.form = emptyKpi();
      this.data.reload();
    }).catch((err: unknown) => {
      this.sending.set(false);
      this.toast.apiError((err as HttpErrorResponse).error?.message ?? 'errors.generic');
    });
  }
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

/** the running month, first day to last */
function emptyKpi(): { employee_id: number | null; metric_name: string; target_value: number | null; actual_value: number | null; period_start: Date | null; period_end: Date | null } {
  const now = new Date();
  return {
    employee_id: null, metric_name: '', target_value: null, actual_value: null,
    period_start: new Date(now.getFullYear(), now.getMonth(), 1),
    period_end: new Date(now.getFullYear(), now.getMonth() + 1, 0),
  };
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
