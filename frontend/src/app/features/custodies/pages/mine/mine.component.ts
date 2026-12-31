import { iconClass } from '@shared/ui/icon/icon-class';
import { ChangeDetectionStrategy, Component, computed, inject, resource, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { HttpErrorResponse } from '@angular/common/http';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { SelectModule } from 'primeng/select';
import { MenuModule } from 'primeng/menu';
import type { MenuItem } from 'primeng/api';
import { ToastService } from '@core/errors/toast.service';
import { AuthService } from '@core/auth/auth.service';
import { ApiClient } from '@core/http/api-client';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { AsyncPageComponent } from '@shared/ui/async-page/async-page.component';
import { DataTableComponent, TableCellDirective } from '@shared/ui/data-table/data-table.component';
import { StatTileComponent } from '@shared/ui/stat-tile/stat-tile.component';
import { EmptyStateComponent } from '@shared/ui/empty-state/empty-state.component';
import { FormDialogComponent } from '@shared/ui/form-dialog/form-dialog.component';
import { ContentDialogComponent } from '@shared/ui/content-dialog/content-dialog.component';
import { AppTabsComponent } from '@shared/ui/tabs/tabs.component';
import type { AppTab } from '@shared/ui/tabs/tabs.component';
import { ReasonDialogComponent } from '@shared/ui/reason-dialog/reason-dialog.component';
import { ConfirmDialogComponent } from '@shared/ui/confirm-dialog/confirm-dialog.component';
import { StatusStampComponent } from '@shared/ui/status-stamp/status-stamp.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import type { KeyValueItem } from '@shared/ui/key-value-list/key-value-list.component';
import { reloadList } from '@shared/lib/list-state';
import { apiFailure } from '@shared/lib/server-field-errors';
import { DatetimePipe } from '@shared/pipes/datetime.pipe';
import { EnumLabelPipe } from '@shared/pipes/enum-label.pipe';
import type { ApiErrorBody, ItemResponse } from '@shared/models/api.models';
import { FieldComponent } from '@shared/ui/field/field.component';
import { ActionButtonComponent } from '@shared/ui/actions/action-button.component';
import { SplitButtonModule } from 'primeng/splitbutton';
import { DatetimeCellComponent } from '@shared/ui/datetime-cell/datetime-cell.component';

interface MineCustody {
  id: number; agent: string | null; treasury: string | null; treasury_id: number | null; amount: string;
  transferred_in: string; transferred_out: string; spent: string; returned: string;
  pending_return: string; frozen: string; remaining: string; spent_percent: number;
  status: string; status_detail: string; initiated_by: string; notes: string | null;
  created_at: string | null;
}

interface MineTransfer {
  id: number; custody_id: number; treasury_id?: number | null; sender: string | null; receiver: string | null;
  amount: string; status: string; notes: string | null; created_at: string | null;
  can_cancel?: boolean;
}

interface MyData {
  stats: Record<string, string | number>;
  custodies: MineCustody[];
  sent_transfers: MineTransfer[];
  received_transfers: MineTransfer[];
}

interface CustodyOption { id: number; label: string; remaining: string }

interface TxDetail {
  id: number;
  remaining: string;
  transactions: { id: number; type: string; amount: string; description: string | null; user: string | null; date: string | null }[];
}

type Tab = 'pending' | 'active' | 'transfers' | 'closed';

const OPEN_STATUSES = ['accepted', 'active', 'partially_returned', 'closed'];

/**
 * My custodies (plan 20, round 3 + T28 rev2 + T3-12): tabs for the lifecycle,
 * the Blade quick modals (donation, recovery, return to treasury, receive a
 * pending transfer), per-custody transactions drawer and the external receipt
 * dialog. Frozen shows only when > 0 (T26); the server re-checks every rule.
 */
@Component({
  selector: 'app-my-custodies',
  standalone: true,
  imports: [DatetimeCellComponent, FieldComponent, TranslatePipe, RouterLink, SplitButtonModule, FormsModule, InputNumberModule, InputTextModule, TextareaModule, SelectModule, PageHeaderComponent, AsyncPageComponent, DataTableComponent, TableCellDirective, StatTileComponent, EmptyStateComponent, FormDialogComponent, ContentDialogComponent, ReasonDialogComponent, ConfirmDialogComponent, AppTabsComponent, MenuModule, StatusStampComponent, MoneyPipe, DatetimePipe, EnumLabelPipe, ActionButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header [title]="'custody.mine.title' | translate" accent="custodies" iconName="wallet">
      <div actions class="u-flex u-gap-2 u-flex-wrap">
        <!-- T6-10: one primary + everything else in the More menu -->
        @if (menuItems().length > 0) {
          <app-action-button kind="more" label="common.more" size="small" (action)="moreMenu.toggle($event)" />
          <p-menu #moreMenu appendTo="body" [model]="menuItems()" popup="true" />
        }
        <app-action-button kind="viewMovements" label="custody.my_movements.title" size="small" [route]="['/custodies/mine/movements']" />
        @if (isAgent()) {
          <app-action-button kind="create" label="custody.mine.request_new" size="small" [route]="['/custodies/new']" />
        }
      </div>
    </app-page-header>

    <app-async-page [resource]="data" variant="list" [empty]="isEmpty">
      @if ((data.hasValue() ? data.value() : null); as d) {
        <div class="kpi-grid">
          <app-stat-tile [label]="'custody.mine.remaining'" [value]="stat('total_remaining')" [money]="true" accent="custodies" iconName="wallet" />
          <app-stat-tile [label]="'custody.mine.amount'" [value]="stat('total_amount')" [money]="true" iconName="money" accent="custodies" />
          <app-stat-tile [label]="'custody.mine.spent'" [value]="stat('total_spent')" [money]="true" iconName="expense" accent="custodies" />
          <app-stat-tile [label]="'custody.mine.total'" [value]="stat('total_custodies')" iconName="sum" accent="custodies" />
          <app-stat-tile [label]="'custody.tracking.returned_total'" [value]="stat('total_returned')" [money]="true" iconName="return" accent="custodies" />
          @if (parseFloatStat('frozen') > 0) {
            <app-stat-tile [label]="'dashboard.agent.frozen'" [value]="stat('frozen')" [money]="true" [inset]="true" iconName="clock" accent="custodies" />
          }
        </div>

        <app-tabs class="u-mt-4" id="mine" [tabs]="tabs()" [(active)]="tab" />

        @if (tab() !== 'transfers') {
          <app-data-table [phoneFirst]="['created_at', 'status', 'amount']" mode="static" [autoFilters]="true" class="u-mt-4" [columns]="custodyCols" [rows]="rows()"
                            [title]="'custody.mine.title'" [emptyLabel]="'custody.mine.empty'">
            <ng-template appCell="created_at" let-row><span class="u-bidi">{{ row.created_at | datetime: false }}</span></ng-template>
            <ng-template appCell="amount" let-row>{{ row.amount | money: false }}</ng-template>
            <ng-template appCell="transferred_in" let-row>@if (parseFloat(row.transferred_in) > 0) { {{ row.transferred_in | money: false }} } @else { — }</ng-template>
            <ng-template appCell="spent" let-row>{{ row.spent | money: false }}</ng-template>
            <ng-template appCell="returned" let-row>{{ row.returned | money: false }}</ng-template>
            <ng-template appCell="remaining" let-row>{{ row.remaining | money: false }}
@if (parseFloat(row.frozen) > 0) {
  <span class="u-small u-muted">{{ 'custody.detail.breakdown.frozen' | translate }}: {{ row.frozen | money }}</span>
}</ng-template>
            <ng-template appCell="status" let-row><app-status-stamp [status]="row.status" namespace="custody_status" />
@if (row.status === 'pending') {
  @if (row.initiated_by === 'accountant') {
    <span class="u-small u-muted">{{ 'custody.mine.awaiting_acceptance' | translate }}</span>
  } @else {
    <span class="u-small u-muted">{{ 'custody.mine.awaiting_approval' | translate }}</span>
  }
}</ng-template>
            <ng-template appCell="actions" let-row>
  <!-- one compact SplitButton: primary "view" + the rest in its menu, so the
       actions column stays a single narrow control instead of stacked buttons -->
  <p-splitbutton
    size="small"
    [label]="'common.view' | translate"
    (onClick)="viewRow(row.id)"
    [model]="rowMenu(row)"
    appendTo="body"
    [styleClass]="'row-split'"
  />
</ng-template>
          </app-data-table>
        } @else {
          <div class="kpi-grid u-mt-4">
            <section class="chart-card">
              <div class="chart-card__head"><span class="chart-card__title">{{ 'custody.mine.sent_transfers' | translate }}</span></div>
              @for (t of d.sent_transfers; track t.id) {
                <div class="u-flex-between u-small">
                  <span>{{ 'glossary.receiver' | translate }}: {{ t.receiver }}</span>
                  <span class="u-bidi">{{ t.amount | money }}</span>
                  <app-status-stamp [status]="t.status" namespace="transfer_status" />
                  <a [routerLink]="['/transfers', t.id]">{{ 'common.view' | translate }}</a>
                  @if (t.can_cancel) {
                    <!-- T6-80: the sender can cancel a pending transfer -->
                    <app-action-button kind="cancel" label="transfers.cancel" size="small" (action)="cancelDlg.open(); cancelTarget.set(t)" />
                  }
                </div>
              } @empty { <p class="u-muted u-small">{{ 'common.no_data' | translate }}</p> }
            </section>
            <section class="chart-card">
              <div class="chart-card__head"><span class="chart-card__title">{{ 'custody.mine.received_transfers' | translate }}</span></div>
              @for (t of d.received_transfers; track t.id) {
                <div class="u-flex-between u-small u-gap-2">
                  <span>{{ 'glossary.sender' | translate }}: {{ t.sender }}</span>
                  <span class="u-bidi">{{ t.amount | money }}</span>
                  <app-status-stamp [status]="t.status" namespace="transfer_status" />
                  @if (t.status === 'pending') {
                    <app-action-button kind="receive" label="custody.mine.receive_transfer" size="small" (action)="receiveDlg.open(); openReceive(t)" />
                    <app-action-button kind="reject" label="custody.mine.reject_btn" size="small" (action)="transferRejectDlg.open(); rejectTransfer.set(t)" />
                  } @else {
                    <a [routerLink]="['/transfers', t.id]">{{ 'common.view' | translate }}</a>
                  }
                </div>
              } @empty { <p class="u-muted u-small">{{ 'common.no_data' | translate }}</p> }
            </section>
          </div>
        }
      }
      <div empty>
        <app-empty-state [title]="'custody.mine.empty' | translate" [text]="'common.no_data' | translate" accent="custodies" iconName="wallet" />
      </div>
    </app-async-page>

    <!-- external receipt: standalone custody for a user who owns none (T28) -->
    <app-form-dialog #externalDialog [header]="'custody.mine.external_receipt_dialog.title' | translate"
                     [submitLabel]="'common.save' | translate" [sending]="sending()" [error]="actionError()" (submit)="submitExternal()">
      <div class="u-column u-gap-3">
        <app-field label="custody.mine.external_receipt_dialog.amount" controlId="ext-amount" [required]="true">
          <p-inputnumber [locale]="'en-US'" inputId="ext-amount" [(ngModel)]="extAmount" name="extAmount" mode="decimal" [minFractionDigits]="2" [min]="0.01" styleClass="u-full" required />
        </app-field>
        <app-field label="custody.mine.external_receipt_dialog.source" controlId="ext-source" [required]="true">
          <input pInputText id="ext-source" [(ngModel)]="extSource" name="extSource" class="u-full" required />
        </app-field>
        <app-field label="common.description" controlId="ext-desc" [required]="true">
          <textarea pTextarea id="ext-desc" rows="2" [(ngModel)]="extDescription" name="extDescription" class="u-full" required></textarea>
        </app-field>
        <p class="field__hint">{{ 'custody.mine.external_receipt_dialog.hint' | translate }}</p>
      </div>
    </app-form-dialog>

    <!-- quick external donation: a NEW standalone custody; the chosen custody only picks the treasury -->
    <app-form-dialog #donationDlg [header]="'custody.mine.donation_dialog.title' | translate"
                     [submitLabel]="'common.confirm' | translate" [sending]="sending()" [error]="actionError()" (submit)="submitDonation()">
      <div class="u-column u-gap-3">
        <app-field label="custody.mine.donation_dialog.custody" controlId="don-custody" [required]="true">
          <p-select [ariaLabelledBy]="'don-custody-label'" appendTo="body" inputId="don-custody" [options]="donationOptions()" optionLabel="label" optionValue="id"
                    [(ngModel)]="donationCustodyId" name="donationCustodyId" styleClass="u-full" required>
            <ng-template let-option #item>
              <div class="u-flex-between">
                <span>{{ option.label }}</span>
                <span class="u-bidi u-small">{{ option.remaining | money }}</span>
              </div>
            </ng-template>
          </p-select>
        </app-field>
        <app-field label="common.amount" controlId="don-amount" [required]="true">
          <p-inputnumber [locale]="'en-US'" inputId="don-amount" [(ngModel)]="donationAmount" name="donationAmount" mode="decimal" [minFractionDigits]="2" [min]="0.01" styleClass="u-full" required />
        </app-field>
        <app-field label="common.description" controlId="don-desc" [required]="true">
          <textarea pTextarea id="don-desc" rows="2" [(ngModel)]="donationDescription" name="donationDescription" class="u-full" required></textarea>
        </app-field>
        <p class="field__hint">{{ 'custody.mine.donation_dialog.hint' | translate }}</p>
      </div>
    </app-form-dialog>

    <!-- quick recovery of purchase money: into an existing custody or a new one -->
    <app-form-dialog #recoveryDlg [header]="'custody.mine.recover_dialog.title' | translate"
                     [submitLabel]="'common.confirm' | translate" [sending]="sending()" [error]="actionError()" (submit)="submitRecovery()">
      <div class="u-column u-gap-3">
        <app-field label="custody.mine.recover_dialog.custody" controlId="rec-custody">
          <p-select [ariaLabelledBy]="'rec-custody-label'" appendTo="body" inputId="rec-custody" [options]="recoveryOptions()" optionLabel="label" optionValue="id"
                    [(ngModel)]="recoveryCustodyId" name="recoveryCustodyId" [showClear]="true" styleClass="u-full">
            <ng-template let-option #item>
              <div class="u-flex-between">
                <span>{{ option.label }}</span>
                <span class="u-bidi u-small">{{ option.remaining | money }}</span>
              </div>
            </ng-template>
          </p-select>
          <span class="field__hint">{{ 'custody.mine.recover_dialog.hint' | translate }}</span>
        </app-field>
        <app-field label="custody.mine.recover_dialog.amount" controlId="rec-amount" [required]="true">
          <p-inputnumber [locale]="'en-US'" inputId="rec-amount" [(ngModel)]="recoveryAmount" name="recoveryAmount" mode="decimal" [minFractionDigits]="2" [min]="0.01" styleClass="u-full" required />
        </app-field>
        <app-field label="custody.mine.recover_dialog.reason" controlId="rec-desc" [required]="true">
          <textarea pTextarea id="rec-desc" rows="2" [(ngModel)]="recoveryDescription" name="recoveryDescription" class="u-full" required></textarea>
        </app-field>
      </div>
    </app-form-dialog>

    <!-- quick return to treasury: accountant reviews and picks the treasury -->
    <app-form-dialog #refundDlg [header]="'custody.mine.return_dialog.title' | translate"
                     [submitLabel]="'common.confirm' | translate" [sending]="sending()" [error]="actionError()" (submit)="submitRefund()">
      <div class="u-column u-gap-3">
        <app-field label="custody.mine.refund_dialog.custody" controlId="ref-custody" [required]="true">
          <p-select [ariaLabelledBy]="'ref-custody-label'" appendTo="body" inputId="ref-custody" [options]="refundOptions()" optionLabel="label" optionValue="id"
                    [(ngModel)]="refundCustodyId" name="refundCustodyId" styleClass="u-full" required>
            <ng-template let-option #item>
              <div class="u-flex-between">
                <span>{{ option.label }}</span>
                <span class="u-bidi u-small">{{ option.remaining | money }}</span>
              </div>
            </ng-template>
          </p-select>
        </app-field>
        <app-field label="custody.mine.return_dialog.amount" controlId="ref-amount" [required]="true">
          <p-inputnumber [locale]="'en-US'" inputId="ref-amount" [(ngModel)]="refundAmount" name="refundAmount" mode="decimal"
                         [minFractionDigits]="2" [min]="0.01" [max]="refundMax()" styleClass="u-full" required />
          <span class="field__hint u-bidi">{{ 'custody.mine.refund_dialog.max' | translate }}: {{ refundMax() | money }}</span>
        </app-field>
        <app-field label="common.description" controlId="ref-desc" [required]="true">
          <textarea pTextarea id="ref-desc" rows="2" [(ngModel)]="refundDescription" name="refundDescription" class="u-full" required></textarea>
        </app-field>
        <p class="field__hint">{{ 'custody.mine.return_dialog.created' | translate }}</p>
      </div>
    </app-form-dialog>

    <!-- receive a pending incoming transfer: pick which of my open custodies absorbs it -->
    <app-form-dialog #receiveDlg [header]="'custody.mine.receive_transfer' | translate"
                     [submitLabel]="'common.confirm' | translate" [sending]="sending()" [error]="actionError()" (submit)="submitReceive()">
      <div class="u-column u-gap-3">
        @if (receiveTransfer(); as t) {
          <p class="u-small u-muted">
            {{ 'glossary.sender' | translate }}: {{ t.sender }} —
            <span class="u-bidi">{{ t.amount | money }}</span>
          </p>
        }
        <app-field label="custody.mine.receive_transfer_dialog.custody" controlId="rcv-custody">
          <p-select [ariaLabelledBy]="'rcv-custody-label'" appendTo="body" inputId="rcv-custody" [options]="receiveCustodyOptions()" optionLabel="label" optionValue="id"
                    [(ngModel)]="receiveCustodyId" name="receiveCustodyId" styleClass="u-full" />
          <span class="field__hint">{{ 'custody.mine.receive_transfer_dialog.hint' | translate }}</span>
        </app-field>
      </div>
    </app-form-dialog>

    <!-- reject an incoming transfer with a reason — N-06: with the money it refuses -->
    <app-reason-dialog #transferRejectDlg [header]="'custody.mine.reject_transfer' | translate"
                       [label]="'common.reason'" [submitLabel]="'common.confirm' | translate"
                       [details]="transferDetails(rejectTransfer())"
                       [sending]="sending()" [error]="actionError()" (submit)="submitTransferReject($event)" />

    <!-- T6-80: confirm cancelling a pending transfer I sent — N-06: with the money it frees -->
    <app-confirm-dialog #cancelDlg [header]="'transfers.cancel' | translate"
                        [message]="'transfers.cancel_confirm'" [confirmLabel]="'transfers.cancel'"
                        confirmKind="cancel" [details]="transferDetails(cancelTarget())"
                        (confirmed)="submitCancelTransfer()" />

    <!-- per-custody transactions drawer -->
    <app-content-dialog [visible]="txCustodyId() !== null" (visibleChange)="txCustodyId.set($event ? txCustodyId() : null)"
              [header]="'custody.detail.transactions'" [width]="'min(680px, 94vw)'">
      @if ((txDetail.hasValue() ? txDetail.value() : null); as tx) {
        <app-data-table mode="static" [autoFilters]="true" [phoneFirst]="['date', 'type', 'amount']" [columns]="transactionCols" [rows]="tx.transactions">
          <ng-template appCell="date" let-row><app-datetime-cell [value]="row.date" /></ng-template>
          <ng-template appCell="type" let-row>{{ row.type | enumLabel: 'transaction_type' }}</ng-template>
          <ng-template appCell="description" let-row>{{ row.description }}</ng-template>
          <ng-template appCell="amount" let-row>{{ row.amount | money: false }}</ng-template>
        </app-data-table>
      } @else if (txDetail.isLoading()) {
        <div class="skeleton z-skeleton skeleton--tile"></div>
      }
    </app-content-dialog>
  `,
})
export class MyCustodiesPage {
  private http = inject(HttpClient);
  private api = inject(ApiClient);
  private toast = inject(ToastService);
  private auth = inject(AuthService);
  private translate = inject(TranslateService);
  private moneyPipe = new MoneyPipe();
  private router = inject(Router);

  tab = signal<Tab>('active');
  sending = signal(false);
  actionError = signal<HttpErrorResponse | null>(null);

  extAmount = signal<number | null>(null);
  extSource = signal('');
  extDescription = signal('');

  donationCustodyId = signal<number | null>(null);
  donationAmount = signal<number | null>(null);
  donationDescription = signal('');
  recoveryCustodyId = signal<number | null>(null);
  recoveryAmount = signal<number | null>(null);
  recoveryDescription = signal('');
  refundCustodyId = signal<number | null>(null);
  refundAmount = signal<number | null>(null);
  refundDescription = signal('');
  receiveTransfer = signal<MineTransfer | null>(null);
  receiveCustodyId = signal<number | null>(null);
  rejectTransfer = signal<MineTransfer | null>(null);
  txCustodyId = signal<number | null>(null);
  cancelTarget = signal<MineTransfer | null>(null);

  readonly externalDialog = viewChild.required<FormDialogComponent>('externalDialog');
  readonly donationDlg = viewChild.required<FormDialogComponent>('donationDlg');
  readonly recoveryDlg = viewChild.required<FormDialogComponent>('recoveryDlg');
  readonly refundDlg = viewChild.required<FormDialogComponent>('refundDlg');
  readonly receiveDlg = viewChild.required<FormDialogComponent>('receiveDlg');
  readonly transferRejectDlg = viewChild.required<ReasonDialogComponent>('transferRejectDlg');

  /** the auto option for the receive dialog: let the server use my oldest custody (or create one) */
  private readonly autoOption = { id: -1, label: this.translate.instant('custody.mine.receive_transfer_dialog.auto'), remaining: '0' };

  data = resource<MyData, unknown>({
    loader: () => firstValueFrom(this.http.get<ItemResponse<MyData>>('/custodies/mine')).then((r) => r.data),
  });

  txDetail = resource<TxDetail | null, { id: number | null }>({
    params: () => ({ id: this.txCustodyId() }),
    loader: ({ params }) => {
      if (params.id === null) {
        return Promise.resolve(null);
      }
      return firstValueFrom(this.http.get<ItemResponse<TxDetail>>(`/custodies/${params.id}`)).then((r) => r.data);
    },
  });

  readonly custodyCols = [
    { field: 'created_at', header: 'common.date' },
    { field: 'amount', header: 'custody.list.col_amount', numeric: true },
    { field: 'transferred_in', header: 'custody.list.col_transferred_in', numeric: true },
    { field: 'spent', header: 'custody.list.col_spent', numeric: true },
    { field: 'returned', header: 'custody.list.col_returned', numeric: true },
    { field: 'remaining', header: 'custody.list.col_remaining', numeric: true },
    { field: 'status', header: 'common.status' },
    { field: 'actions', header: 'common.actions' },
  ];

  readonly transactionCols = [
    { field: 'date', header: 'common.date' },
    { field: 'type', header: 'common.type' },
    { field: 'description', header: 'common.description' },
    { field: 'amount', header: 'common.amount', numeric: true },
  ];

  readonly custodies = computed(() => this.data.value()?.custodies ?? []);

  readonly rows = computed(() => {
    const rows = this.custodies();
    switch (this.tab()) {
      case 'pending':
        return rows.filter((c) => c.status === 'pending');
      case 'active':
        return rows.filter((c) => ['accepted', 'active', 'partially_returned'].includes(c.status));
      case 'closed':
        return rows.filter((c) => ['closed', 'cancelled', 'rejected'].includes(c.status));
      default:
        return rows;
    }
  });

  readonly pendingCount = computed(() => this.custodies().filter((c) => c.status === 'pending').length);
  readonly activeCount = computed(() => this.custodies().filter((c) => ['accepted', 'active', 'partially_returned'].includes(c.status)).length);
  readonly closedCount = computed(() => this.custodies().filter((c) => ['closed', 'cancelled', 'rejected'].includes(c.status)).length);
  readonly pendingTransferCount = computed(() => (this.data.value()?.received_transfers ?? []).filter((t) => t.status === 'pending').length);

  /** the lifecycle tabs (T6-11) — Active | Awaiting my acceptance | Transfers | Closed */
  readonly tabs = computed<AppTab[]>(() => [
    { id: 'active', label: 'custody.mine.active', count: this.activeCount() },
    { id: 'pending', label: 'custody.mine.tab_awaiting', count: this.pendingCount() },
    { id: 'transfers', label: 'custody.mine.tab_transfers', count: this.pendingTransferCount() },
    { id: 'closed', label: 'custody.mine.tab_closed', count: this.closedCount() },
  ]);

  /** primary SplitButton action: open the custody detail */
  viewRow(id: number): void {
    void this.router.navigateByUrl(`/custodies/${id}`);
  }

  /**
   * Per-row action menu for the SplitButton (view rides the button itself),
   * built ONCE per row object. The template binding `[model]="rowMenu(row)"`
   * runs on every change detection; a fresh array each time made PrimeNG
   * rebuild the menu, and the hover on an item is itself a cycle — the item
   * under the pointer was replaced before a hover or a click could land (the
   * open menu drew fine and did nothing). Keyed by the row object: the same
   * rows give the same menu, a reloaded list gives fresh ones.
   */
  private readonly rowMenus = new WeakMap<object, MenuItem[]>();

  rowMenu(row: { id: number; status: string }): MenuItem[] {
    const cached = this.rowMenus.get(row);
    if (cached) {
      return cached;
    }
    const items: MenuItem[] = [
      { label: this.translate.instant('custody.mine.tx_button'), icon: iconClass('list-check'), command: () => { this.openTransactions(row.id); } },
    ];
    if (['accepted', 'active', 'partially_returned'].includes(row.status)) {
      items.push({ label: this.translate.instant('custody.mine.quick_donation'), icon: iconClass('money'), command: () => { this.donationDlg().open(); this.openDonation(row.id); } });
      items.push({ label: this.translate.instant('custody.mine.return_to_treasury'), icon: iconClass('treasury'), command: () => { this.refundDlg().open(); this.openRefund(row.id); } });
    }
    this.rowMenus.set(row, items);
    return items;
  }

  /** quick actions live in the header More menu (T6-10) */
  readonly menuItems = computed<MenuItem[]>(() => {
    const items: MenuItem[] = [];
    if (this.showQuickActions()) {
      items.push({
        label: this.translate.instant('custody.mine.quick_donation'), icon: iconClass('money'),
        command: () => { this.donationDlg().open(); this.openDonation(); },
      });
      if (this.isAgent()) {
        items.push({
          label: this.translate.instant('custody.mine.recover'), icon: iconClass('return'),
          command: () => { this.recoveryDlg().open(); this.openRecovery(); },
        });
      }
      items.push({
        label: this.translate.instant('custody.mine.return_to_treasury'), icon: iconClass('treasury'),
        command: () => { this.refundDlg().open(); this.openRefund(); },
      });
    }
    if (this.showExternalReceipt()) {
      items.push({
        label: this.translate.instant('custody.mine.external_receipt'), icon: iconClass('download'),
        command: () => { this.externalDialog().open(); },
      });
    }
    return items;
  });

  /** the page is empty only with no custodies and no transfers in either direction */
  isEmpty = (): boolean => {
    try {
      const d = this.data.value();
      return d !== undefined && d.custodies.length === 0
        && d.sent_transfers.length === 0 && d.received_transfers.length === 0;
    } catch {
      return false;
    }
  };

  /** open custodies (Blade quick-action condition: not a supervisor and at least one open custody) */
  readonly openCustodies = computed(() => this.custodies().filter((c) => OPEN_STATUSES.includes(c.status)));

  readonly showQuickActions = computed(() => !this.auth.can('is_supervisor') && this.openCustodies().length > 0);

  readonly showExternalReceipt = computed(() => {
    const owns = this.auth.can('owns_custody');
    const supervisor = this.auth.can('is_supervisor');
    return !supervisor && !owns;
  });

  isAgent(): boolean {
    return this.auth.can('is_agent');
  }

  private optionLabel(c: MineCustody): string {
    return '#' + String(c.id) + (c.treasury ? ' — ' + c.treasury : '');
  }

  readonly donationOptions = computed<CustodyOption[]>(() =>
    this.openCustodies().map((c) => ({ id: c.id, label: this.optionLabel(c), remaining: c.remaining })));

  readonly recoveryOptions = computed<CustodyOption[]>(() =>
    this.openCustodies().map((c) => ({ id: c.id, label: this.optionLabel(c), remaining: c.remaining })));

  readonly refundOptions = computed<CustodyOption[]>(() =>
    this.openCustodies()
      .filter((c) => this.parseFloat(c.remaining) > 0)
      .map((c) => ({ id: c.id, label: this.optionLabel(c), remaining: c.remaining })));

  readonly receiveCustodyOptions = computed<CustodyOption[]>(() => [
    this.autoOption,
    ...this.custodies()
      // the server takes an open custody of the sender's treasury only
      .filter((c) => ['accepted', 'active', 'partially_returned'].includes(c.status) && c.treasury_id === (this.receiveTransfer()?.treasury_id ?? c.treasury_id))
      .map((c) => ({ id: c.id, label: this.optionLabel(c), remaining: c.remaining })),
  ]);

  refundMax(): number {
    const selected = this.refundOptions().find((o) => o.id === this.refundCustodyId());
    return this.parseFloat(selected?.remaining ?? '0');
  }

  stat(key: string): string {
    return String(this.data.value()?.stats[key] ?? '0');
  }

  parseFloatStat(key: string): number {
    return parseFloat(this.stat(key)) || 0;
  }

  parseFloat(v: string): number {
    return parseFloat(v) || 0;
  }

  // ── dialog openers (reset stale state before showing) ──

  /** T6-80: cancel a pending transfer I sent — releases the frozen amount */
  /** T6-80 + N-06: cancel a pending transfer I sent, then offer the restore from the toast */
  submitCancelTransfer(): void {
    if (this.sending()) {
      return;
    }
    const t = this.cancelTarget();
    if (!t) {
      return;
    }
    this.sending.set(true);
    this.actionError.set(null);
    void firstValueFrom(this.api.post(`/custody-transfers/${t.id}/cancel`, {}))
      .then((res) => {
        this.sending.set(false);
        this.cancelTarget.set(null);
        const answer = res as { message?: string } | null;
        this.toast.success(answer?.message ?? this.translate.instant('transfers.cancel_success'), {
          undo: () => { this.restoreTransfer(t.id); },
        });
        reloadList(this.data);
      })
      .catch((err: unknown) => {
        this.sending.set(false);
        this.actionError.set(err instanceof HttpErrorResponse ? err : null);
        const failure = apiFailure(err);
        this.toast.apiError(failure.message, failure.code);
      });
  }

  /** N-06: the inverse of a cancel — back to pending, the amount frozen again */
  private restoreTransfer(id: number): void {
    void firstValueFrom(this.api.action(`/custody-transfers/${id}/restore`))
      .then((res) => {
        this.toast.info(res.message);
        reloadList(this.data);
      })
      .catch((err: unknown) => {
        // e.g. the window closed, or the custody no longer holds the amount
        const failure = apiFailure(err);
        this.toast.apiError(failure.message, failure.code);
        reloadList(this.data);
      });
  }

  /** N-06: what a transfer confirm is about — the amount, then the two parties */
  transferDetails(t: MineTransfer | null): readonly KeyValueItem[] {
    if (t === null) {
      return [];
    }
    return [
      { label: 'common.amount_egp', value: this.moneyPipe.transform(t.amount, false) },
      { label: 'glossary.sender', value: t.sender ?? '—' },
      { label: 'glossary.receiver', value: t.receiver ?? '—' },
    ];
  }

  openDonation(custodyId?: number): void {
    this.actionError.set(null);
    this.donationCustodyId.set(custodyId ?? null);
    this.donationAmount.set(null);
    this.donationDescription.set('');
  }

  openRecovery(): void {
    this.actionError.set(null);
    this.recoveryCustodyId.set(null);
    this.recoveryAmount.set(null);
    this.recoveryDescription.set('');
  }

  openRefund(custodyId?: number): void {
    this.actionError.set(null);
    this.refundCustodyId.set(custodyId ?? null);
    this.refundAmount.set(null);
    this.refundDescription.set('');
  }

  openReceive(transfer: MineTransfer): void {
    this.actionError.set(null);
    this.receiveTransfer.set(transfer);
    this.receiveCustodyId.set(this.autoOption.id);
  }

  openTransactions(custodyId: number): void {
    this.txCustodyId.set(custodyId);
  }

  // ── submissions ──

  submitExternal(): void {
    if (this.sending()) {
      return;
    }
    if (this.extAmount() === null || !this.extSource()) {
      return;
    }
    this.sending.set(true);
    void firstValueFrom(
      this.api.action('/my-external-receipt', {
        amount: this.extAmount(),
        external_source: this.extSource(),
        description: this.extDescription(),
      }),
    )
      .then((res) => {
        this.sending.set(false);
        this.toast.success(res.message);
        this.externalDialog().close();
        this.data.reload();
        this.auth.loadMe().subscribe();
      })
      .catch((err: unknown) => { this.fail((err as HttpErrorResponse)); });
  }

  submitDonation(): void {
    if (this.sending()) {
      return;
    }
    const custodyId = this.donationCustodyId();
    if (custodyId === null || this.donationAmount() === null || !this.donationDescription().trim()) {
      return;
    }
    this.sending.set(true);
    void firstValueFrom(
      this.api.action(`/custodies/${custodyId}/external-donation`, {
        custody_id: custodyId,
        amount: this.donationAmount(),
        description: this.donationDescription(),
        type: 'external_donation',
      }),
    )
      .then((res) => {
        this.sending.set(false);
        this.toast.success(res.message);
        this.donationDlg().close();
        this.data.reload();
      })
      .catch((err: unknown) => { this.fail((err as HttpErrorResponse)); });
  }

  submitRecovery(): void {
    if (this.sending()) {
      return;
    }
    if (this.recoveryAmount() === null || !this.recoveryDescription().trim()) {
      return;
    }
    const custodyId = this.recoveryCustodyId();
    this.sending.set(true);
    void firstValueFrom(
      this.api.action('/custodies/add-recovery', {
        ...(custodyId === null ? {} : { custody_id: custodyId }),
        amount: this.recoveryAmount(),
        description: this.recoveryDescription(),
      }),
    )
      .then((res) => {
        this.sending.set(false);
        this.toast.success(res.message);
        this.recoveryDlg().close();
        this.data.reload();
      })
      .catch((err: unknown) => { this.fail((err as HttpErrorResponse)); });
  }

  submitRefund(): void {
    if (this.sending()) {
      return;
    }
    const amount = this.refundAmount();
    if (this.refundCustodyId() === null || amount === null || !this.refundDescription().trim()) {
      return;
    }
    if (amount > this.refundMax()) {
      return;
    }
    this.sending.set(true);
    void firstValueFrom(
      this.api.action('/custodies/request-return', {
        custody_id: this.refundCustodyId(),
        amount,
        description: this.refundDescription(),
      }),
    )
      .then((res) => {
        this.sending.set(false);
        this.toast.success(res.message);
        this.refundDlg().close();
        this.data.reload();
      })
      .catch((err: unknown) => { this.fail((err as HttpErrorResponse)); });
  }

  submitReceive(): void {
    if (this.sending()) {
      return;
    }
    const transfer = this.receiveTransfer();
    if (!transfer) {
      return;
    }
    const custodyId = this.receiveCustodyId();
    this.sending.set(true);
    void firstValueFrom(
      this.api.action(`/custody-transfers/${transfer.id}/approve`, {
        ...(custodyId === null || custodyId === this.autoOption.id ? {} : { custody_id: custodyId }),
      }),
    )
      .then((res) => {
        this.sending.set(false);
        this.toast.success(res.message);
        this.receiveDlg().close();
        this.data.reload();
      })
      .catch((err: unknown) => { this.fail((err as HttpErrorResponse)); });
  }

  submitTransferReject(reason: string): void {
    if (this.sending()) {
      return;
    }
    const transfer = this.rejectTransfer();
    if (!transfer) {
      return;
    }
    this.sending.set(true);
    void firstValueFrom(
      this.api.action(`/custody-transfers/${transfer.id}/reject`, { rejection_reason: reason }),
    )
      .then((res) => {
        this.sending.set(false);
        this.toast.success(res.message);
        this.transferRejectDlg().done();
        this.data.reload();
      })
      .catch((err: unknown) => { this.fail((err as HttpErrorResponse)); });
  }

  private fail(err: HttpErrorResponse): void {
    this.sending.set(false);
    this.actionError.set(err);
    this.toast.apiError(err.error?.message ?? 'errors.generic', err.error?.code);
  }
}
