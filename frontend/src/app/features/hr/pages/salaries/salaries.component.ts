// hr.salaries.title (plan 20). T3-90: month/year list filters (as in
// hr/salaries/index.blade.php) + the salaries-report CSV export button.
// T4-20: async-page states (header → KPI → filters → table); T4-23: dialog
// fields via app-field.
import { ChangeDetectionStrategy, Component, inject, resource, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { HttpClient } from '@angular/common/http';
import { ApiClient } from '@core/http/api-client';
import { ToastService } from '@core/errors/toast.service';
import type { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { InputNumberModule } from 'primeng/inputnumber';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { SectionNavComponent } from '@shared/ui/section-nav/section-nav.component';
import { AsyncPageComponent } from '@shared/ui/async-page/async-page.component';
import { StatTileComponent } from '@shared/ui/stat-tile/stat-tile.component';
import { DataTableComponent, TableCellDirective } from '@shared/ui/data-table/data-table.component';
import { apiFilterDefs, filterParams, type TableQuery } from '@shared/lib/table-filters';
import { reloadList } from '@shared/lib/list-state';
import { EmptyStateComponent } from '@shared/ui/empty-state/empty-state.component';
import { FieldComponent } from '@shared/ui/field/field.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { StatusStampComponent } from '@shared/ui/status-stamp/status-stamp.component';
import type { ListResponse, ActionResponse } from '@shared/models/api.models';
import { FormDialogComponent } from '@shared/ui/form-dialog/form-dialog.component';
import { ActionButtonComponent } from '@shared/ui/actions/action-button.component';

import { RowActionsComponent, type RowActionItem } from '@shared/ui/row-actions/row-actions.component';

interface Row {
  id: number;
  employee: string | null;
  year: number;
  month: number;
  base_salary: string;
  attendance_days: number;
  absence_days: number;
  calculated_salary: string;
  deductions: string;
  bonuses: string;
  final_salary: string;
  status: string;
}

/** hr.salaries.title (plan 20). */
@Component({
  selector: 'app-salaries-page',
  standalone: true,
  imports: [SectionNavComponent, 
    TranslatePipe, FormsModule, ButtonModule, SelectModule, InputNumberModule,
    PageHeaderComponent, AsyncPageComponent, StatTileComponent, DataTableComponent, TableCellDirective, 
    EmptyStateComponent, MoneyPipe, StatusStampComponent,
    FormDialogComponent, FieldComponent, ActionButtonComponent, RowActionsComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header [title]="'hr.salaries.title' | translate" accent="hr" iconName="briefcase">
      <div actions class="u-flex u-gap-2 u-flex-wrap">
        <app-action-button kind="export" label="hr.salaries.export" size="small" (action)="exportReport()" />
        <p-button [label]="'hr.salaries.calculate' | translate" size="small" (onClick)="dialogOpen.set(true)" />
      </div>
    </app-page-header>

    <app-section-nav module="hr" />

    <app-async-page [resource]="data" variant="list">
      @if ((data.hasValue() ? data.value() : null); as page) {
        <div class="kpi-grid">
          <app-stat-tile [label]="'hr.salaries.total'" [value]="summaryValue('total_final')" [money]="true" accent="hr" iconName="briefcase" />
          <app-stat-tile [label]="'hr.salaries.count'" [value]="summaryValue('count')" accent="hr" iconName="users" />
          <app-stat-tile [label]="'hr.salaries.average'" [value]="summaryValue('average')" [money]="true" accent="hr" iconName="sum" />
        </div>

        <app-data-table [phoneFirst]="['employee', 'status', 'final_salary']"
        [exportQuery]="tableExportQuery()" listUrl="/hr/salaries"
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
            <app-field label="hr.salaries.month" controlId="sal-filter-month" class="u-m-0">
              <p-select [ariaLabelledBy]="'sal-filter-month-label'" inputId="sal-filter-month" appendTo="body" [options]="monthOptions" optionLabel="label" optionValue="value" [ngModel]="params().month" name="month" (ngModelChange)="setParam('month', $event)" styleClass="u-full" />
            </app-field>
            <app-field label="hr.salaries.year" controlId="sal-filter-year" class="u-m-0">
              <p-select [ariaLabelledBy]="'sal-filter-year-label'" inputId="sal-filter-year" appendTo="body" [options]="yearOptions" optionLabel="label" optionValue="value" [ngModel]="params().year" name="year" (ngModelChange)="setParam('year', $event)" styleClass="u-full" />
            </app-field>
          </div>
          <ng-template appCell="employee" let-row>{{ row.employee ?? '—' }}</ng-template>
          <ng-template appCell="month" let-row><span class="u-bidi">{{ row.month }}/{{ row.year }}</span></ng-template>
          <ng-template appCell="attendance_days" let-row>{{ row.attendance_days }}</ng-template>
          <ng-template appCell="absence_days" let-row>{{ row.absence_days }}</ng-template>
          <ng-template appCell="base_salary" let-row><span class="u-bidi">{{ row.base_salary | money: false }}</span></ng-template>
          <ng-template appCell="calculated_salary" let-row><span class="u-bidi">{{ row.calculated_salary | money: false }}</span></ng-template>
          <ng-template appCell="deductions" let-row><span class="u-bidi">{{ row.deductions | money: false }}</span></ng-template>
          <ng-template appCell="bonuses" let-row><span class="u-bidi">{{ row.bonuses | money: false }}</span></ng-template>
          <ng-template appCell="actions" let-row><app-row-actions [actions]="actionsFor(row)" /></ng-template>
          <ng-template appCell="final_salary" let-row><span class="u-bidi">{{ row.final_salary | money: false }}</span></ng-template>
          <ng-template appCell="status" let-row><app-status-stamp [status]="row.status ?? ''" namespace="salary" /></ng-template>
          <div empty>
            <app-empty-state [title]="'hr.salaries.empty' | translate" [text]="'common.no_data' | translate" accent="hr" iconName="briefcase" />
          </div>
        </app-data-table>
      }
    </app-async-page>

    <app-form-dialog [header]="'hr.salaries.calculate' | translate" [submitLabel]="'hr.salaries.calculate' | translate" [(visible)]="dialogOpen" [sending]="sending()" (submit)="submit()">
      <div class="u-column u-gap-3">
        <app-field label="hr.salaries.year" controlId="sal-year" [required]="true">
          <p-inputnumber [locale]="'en-US'" inputId="sal-year" [(ngModel)]="form.year" name="year" [useGrouping]="false" styleClass="u-full" required />
        </app-field>
        <app-field label="hr.salaries.month" controlId="sal-month" [required]="true">
          <p-inputnumber [locale]="'en-US'" inputId="sal-month" [(ngModel)]="form.month" name="month" [min]="1" [max]="12" [useGrouping]="false" styleClass="u-full" required />
        </app-field>
        <app-field label="hr.salaries.method" controlId="sal-method" [required]="true">
          <p-select [ariaLabelledBy]="'sal-method-label'" appendTo="body" inputId="sal-method" [options]="methodOptions" optionLabel="label" optionValue="value" [(ngModel)]="form.calculation_method" name="calculation_method" styleClass="u-full" required />
        </app-field>
      </div>
    </app-form-dialog>
  `,
})
export class SalariesPage {
  private http = inject(HttpClient);
  private toast = inject(ToastService);
  private api = inject(ApiClient);
  private translate = inject(TranslateService);

  readonly tableKey = 'salaries.component';

  readonly columns = [
    { field: 'employee', header: 'hr.salaries.col_name', sortable: true },
    { field: 'month', header: 'hr.salaries.month', sortable: true },
    { field: 'base_salary', header: 'hr.salaries.col_base', sortable: true, numeric: true },
    { field: 'attendance_days', header: 'hr.salaries.col_attendance', sortable: true, numeric: true },
    { field: 'absence_days', header: 'hr.salaries.col_absence', sortable: true, numeric: true },
    { field: 'calculated_salary', header: 'hr.salaries.col_calculated', sortable: true, numeric: true },
    { field: 'deductions', header: 'hr.salaries.col_deductions', sortable: true, numeric: true },
    { field: 'bonuses', header: 'hr.salaries.col_bonuses', sortable: true, numeric: true },
    { field: 'final_salary', header: 'hr.salaries.col_final', sortable: true, numeric: true },
    { field: 'status', header: 'hr.salaries.col_status', sortable: true },
    { field: 'actions', header: 'common.actions', sortable: false, pinned: 'end' as const },
  ];

  actionsFor(row: Row): RowActionItem[] {
    return [
      { icon: 'eye', label: 'common.view', severity: 'info', route: ['/hr/salaries', row.id] },
      { icon: 'pencil', label: 'common.edit', route: ['/hr/salaries', row.id, 'edit'], visible: row.status !== 'paid' },
    ];
  }

  /** T3-90: month/year filters (defaults = the current month), also feed the export */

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
      firstValueFrom(this.http.get<ListResponse<Row>>('/hr/salaries', { params: { ...cleanParams(this.params()), ...filterParams(this.filterBag) } })),
  });

  readonly monthOptions = Array.from({ length: 12 }, (_, i) => ({ label: String(i + 1), value: i + 1 }));
  /** same range as the Blade page: two years back through next year */
  readonly yearOptions = Array.from({ length: 4 }, (_, i) => ({ label: String(new Date().getFullYear() - 2 + i), value: new Date().getFullYear() - 2 + i }));

  /** T6-71: the shared export — authenticated blob download (xlsx/pdf/csv), no window.open */
  exportReport(format: 'xlsx' | 'pdf' | 'csv' = 'xlsx'): void {
    const url = `/api/v1/hr/salaries-report/export?year=${this.params().year}&month=${this.params().month}&format=${format}`;
    void firstValueFrom(this.api.getBlob(url))
      .then((blob) => {
        const link = document.createElement('a');
        const objectUrl = URL.createObjectURL(blob);
        link.href = objectUrl;
        link.download = `salary-report-${this.params().year}-${this.params().month}.${format}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(objectUrl);
        this.toast.success(this.translate.instant('common.export_done'));
      })
      .catch(() => { this.toast.apiError('errors.generic'); });
  }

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
  form = { year: new Date().getFullYear(), month: new Date().getMonth() + 1, calculation_method: 'daily_rate' };

  methodOptions = [
    { label: this.translate.instant('hr.salaries.method_daily'), value: 'daily_rate' },
    { label: this.translate.instant('hr.salaries.method_deduction'), value: 'deduction_method' },
  ];

  submit(): void {
    if (this.sending()) {
      return;
    }
    this.sending.set(true);
    void firstValueFrom(this.http.post<ActionResponse>('/hr/salaries/calculate', this.form)).then((res) => {
      this.sending.set(false);
      this.toast.success(res.message);
      this.dialogOpen.set(false);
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
