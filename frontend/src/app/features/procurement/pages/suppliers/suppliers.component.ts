// Suppliers (plan 20, T3-72: deactivate/delete row action).
// T4-20: async-page states; T4-23: app-field in the create dialog;
// T4-24: shared row-actions component.
import { ActionButtonComponent } from '@shared/ui/actions/action-button.component';
import { computed, ChangeDetectionStrategy, Component, inject, resource, signal, viewChild } from '@angular/core';
import { CanDirective } from '@core/permissions/permissions';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { HttpClient } from '@angular/common/http';
import type { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { ToastService } from '@core/errors/toast.service';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { AsyncPageComponent } from '@shared/ui/async-page/async-page.component';
import { DataTableComponent, TableCellDirective } from '@shared/ui/data-table/data-table.component';
import { apiFilterDefs, filterParams, type TableQuery } from '@shared/lib/table-filters';
import { StatusStampComponent } from '@shared/ui/status-stamp/status-stamp.component';
import { EmptyStateComponent } from '@shared/ui/empty-state/empty-state.component';
import { ConfirmDeleteComponent } from '@shared/ui/confirm-delete/confirm-delete.component';
import { RowActionsComponent } from '@shared/ui/row-actions/row-actions.component';
import type { RowActionItem } from '@shared/ui/row-actions/row-actions.component';
import type { ListResponse, ActionResponse } from '@shared/models/api.models';
import { FormDialogComponent } from '@shared/ui/form-dialog/form-dialog.component';
import { FieldComponent } from '@shared/ui/field/field.component';
import { LtrCellComponent } from '@shared/ui/ltr-cell/ltr-cell.component';

interface Row {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  purchase_requests_count: number;
  is_active: boolean;
}

/** procurement.suppliers.title (plan 20, T3-72: deactivate/delete row action). */
@Component({
  selector: 'app-suppliers-page',
  standalone: true,
  imports: [ActionButtonComponent, CanDirective, FormsModule,
    TranslatePipe, InputTextModule, TextareaModule,
    PageHeaderComponent, AsyncPageComponent, DataTableComponent, TableCellDirective,
    EmptyStateComponent, ConfirmDeleteComponent, FormDialogComponent, FieldComponent, RowActionsComponent,
    LtrCellComponent, StatusStampComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header [title]="'procurement.suppliers.title' | translate" accent="procurement" iconName="shopping-cart">
      <div actions class="u-flex u-gap-2">
        <app-action-button kind="create" label="procurement.suppliers.add" size="small" [appCan]="'may_manage_procurement'" (action)="dialogOpen.set(true)" />
      </div>
    </app-page-header>

    <app-async-page [resource]="data" variant="list">
      @if ((data.hasValue() ? data.value() : null); as page) {
        <app-data-table
        [exportQuery]="tableExportQuery()" listUrl="/suppliers"
        [phoneFirst]="['name', 'phone']"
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
          <ng-template appCell="phone" let-row><span class="u-bidi">{{ row.phone ?? '—' }}</span></ng-template>
          <ng-template appCell="email" let-row><app-ltr-cell [value]="row.email ?? '—'" /></ng-template>
          <ng-template appCell="address" let-row>{{ row.address ?? '—' }}</ng-template>
          <ng-template appCell="is_active" let-row><app-status-stamp [status]="row.is_active ? 'active' : 'inactive'" namespace="user_status" /></ng-template>
          <ng-template appCell="purchase_requests_count" let-row>{{ row.purchase_requests_count ?? '—' }}</ng-template>
          <ng-template appCell="actions" let-row><app-row-actions [actions]="actionsFor(row)" /></ng-template>
          <div empty>
            <app-empty-state [title]="'procurement.suppliers.empty' | translate" [text]="'common.no_data' | translate" accent="procurement" iconName="shopping-cart" />
          </div>
        </app-data-table>
      }
    </app-async-page>

    <app-confirm-delete #deleteDlg [path]="deletePath()" [entity]="deleteEntity()" (deleted)="data.reload()" />

    <app-form-dialog [header]="'procurement.suppliers.add' | translate" [submitLabel]="'common.save' | translate" [(visible)]="dialogOpen" [sending]="sending()" (submit)="submit()">
      <div class="u-column u-gap-3">
        <app-field label="procurement.suppliers.name" controlId="sup-name" [required]="true">
          <input pInputText id="sup-name" [(ngModel)]="form.name" name="name" class="u-full" required />
        </app-field>
        <app-field label="procurement.suppliers.phone" controlId="sup-phone">
          <input pInputText id="sup-phone" [(ngModel)]="form.phone" name="phone" class="u-full" />
        </app-field>
        <app-field label="procurement.suppliers.email" controlId="sup-email">
          <input pInputText id="sup-email" type="email" [(ngModel)]="form.email" name="email" class="u-full" />
        </app-field>
        <app-field label="procurement.suppliers.address" controlId="sup-address">
          <input pInputText id="sup-address" [(ngModel)]="form.address" name="address" maxlength="500" class="u-full" />
        </app-field>
        <app-field label="common.notes" controlId="sup-notes">
          <textarea pTextarea id="sup-notes" rows="2" [(ngModel)]="form.notes" name="notes" class="u-full"></textarea>
        </app-field>
      </div>
    </app-form-dialog>
  `,
})
export class SuppliersPage {
  private http = inject(HttpClient);
  private toast = inject(ToastService);

  readonly deleteDlg = viewChild.required(ConfirmDeleteComponent);

  readonly tableKey = 'suppliers.component';

  readonly columns = [
    { field: 'name', header: 'procurement.suppliers.col_name', sortable: true },
    { field: 'phone', header: 'procurement.suppliers.col_phone', sortable: true },
    // an address is one unbreakable token: the column is never squeezed under it
    { field: 'email', header: 'procurement.suppliers.col_email', sortable: true, minWidth: 220 },
    { field: 'address', header: 'procurement.suppliers.address', sortable: false },
    { field: 'purchase_requests_count', header: 'procurement.suppliers.col_requests', sortable: true },
    { field: 'is_active', header: 'common.status', sortable: false },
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

  params = signal<{ page: number; per_page: number; q: string; sort?: string; status: string }>({ page: 1, per_page: 25, q: '', sort: '', status: 'all' });

  /** the active filter[...] values — forwarded verbatim (T7-07 server contract) */
  filterBag: Record<string, unknown> = {};

  /** T7-07: the endpoint's declared allowlist drives the table's Filters control */
  readonly metaFilters = computed(() => apiFilterDefs(this.data.value()?.meta));

  /** the table emits the full query — filters reach the server (T7-07) */
  onQuery(query: TableQuery): void {
    this.filterBag = query.filters;
    this.params.update((p) => ({
      ...p,
      page: query.page,
      per_page: query.perPage,
      sort: query.sort,
      q: query.q,
    }));
    this.data.reload();
  }

  deletePath = signal('');
  deleteEntity = signal('');

  data = resource<ListResponse<Row>, { page: number; per_page: number; q: string; status: string }>({
    loader: () =>
      firstValueFrom(this.http.get<ListResponse<Row>>('/suppliers', { params: { ...cleanParams(this.params()), ...filterParams(this.filterBag) } })),
  });

  /**
   * T3-72: the API delete deactivates the supplier (SupplierController::destroy
   * sets is_active = false) — Blade offered it for active suppliers only.
   */
  actionsFor(row: Row): RowActionItem[] {
    return [
      {
        icon: 'trash',
        label: 'procurement.suppliers.deactivate',
        severity: 'danger',
        visible: row.is_active,
        handler: () => { this.openDelete(row); },
      },
    ];
  }

  openDelete(row: Row): void {
    this.deletePath.set(`/suppliers/${row.id}/delete`);
    this.deleteEntity.set(row.name);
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


  dialogOpen = signal(false);
  sending = signal(false);
  form = { name: '', phone: '', email: '', address: '', notes: '' };

  submit(): void {
    if (this.sending()) {
      return;
    }
    if (this.form.name === '') { return; }
    this.sending.set(true);
    void firstValueFrom(this.http.post<ActionResponse>('/suppliers', this.form)).then((res) => {
      this.sending.set(false);
      this.toast.success(res.message);
      this.dialogOpen.set(false);
      this.form = { name: '', phone: '', email: '', address: '', notes: '' };
      this.data.reload();
    }).catch((err: unknown) => {
      this.sending.set(false);
      this.toast.apiError((err as HttpErrorResponse).error?.message ?? 'errors.generic');
    });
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
