// Purchase request details (plan 20, T3-70): approve dialog with accounting
// category + treasury distribution (the API requires expense_category_id,
// treasury_id and treasury_amounts summing to the estimated cost), reject
// with a required reason, mark purchased with actual cost, delete.
// T4-20: async-page states; T4-23: app-field in the approve/purchase dialogs.
import type { WritableSignal } from '@angular/core';
import { computed, ChangeDetectionStrategy, Component, inject, input, resource, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import type { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { AuthService } from '@core/auth/auth.service';
import { ApiClient } from '@core/http/api-client';
import { ToastService } from '@core/errors/toast.service';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { AsyncPageComponent } from '@shared/ui/async-page/async-page.component';
import { KeyValueListComponent } from '@shared/ui/key-value-list/key-value-list.component';
import { StatusStampComponent } from '@shared/ui/status-stamp/status-stamp.component';
import { PrintSheetComponent } from '@shared/ui/print-sheet/print-sheet.component';
import { FormDialogComponent } from '@shared/ui/form-dialog/form-dialog.component';
import { FieldComponent } from '@shared/ui/field/field.component';
import { ReasonDialogComponent } from '@shared/ui/reason-dialog/reason-dialog.component';
import { ConfirmDeleteComponent } from '@shared/ui/confirm-delete/confirm-delete.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { EnumLabelPipe } from '@shared/pipes/enum-label.pipe';
import type { DirectionNode } from '@shared/models/api.models';
import { DatetimePipe } from '@shared/pipes/datetime.pipe';
import { ActionButtonComponent } from '@shared/ui/actions/action-button.component';
import { Router } from '@angular/router';

interface PurchaseDetail { id: number; [key: string]: string | number | boolean | null | undefined }

/** the payload is loosely typed: only a non-empty string is a code or a name */
const text = (value: string | number | boolean | null | undefined): string | null => (typeof value === 'string' && value !== '' ? value : null);
/** only a string or a number is an amount */
const amount = (value: string | number | boolean | null | undefined): string | number | null => (typeof value === 'number' || (typeof value === 'string' && value !== '') ? value : null);

/**
 * Purchase request details (plan 20, T3-70): approve dialog with accounting
 * category + treasury distribution (the API requires expense_category_id,
 * treasury_id and treasury_amounts summing to the estimated cost), reject
 * with a required reason, mark purchased with actual cost, delete.
 */
@Component({
  selector: 'app-purchase-detail',
  standalone: true,
  imports: [TranslatePipe, FormsModule, ButtonModule, InputNumberModule, SelectModule, PageHeaderComponent, AsyncPageComponent, KeyValueListComponent, StatusStampComponent, PrintSheetComponent, FormDialogComponent, FieldComponent, ReasonDialogComponent, ConfirmDeleteComponent, MoneyPipe, ActionButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-async-page [resource]="data" variant="detail" [backLink]="['/procurement/purchase']">
      @if (safeValue(); as item) {
        <app-print-sheet [title]="'procurement.purchase.detail.title' | translate">
          <app-page-header [title]="itemTitle(item)" accent="procurement" iconName="shopping-cart">
            <div actions class="u-flex u-gap-2 u-flex-wrap">
              <!-- T6-10: decisions live in the sticky bar; back is the async-page backLink -->
              <app-action-button kind="back" label="common.back_to_list" size="small" [route]="['/procurement/purchase']" />
            </div>
          </app-page-header>
          <!-- T6-10: one sticky action bar — primary decision first, destructive last -->
          <div class="sticky-actions u-flex u-gap-2 u-flex-wrap">
            @if (canReview() && statusOf(item) === 'pending') {
              <app-action-button kind="approve" label="procurement.purchase.detail.approve" size="small" (action)="openApprove()" />
            }
            @if (canReview() && statusOf(item) === 'approved') {
              <app-action-button kind="markPurchased" label="procurement.purchase.detail.purchase" size="small" (action)="openPurchase()" />
            }
            @if (canReview() && statusOf(item) === 'pending') {
              <app-action-button kind="reject" label="procurement.purchase.detail.reject" size="small" (action)="rejectDlg.open()" />
            }
            @if (canDelete(item)) {
              <app-action-button kind="delete" label="procurement.purchase.detail.delete" size="small" (action)="deleteDlg.open()" />
            }
          </div>

          <div class="u-mb-4"><app-status-stamp [status]="statusOf(item)" namespace="purchase_request" [large]="true" /></div>
          <app-key-value-list class="facts-card" [items]="keyValues(item)" />
          @if (attachmentUrl(item); as url) {
            <p class="u-mt-4"><i class="pi pi-paperclip" aria-hidden="true"></i> <a [href]="url" target="_blank" rel="noopener">{{ 'procurement.open_attachment' | translate }}</a></p>
          }
          <ng-content />
        </app-print-sheet>

        <!-- Approve: category + treasury + amount covering the estimated cost (T3-70 bug fix) -->
        <app-form-dialog
          [header]="'procurement.purchase.detail.approve' | translate"
          [submitLabel]="'procurement.purchase.detail.approve_and_spend' | translate"
          [sending]="sending()"
          [error]="approveError()"
          [(visible)]="approveOpen"
          (submit)="submitApprove()"
        >
          <div class="u-column u-gap-3">
            <app-field label="procurement.purchase.detail.accounting_category" controlId="approve-category" [required]="true">
              <p-select [ariaLabelledBy]="'approve-category-label'" appendTo="body"
                inputId="approve-category"
                [options]="categories()"
                optionLabel="name"
                optionValue="id"
                [(ngModel)]="approveCategoryId"
                name="expense_category_id"
                [placeholder]="'common.choose' | translate"
                styleClass="u-full"
              required />
            </app-field>
            <app-field label="procurement.purchase.detail.main_treasury" controlId="approve-treasury" [required]="true">
              <p-select [ariaLabelledBy]="'approve-treasury-label'" appendTo="body"
                inputId="approve-treasury"
                [options]="treasuries()"
                optionLabel="name"
                optionValue="id"
                [(ngModel)]="approveTreasuryId"
                name="treasury_id"
                (ngModelChange)="onTreasuryChange()"
                [placeholder]="'common.choose' | translate"
                styleClass="u-full"
              required />
              @if (selectedTreasury(); as t) {
                <p class="field__hint u-bidi">{{ 'treasury.list.balance' | translate }}: {{ t.balance | money }}</p>
              }
            </app-field>
            <app-field label="procurement.purchase.detail.distribution_amount" controlId="approve-amount" [required]="true">
              <p-inputnumber [locale]="'en-US'" inputId="approve-amount"
                [ngModel]="approveAmount"
                (ngModelChange)="approveAmount = $event"
                [maxFractionDigits]="2" [min]="0.01" mode="decimal" name="treasury_amount"
                styleClass="u-full"
              required />
              @if (selectedTreasury(); as t) {
                <p class="field__hint u-bidi">{{ 'procurement.purchase.detail.balance_after' | translate }}: {{ balanceAfter(t.balance) | money }}</p>
              }
            </app-field>
            <div class="u-flex u-gap-3 u-flex-wrap">
              <span class="field__hint u-bidi">{{ 'procurement.purchase.detail.amount_required' | translate }}: {{ estimated() | money }}</span>
              <span class="field__hint u-bidi">{{ 'procurement.purchase.detail.amount_entered' | translate }}: {{ enteredAmount() | money }}</span>
            </div>
            @if (!amountMatches()) {
              <p class="field__error">{{ 'procurement.purchase.detail.amount_mismatch' | translate }}</p>
            }
          </div>
        </app-form-dialog>

        <!-- Reject: required reason (T3-02) -->
        <app-reason-dialog
          #rejectDlg
          [header]="'procurement.purchase.detail.reject' | translate"
          [label]="'procurement.purchase.detail.reject_reason' | translate"
          [submitLabel]="'procurement.purchase.detail.confirm_reject' | translate"
          [sending]="sending()"
          [error]="rejectError()"
          (submit)="submitReject($event)"
        />

        <!-- Mark purchased: actual cost -->
        <app-form-dialog
          [header]="'procurement.purchase.detail.purchase' | translate"
          [submitLabel]="'procurement.purchase.detail.confirm_purchase' | translate"
          [sending]="sending()"
          [error]="purchaseError()"
          [(visible)]="purchaseOpen"
          (submit)="submitPurchase()"
        >
          <app-field label="procurement.purchase.detail.actual_cost" controlId="purchase-cost">
            <p-inputnumber [locale]="'en-US'" inputId="purchase-cost"
              [ngModel]="purchaseCost"
              (ngModelChange)="purchaseCost = $event"
              [minFractionDigits]="2" [min]="0" mode="decimal" name="actual_cost"
              styleClass="u-full"
            />
            <p class="field__hint u-bidi">{{ 'procurement.purchase.detail.amount_required' | translate }}: {{ estimated() | money }}</p>
          </app-field>
        </app-form-dialog>

        <app-confirm-delete
          #deleteDlg
          [path]="'/purchase-requests/' + id() + '/delete'"
          [entity]="itemTitle(item)"
          (deleted)="onDeleted()"
        />
      }
    </app-async-page>
  `,
})
export class PurchaseDetailPage {
  private readonly enumLabel = inject(EnumLabelPipe);
  private readonly moneyPipe = new MoneyPipe();
  private readonly datePipe = new DatetimePipe();

  private api = inject(ApiClient);
  private toast = inject(ToastService);
  private auth = inject(AuthService);
  private router = inject(Router);

  id = input.required<number>();
  sending = signal(false);

  readonly rejectDlg = viewChild.required(ReasonDialogComponent);

  approveError = signal<HttpErrorResponse | null>(null);
  rejectError = signal<HttpErrorResponse | null>(null);
  purchaseError = signal<HttpErrorResponse | null>(null);

  approveOpen = signal(false);
  purchaseOpen = signal(false);

  approveCategoryId = signal<number | null>(null);
  approveTreasuryId = signal<number | null>(null);
  approveAmount: number | null = null;
  purchaseCost: number | null = null;

  treasuries = signal<{ id: number; name: string; balance: string }[]>([]);
  categories = signal<DirectionNode[]>([]);

  data = resource<PurchaseDetail, { id: number }>({
    params: () => ({ id: this.id() }),
    loader: ({ params }) =>
      firstValueFrom(this.api.get<PurchaseDetail>(`/purchase-requests/${params.id}`)),
  });

  /** (data.hasValue() ? data.value() : null) throws on an errored resource (e.g. 404) — null keeps the template alive */
  readonly safeValue = computed(() => {
    try {
      return this.data.value() ?? null;
    } catch {
      return null;
    }
  });

  /** Blade: @can('approve_custody') — managers/accountants review */
  readonly canReview = computed(() => this.auth.can('may_approve_procurement'));

  readonly estimated = computed(() => parseFloat(String(this.safeValue()?.estimated_cost ?? '0')) || 0);

  enteredAmount(): number {
    return this.approveAmount ?? 0;
  }

  /** the server requires the distribution to equal the estimated cost (±0.01) */
  amountMatches(): boolean {
    return this.approveAmount !== null && Math.abs(this.enteredAmount() - this.estimated()) <= 0.01;
  }

  selectedTreasury(): { id: number; name: string; balance: string } | null {
    return this.treasuries().find((t) => t.id === this.approveTreasuryId()) ?? null;
  }

  balanceAfter(balance: string): string {
    return ((parseFloat(balance) || 0) - this.enteredAmount()).toFixed(2);
  }

  /** the server's answer: the requester or a manager */
  canDelete(item: PurchaseDetail): boolean {
    return item.can_delete === true;
  }

  statusOf(item: PurchaseDetail): string {
    return String(item.status ?? '');
  }

  itemTitle(item: PurchaseDetail): string {
    return `${String(item.title)} #${item.id}`;
  }

  keyValues(item: PurchaseDetail): { label: string; value: string }[] {
    return [
      { label: 'procurement.purchase.col_requester', value: String(item.requested_by ?? '—') },
      { label: 'procurement.purchase.form.supplier', value: String(item.supplier ?? '—') },
      // W11 (round 6): the code's Arabic name, and money as money — they printed the raw code and the bare number
      { label: 'procurement.purchase.form.category', value: text(item.category) === null ? '—' : this.enumLabel.transform(text(item.category) ?? '', 'purchase_category') },
      { label: 'procurement.purchase.form.priority', value: text(item.priority) === null ? '—' : this.enumLabel.transform(text(item.priority) ?? '', 'priority') },
      { label: 'procurement.purchase.form.estimated_cost', value: amount(item.estimated_cost) === null ? '—' : this.moneyPipe.transform(amount(item.estimated_cost) ?? 0) },
      { label: 'procurement.purchase.detail.actual_cost', value: amount(item.actual_cost) === null ? '—' : this.moneyPipe.transform(amount(item.actual_cost) ?? 0) },
      { label: 'common.description', value: String(item.description ?? '—') },
      { label: 'procurement.purchase.form.needed_by', value: this.date(item.needed_by) },
      { label: 'procurement.purchase.detail.created_at', value: this.date(item.created_at) },
      ...this.optional('procurement.purchase.detail.reviewed_by', item.reviewed_by),
      ...(text(item.reviewed_at) === null ? [] : [{ label: 'procurement.purchase.detail.reviewed_at', value: this.date(item.reviewed_at) }]),
      ...this.optional('procurement.purchase.detail.accounting_category', item.expense_category),
      ...this.optional('procurement.purchase.detail.main_treasury', item.treasury),
      ...this.optional('transfer.list.col_rejection', item.rejection_reason),
    ];
  }

  private date(value: PurchaseDetail[string]): string {
    return text(value) === null ? '—' : this.datePipe.transform(text(value), false);
  }

  /** a line only for what the request has */
  private optional(label: string, value: PurchaseDetail[string]): { label: string; value: string }[] {
    const shown = text(value);
    return shown === null ? [] : [{ label, value: shown }];
  }

  attachmentUrl(item: PurchaseDetail): string | null {
    const path = text(item.attachment);
    return path === null ? null : `/storage/${path}`;
  }

  openApprove(): void {
    this.approveError.set(null);
    this.approveCategoryId.set(null);
    this.approveTreasuryId.set(null);
    this.approveAmount = this.estimated() > 0 ? this.estimated() : null;
    if (this.treasuries().length === 0 || this.categories().length === 0) {
      void firstValueFrom(this.api.loadLookups()).then((lookups) => {
        this.treasuries.set(lookups.treasuries);
        this.categories.set(lookups.direction_tree);
      });
    }
    this.approveOpen.set(true);
  }

  onTreasuryChange(): void {
    if (this.approveAmount === null && this.estimated() > 0) {
      this.approveAmount = this.estimated();
    }
  }

  submitApprove(): void {
    if (this.sending()) {
      return;
    }
    const treasuryId = this.approveTreasuryId();
    if (treasuryId === null || this.approveCategoryId() === null || this.approveAmount === null || !this.amountMatches()) {
      return;
    }
    this.sending.set(true);
    this.approveError.set(null);
    void firstValueFrom(this.api.action(`/purchase-requests/${this.id()}/approve`, {
      expense_category_id: this.approveCategoryId(),
      treasury_id: treasuryId,
      treasury_amounts: { [treasuryId]: this.approveAmount },
    }))
      .then((res) => { this.onActionDone(res.message, () => { this.approveOpen.set(false); }, this.approveError); })
      .catch((err: unknown) => { this.onActionFailed((err as HttpErrorResponse), this.approveError); });
  }

  submitReject(reason: string): void {
    if (this.sending()) {
      return;
    }
    this.sending.set(true);
    this.rejectError.set(null);
    void firstValueFrom(this.api.action(`/purchase-requests/${this.id()}/reject`, { rejection_reason: reason }))
      .then((res) => { this.onActionDone(res.message, () => { this.rejectDlg().done(); }, this.rejectError); })
      .catch((err: unknown) => { this.onActionFailed((err as HttpErrorResponse), this.rejectError); });
  }

  openPurchase(): void {
    this.purchaseError.set(null);
    this.purchaseCost = this.estimated() > 0 ? this.estimated() : null;
    this.purchaseOpen.set(true);
  }

  submitPurchase(): void {
    if (this.sending()) {
      return;
    }
    this.sending.set(true);
    this.purchaseError.set(null);
    void firstValueFrom(this.api.action(`/purchase-requests/${this.id()}/purchased`, {
      actual_cost: this.purchaseCost ?? undefined,
    }))
      .then((res) => { this.onActionDone(res.message, () => { this.purchaseOpen.set(false); }, this.purchaseError); })
      .catch((err: unknown) => { this.onActionFailed((err as HttpErrorResponse), this.purchaseError); });
  }

  onDeleted(): void {
    void this.router.navigateByUrl('/procurement/purchase');
  }

  private onActionDone(message: string, close: () => void, error: WritableSignal<HttpErrorResponse | null>): void {
    this.sending.set(false);
    error.set(null);
    close();
    this.toast.success(message);
    this.data.reload();
  }

  private onActionFailed(err: HttpErrorResponse, error: WritableSignal<HttpErrorResponse | null>): void {
    this.sending.set(false);
    error.set(err);
    this.toast.apiError(err.error?.message ?? 'errors.generic', err.error?.code);
  }
}
