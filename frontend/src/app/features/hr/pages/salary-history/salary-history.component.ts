// Employee salary history (plan 20) — async-page states + the static ledger table (T4-20/21).
import { ActionButtonComponent } from '@shared/ui/actions/action-button.component';
import { Component, computed, inject, input, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { SectionNavComponent } from '@shared/ui/section-nav/section-nav.component';
import { AsyncPageComponent } from '@shared/ui/async-page/async-page.component';
import { DataTableComponent, TableCellDirective } from '@shared/ui/data-table/data-table.component';
import { EmptyStateComponent } from '@shared/ui/empty-state/empty-state.component';
import { StatusStampComponent } from '@shared/ui/status-stamp/status-stamp.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { apiFilterDefs } from '@shared/lib/table-filters';
import type { ListResponse } from '@shared/models/api.models';

interface SalaryRow { id: number; year: number; month: number; base_salary: string; final_salary: string; status: string }

@Component({
  selector: 'app-salary-history',
  standalone: true,
  imports: [ActionButtonComponent, SectionNavComponent,
    TranslatePipe, RouterLink,
    PageHeaderComponent, AsyncPageComponent, DataTableComponent, TableCellDirective, EmptyStateComponent,
    StatusStampComponent, MoneyPipe,
  ],
  template: `
    <app-page-header [title]="'hr.salaries.history_title' | translate" accent="hr" iconName="briefcase">
      <div actions><app-action-button kind="back" label="common.back_to_list" size="small" [route]="['/hr/employees']" /></div>
    </app-page-header>

    <app-section-nav module="hr" />

    <app-async-page [resource]="data" variant="list" [empty]="isEmpty" [backLink]="['/hr/employees']">
      @if ((data.hasValue() ? data.value() : null); as page) {
        <app-data-table [phoneFirst]="['year', 'month', 'status', 'final_salary']" mode="static" [listUrl]="'/hr/employees/' + id() + '/salary-history'" [filters]="metaFilters()" [columns]="columns" [rows]="page.data" [emptyLabel]="'hr.salaries.empty'">
          <ng-template appCell="year" let-row><span class="u-bidi">{{ row.year }}</span></ng-template>
          <ng-template appCell="month" let-row><span class="u-bidi">{{ row.month }}</span></ng-template>
          <ng-template appCell="base_salary" let-row><span class="u-bidi">{{ row.base_salary | money: false }}</span></ng-template>
          <ng-template appCell="final_salary" let-row><span class="u-bidi">{{ row.final_salary | money: false }}</span></ng-template>
          <ng-template appCell="status" let-row><app-status-stamp [status]="row.status" namespace="salary" /></ng-template>
          <ng-template appCell="actions" let-row><a [routerLink]="['/hr/salaries', row.id]">{{ 'common.view' | translate }}</a></ng-template>
        </app-data-table>
      }
      <div empty>
        <app-empty-state [title]="'hr.salaries.empty'" [text]="'common.no_data'" accent="hr" iconName="briefcase" />
      </div>
    </app-async-page>
  `,
})
export class SalaryHistoryPage {
  private http = inject(HttpClient);
  id = input.required<number>();

  isEmpty = () => (this.data.value()?.data ?? []).length === 0;

  readonly columns = [
    { field: 'year', header: 'hr.salaries.year', numeric: true },
    { field: 'month', header: 'hr.salaries.month', numeric: true },
    { field: 'base_salary', header: 'hr.salaries.col_base', numeric: true },
    { field: 'final_salary', header: 'hr.salaries.col_final', numeric: true },
    { field: 'status', header: 'common.status' },
    { field: 'actions', header: 'common.actions' },
  ];

  data = resource<ListResponse<SalaryRow>, { id: number }>({
    params: () => ({ id: this.id() }),
    loader: ({ params }) => firstValueFrom(this.http.get<ListResponse<SalaryRow>>('/hr/employees/' + params.id + '/salary-history')),
  });

  /** T7-07: the endpoint's declared month/year/status allowlist drives the static table's Filters control */
  readonly metaFilters = computed(() => apiFilterDefs(this.data.value()?.meta));
}
