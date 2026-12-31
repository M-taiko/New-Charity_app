// hr.attendance.title (plan 20). T3-91: month/year filter (defaults = the
// current month/year) reloading the list through the API's month & year query
// params (Api\V1\HrController@attendance). The Blade "delete employee" button
// is a stub with no route and is intentionally NOT implemented.
// T4-20: async-page states; T4-23: dialog fields via app-field.
import { ActionButtonComponent } from '@shared/ui/actions/action-button.component';
import { ChangeDetectionStrategy, Component, inject, resource, signal, computed } from '@angular/core';
import { CanDirective } from '@core/permissions/permissions';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { HttpClient } from '@angular/common/http';
import type { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { SelectModule } from 'primeng/select';
import { ToastService } from '@core/errors/toast.service';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { SectionNavComponent } from '@shared/ui/section-nav/section-nav.component';
import { AsyncPageComponent } from '@shared/ui/async-page/async-page.component';
import { DataTableComponent, TableCellDirective } from '@shared/ui/data-table/data-table.component';
import { apiFilterDefs, filterParams, type TableQuery } from '@shared/lib/table-filters';
import { reloadList } from '@shared/lib/list-state';
import { EmptyStateComponent } from '@shared/ui/empty-state/empty-state.component';
import { FieldComponent } from '@shared/ui/field/field.component';
import { EnumLabelPipe } from '@shared/pipes/enum-label.pipe';
import type { ListResponse, ActionResponse } from '@shared/models/api.models';
import { FormDialogComponent } from '@shared/ui/form-dialog/form-dialog.component';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';
import { toIsoDate } from '@shared/lib/date';
import { DatetimeCellComponent } from '@shared/ui/datetime-cell/datetime-cell.component';

interface Row {
  id: number;
  employee: string | null;
  date: string | null;
  check_in: string | null;
  check_out: string | null;
  status: string;
}

/** hr.attendance.title (plan 20). */
@Component({
  selector: 'app-attendance-page',
  standalone: true,
  imports: [ActionButtonComponent, CanDirective, DatetimeCellComponent, SectionNavComponent,
    TranslatePipe, FormsModule, SelectModule, DatePickerModule, InputTextModule,
    PageHeaderComponent, AsyncPageComponent, DataTableComponent, TableCellDirective, 
    EmptyStateComponent, EnumLabelPipe,
    FormDialogComponent, FieldComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header [title]="'hr.attendance.title' | translate" accent="hr" iconName="briefcase">
      <div actions><app-action-button kind="create" label="hr.attendance.add" size="small" [appCan]="'may_manage_hr'" (action)="dialogOpen.set(true)" /></div>
    </app-page-header>

    <app-section-nav module="hr" />

    <app-async-page [resource]="data" variant="list">
      @if ((data.hasValue() ? data.value() : null); as page) {
        <app-data-table [phoneFirst]="['employee', 'status']"
        [exportQuery]="tableExportQuery()" listUrl="/hr/attendance"
          [tableKey]="tableKey"
          [columns]="columns"
          [rows]="page.data"
          [total]="page.meta.total"
          [perPage]="params().per_page"
          [loading]="data.isLoading()"
          [filters]="metaFilters()"
          (queryChange)="onQuery($event)"
        >
          <div toolbar class="u-flex u-gap-2 u-flex-wrap">
            <app-field label="hr.attendance.month" controlId="att-filter-month" class="u-m-0">
              <p-select [ariaLabelledBy]="'att-filter-month-label'" inputId="att-filter-month" appendTo="body" [options]="monthOptions" optionLabel="label" optionValue="value" [ngModel]="params().month" name="month" (ngModelChange)="setParam('month', $event)" styleClass="u-full" />
            </app-field>
            <app-field label="hr.attendance.year" controlId="att-filter-year" class="u-m-0">
              <p-select [ariaLabelledBy]="'att-filter-year-label'" inputId="att-filter-year" appendTo="body" [options]="yearOptions" optionLabel="label" optionValue="value" [ngModel]="params().year" name="year" (ngModelChange)="setParam('year', $event)" styleClass="u-full" />
            </app-field>
          </div>
          <ng-template appCell="employee" let-row>{{ row.employee ?? '—' }}</ng-template>
          <ng-template appCell="date" let-row><app-datetime-cell [value]="row.date" [withTime]="false" /></ng-template>
          <ng-template appCell="check_in" let-row><span class="u-bidi">{{ row.check_in?.slice(0, 5) ?? '—' }}</span></ng-template>
          <ng-template appCell="check_out" let-row><span class="u-bidi">{{ row.check_out?.slice(0, 5) ?? '—' }}</span></ng-template>
          <ng-template appCell="status" let-row><span class="stamp">{{ row.status | enumLabel: 'attendance' }}</span></ng-template>
          <div empty>
            <app-empty-state [title]="'hr.attendance.empty' | translate" [text]="'common.no_data' | translate" accent="hr" iconName="briefcase" />
          </div>
        </app-data-table>
      }
    </app-async-page>

    <app-form-dialog [header]="'hr.attendance.add' | translate" [submitLabel]="'common.save' | translate" [(visible)]="dialogOpen" [sending]="sending()" (submit)="submit()">
      <div class="u-column u-gap-3">
        <app-field label="hr.employees.user" controlId="att-emp" [required]="true">
          <p-select [ariaLabelledBy]="'att-emp-label'" appendTo="body" inputId="att-emp" [options]="employees" optionLabel="name" optionValue="id" [(ngModel)]="form.employee_id" name="employee_id" styleClass="u-full" required />
        </app-field>
        <app-field label="common.date" controlId="att-date" [required]="true">
          <p-datepicker appendTo="body" inputId="att-date" name="date" [(ngModel)]="form.date" [showIcon]="true" required styleClass="u-full" />
        </app-field>
        <app-field label="hr.attendance.check_in" controlId="att-in">
          <input pInputText id="att-in" type="time" name="check_in" class="u-full u-bidi" [(ngModel)]="form.check_in" />
        </app-field>
        <app-field label="hr.attendance.check_out" controlId="att-out">
          <input pInputText id="att-out" type="time" name="check_out" class="u-full u-bidi" [(ngModel)]="form.check_out" />
        </app-field>
        <app-field label="hr.attendance.status" controlId="att-status" [required]="true">
          <p-select [ariaLabelledBy]="'att-status-label'" appendTo="body" inputId="att-status" [options]="statusOptions" optionLabel="label" optionValue="value" [(ngModel)]="form.status" name="status" styleClass="u-full" required />
        </app-field>
      </div>
    </app-form-dialog>
  `,
})
export class AttendancePage {
  private http = inject(HttpClient);
  private toast = inject(ToastService);
  private translate = inject(TranslateService);

  readonly tableKey = 'attendance.component';

  readonly columns = [
    { field: 'employee', header: 'hr.employees.col_name', sortable: true },
    { field: 'date', header: 'common.date', sortable: true },
    { field: 'check_in', header: 'hr.attendance.check_in', sortable: true },
    { field: 'check_out', header: 'hr.attendance.check_out', sortable: true },
    { field: 'status', header: 'common.status', sortable: true }
  ];

  /** T3-91: month/year filter — defaults to the current month, reloads on change */

  /** the export replays EXACTLY the params this list was fetched with
   *  (minus paging) — the file always matches the table on screen */
  tableExportQuery(): Record<string, string> {
    const query = { ...cleanParams(this.params()), ...filterParams(this.filterBag) };
    delete query.page;
    delete query.per_page;
    return query;
  }

  params = signal({ page: 1, per_page: 25, sort: '', q: '', status: 'all', month: new Date().getMonth() + 1, year: new Date().getFullYear() });

  data = resource<ListResponse<Row>, { page: number; per_page: number; q: string; status: string; month: number; year: number }>({
    loader: () =>
      firstValueFrom(this.http.get<ListResponse<Row>>('/hr/attendance', { params: { ...cleanParams(this.params()), ...filterParams(this.filterBag) } })),
  });

  readonly monthOptions = Array.from({ length: 12 }, (_, i) => ({ label: String(i + 1), value: i + 1 }));
  readonly yearOptions = Array.from({ length: 4 }, (_, i) => ({ label: String(new Date().getFullYear() - 2 + i), value: new Date().getFullYear() - 2 + i }));

  summaryValue(key: string): string {
    const value = this.data.value()?.meta.summary?.[key];
    return typeof value === 'number' || typeof value === 'string' ? String(value) : '0';
  }

  setParam(key: string, value: string | number): void {
    this.params.update((p) => ({ ...p, [key]: value, page: 1 }));
    this.data.reload();
  }

  onSearch(term: string): void { this.setParam('q', term); }


  dialogOpen = signal(false);
  sending = signal(false);
  form = { employee_id: null as number | null, date: new Date() as Date | null, check_in: '', check_out: '', status: 'present' };

  statusOptions = (['present', 'absent', 'late', 'leave'] as const).map((value) => ({
    label: this.translate.instant(`enums.attendance.${value}`),
    value,
  }));
  employees: { id: number; name: string }[] = [];
  constructor() {
    void firstValueFrom(this.http.get<ListResponse<{ id: number; name: string | null }>>('/hr/employees', { params: { per_page: '100' } }))
      .then((page) => (this.employees = page.data.map((e) => ({ id: e.id, name: e.name ?? '#' + e.id }))));
  }

  submit(): void {
    if (this.sending()) {
      return;
    }
    if (this.form.employee_id === null) { return; }
    this.sending.set(true);
    void firstValueFrom(this.http.post<ActionResponse>('/hr/attendance', {
      ...this.form,
      date: toIsoDate(this.form.date),
      check_in: this.form.check_in || null,
      check_out: this.form.check_out || null,
    })).then((res) => {
      this.sending.set(false);
      this.toast.success(res.message);
      this.dialogOpen.set(false);
      this.form = { employee_id: null, date: new Date(), check_in: '', check_out: '', status: 'present' };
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

function cleanParams(params: Record<string, unknown>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== '' && value !== 'all') {
      result[key] = String(value);
    }
  }
  return result;
}
