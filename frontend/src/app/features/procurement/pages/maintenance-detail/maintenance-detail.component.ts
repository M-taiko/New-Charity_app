// Maintenance request details (plan 20, T3-71): assign to a user, reject with
// a reason, resolve with notes (the shared reason dialog replaces the previous
// hard-coded text), delete. T4-20: async-page states; T4-23: app-field for the
// assign dialog.
import type { WritableSignal } from '@angular/core';
import { computed, ChangeDetectionStrategy, Component, inject, input, resource, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import type { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { AuthService } from '@core/auth/auth.service';
import { ApiClient } from '@core/http/api-client';
import { ToastService } from '@core/errors/toast.service';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { AsyncPageComponent } from '@shared/ui/async-page/async-page.component';
import { IconComponent } from '@shared/ui/icon/icon.component';
import { EnumLabelPipe } from '@shared/pipes/enum-label.pipe';
import { DatetimePipe } from '@shared/pipes/datetime.pipe';
import { StatusStampComponent } from '@shared/ui/status-stamp/status-stamp.component';
import { PrintSheetComponent } from '@shared/ui/print-sheet/print-sheet.component';
import { FormDialogComponent } from '@shared/ui/form-dialog/form-dialog.component';
import { FieldComponent } from '@shared/ui/field/field.component';
import { ReasonDialogComponent } from '@shared/ui/reason-dialog/reason-dialog.component';
import { ConfirmDeleteComponent } from '@shared/ui/confirm-delete/confirm-delete.component';
import { ActionButtonComponent } from '@shared/ui/actions/action-button.component';
import { Router } from '@angular/router';

interface MaintenanceDetail { id: number; [key: string]: string | number | boolean | null | undefined }

/**
 * Maintenance request details (plan 20, T3-71): assign to a user, reject with
 * a reason, resolve with notes (the shared reason dialog replaces the previous
 * hard-coded text), delete.
 */
@Component({
  selector: 'app-maintenance-detail',
  standalone: true,
  imports: [TranslatePipe, FormsModule, ButtonModule, SelectModule, PageHeaderComponent, AsyncPageComponent, StatusStampComponent, IconComponent, DatetimePipe, EnumLabelPipe, PrintSheetComponent, FormDialogComponent, FieldComponent, ReasonDialogComponent, ConfirmDeleteComponent, ActionButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-async-page [resource]="data" variant="detail" [backLink]="['/procurement/maintenance']">
      @if (safeValue(); as item) {
        <app-print-sheet [title]="'procurement.maintenance.detail.title' | translate">
          <app-page-header [title]="itemTitle(item)" accent="procurement" iconName="shopping-cart">
            <div actions class="u-flex u-gap-2 u-flex-wrap">
              <!-- T6-10: decisions live in the sticky bar; back is the async-page backLink -->
              <app-action-button kind="back" label="common.back_to_list" size="small" [route]="['/procurement/maintenance']" />
            </div>
          </app-page-header>
          <!-- T6-10: one sticky action bar — primary decision first, destructive last -->
          <div class="sticky-actions u-flex u-gap-2 u-flex-wrap">
            @if (canReview() && statusOf(item) === 'pending') {
              <app-action-button kind="assign" label="procurement.maintenance.detail.assign" size="small" (action)="openAssign()" />
            }
            @if (canResolve(item)) {
              <app-action-button kind="resolve" label="procurement.maintenance.detail.resolve" size="small" (action)="resolveDlg.open()" />
            }
            @if (canReview() && statusOf(item) === 'pending') {
              <app-action-button kind="reject" label="procurement.maintenance.detail.reject" size="small" (action)="rejectDlg.open()" />
            }
            @if (canDelete()) {
              <app-action-button kind="delete" label="common.delete" size="small" (action)="deleteDlg.open()" />
            }
          </div>

          <!-- the request itself (redesigned 2026-12): a facts card with the primary band —
               the custody-detail pattern — then the problem and the outcome side by side. The
               old page was a bare stamp over one flat list of dashes. -->
          <div class="u-mt-4">
            <section class="card-hero">
              <header class="card-hero__band">
                <span>{{ itemTitle(item) }}</span>
                <app-icon name="maintenance" [size]="18" />
              </header>
              <div class="card-hero__body">
                <div class="maintenance-detail__state">
                  <app-status-stamp [status]="statusOf(item)" namespace="maintenance_request" [large]="true" />
                  @if (priorityOf(item); as priority) {
                    <!-- W11 (round 6): the priority's Arabic name — it printed the raw code -->
                    <span class="stamp" [class]="'stamp--' + priorityTone(priority)">{{ priority | enumLabel: 'priority' }}</span>
                  }
                </div>
                <dl class="key-value-list">
                  <div class="key-value-list__item">
                    <dt class="key-value-list__key">{{ 'procurement.maintenance.col_reporter' | translate }}</dt>
                    <dd class="key-value-list__value">{{ item.reported_by ?? '—' }}</dd>
                  </div>
                  <div class="key-value-list__item">
                    <dt class="key-value-list__key">{{ 'procurement.maintenance.col_assignee' | translate }}</dt>
                    <dd class="key-value-list__value">{{ item.assigned_to ?? '—' }}</dd>
                  </div>
                  <div class="key-value-list__item">
                    <dt class="key-value-list__key">{{ 'procurement.maintenance.form.location' | translate }}</dt>
                    <dd class="key-value-list__value">{{ item.location ?? '—' }}</dd>
                  </div>
                  @if (createdOf(item); as createdAt) {
                    <div class="key-value-list__item">
                      <dt class="key-value-list__key">{{ 'procurement.maintenance.detail.created_at' | translate }}</dt>
                      <dd class="key-value-list__value">{{ createdAt | datetime: false }}</dd>
                    </div>
                  }
                </dl>
              </div>
            </section>

            <div class="detail-grid u-mt-4">
              <section class="maintenance-detail__card">
                <header class="maintenance-detail__card-head">
                  <app-icon name="info" [size]="16" />
                  <span>{{ 'procurement.maintenance.form.description' | translate }}</span>
                </header>
                <div class="maintenance-detail__card-body">
                  @if (item.description) {
                    <p class="maintenance-detail__text">{{ item.description }}</p>
                  } @else {
                    <p class="u-muted maintenance-detail__text">{{ 'procurement.maintenance.detail.no_description' | translate }}</p>
                  }
                </div>
              </section>

              <!-- the outcome: only the part that applies to this request -->
              @if (statusOf(item) === 'rejected') {
                <section class="maintenance-detail__card maintenance-detail__card--danger">
                  <header class="maintenance-detail__card-head">
                    <app-icon name="rejected" [size]="16" />
                    <span>{{ 'procurement.maintenance.detail.rejection' | translate }}</span>
                  </header>
                  <div class="maintenance-detail__card-body">
                    <dl class="key-value-list">
                      <div class="key-value-list__item">
                        <dt class="key-value-list__key">{{ 'procurement.maintenance.detail.rejected_by' | translate }}</dt>
                        <dd class="key-value-list__value">{{ item.rejected_by ?? '—' }}</dd>
                      </div>
                      <div class="key-value-list__item">
                        <dt class="key-value-list__key">{{ 'transfer.list.col_rejection' | translate }}</dt>
                        <dd class="key-value-list__value">{{ item.rejection_reason ?? '—' }}</dd>
                      </div>
                    </dl>
                  </div>
                </section>
              } @else {
                <section class="maintenance-detail__card">
                  <header class="maintenance-detail__card-head">
                    <app-icon name="success" [size]="16" />
                    <span>{{ 'procurement.maintenance.detail.processing' | translate }}</span>
                  </header>
                  <div class="maintenance-detail__card-body">
                    <dl class="key-value-list">
                      <div class="key-value-list__item">
                        <dt class="key-value-list__key">{{ 'procurement.maintenance.detail.resolution_notes' | translate }}</dt>
                        <dd class="key-value-list__value">{{ item.resolution_notes ?? '—' }}</dd>
                      </div>
                      @if (resolvedOf(item); as resolvedAt) {
                        <div class="key-value-list__item">
                          <dt class="key-value-list__key">{{ 'procurement.maintenance.detail.resolved_at' | translate }}</dt>
                          <dd class="key-value-list__value">{{ resolvedAt | datetime: false }}</dd>
                        </div>
                      }
                    </dl>
                  </div>
                </section>
              }
            </div>
          </div>
          <ng-content />
        </app-print-sheet>

        <!-- Assign: user picker → POST assign with assigned_to (T3-71) -->
        <app-form-dialog
          [header]="'procurement.maintenance.detail.assign' | translate"
          [submitLabel]="'procurement.maintenance.detail.assign' | translate"
          [sending]="sending()"
          [error]="assignError()"
          [(visible)]="assignOpen"
          (submit)="submitAssign()"
        >
          <app-field label="procurement.maintenance.detail.assignee" controlId="assign-user" [required]="true">
            <p-select [ariaLabelledBy]="'assign-user-label'" appendTo="body"
              inputId="assign-user"
              [options]="users()"
              optionLabel="name"
              optionValue="id"
              [(ngModel)]="assignTo"
              name="assigned_to"
              [placeholder]="'common.choose' | translate"
              styleClass="u-full"
            required />
          </app-field>
        </app-form-dialog>

        <!-- Reject with a reason (T3-02) -->
        <app-reason-dialog
          #rejectDlg
          [header]="'procurement.maintenance.detail.reject' | translate"
          [label]="'common.reason' | translate"
          [submitLabel]="'common.confirm' | translate"
          [sending]="sending()"
          [error]="rejectError()"
          (submit)="submitReject($event)"
        />

        <!-- Resolve with notes (T3-02: no more hard-coded text) -->
        <app-reason-dialog
          #resolveDlg
          [header]="'procurement.maintenance.detail.resolve' | translate"
          [label]="'procurement.maintenance.detail.resolution_notes' | translate"
          [submitLabel]="'procurement.maintenance.detail.resolve' | translate"
          [sending]="sending()"
          [error]="resolveError()"
          [maxLength]="1000"
          (submit)="submitResolve($event)"
        />

        <app-confirm-delete
          #deleteDlg
          [path]="'/maintenance-requests/' + id() + '/delete'"
          [entity]="itemTitle(item)"
          (deleted)="onDeleted()"
        />
      }
    </app-async-page>
  `,
})
export class MaintenanceDetailPage {
  private api = inject(ApiClient);
  private toast = inject(ToastService);
  private auth = inject(AuthService);
  private router = inject(Router);

  id = input.required<number>();
  sending = signal(false);

  readonly rejectDlg = viewChild.required('rejectDlg', { read: ReasonDialogComponent });
  readonly resolveDlg = viewChild.required('resolveDlg', { read: ReasonDialogComponent });

  assignError = signal<HttpErrorResponse | null>(null);
  rejectError = signal<HttpErrorResponse | null>(null);
  resolveError = signal<HttpErrorResponse | null>(null);

  assignOpen = signal(false);
  assignTo: number | null = null;
  users = signal<{ id: number; name: string }[]>([]);

  data = resource<MaintenanceDetail, { id: number }>({
    params: () => ({ id: this.id() }),
    loader: ({ params }) =>
      firstValueFrom(this.api.get<MaintenanceDetail>(`/maintenance-requests/${params.id}`)),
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
  readonly canReview = computed(() => this.auth.can('may_approve_custody'));

  /**
   * Blade allows the assignee, managers and accountants while the request is
   * pending/in-progress. The payload exposes the assignee as a name only, so
   * the status gate is what the UI can enforce — the server still authorizes.
   */
  canResolve(item: MaintenanceDetail): boolean {
    return ['pending', 'in_progress'].includes(this.statusOf(item));
  }

  /** mirrors the sibling purchase-request rule: managers may remove requests */
  canDelete(): boolean {
    return this.auth.can('is_manager');
  }

  statusOf(item: MaintenanceDetail): string {
    return String(item.status ?? '');
  }

  itemTitle(item: MaintenanceDetail): string {
    return `${String(item.title)} #${item.id}`;
  }

  /** the request's priority when it has one — the raw code; the template names it */
  priorityOf(item: MaintenanceDetail): string | null {
    return typeof item.priority === 'string' && item.priority !== '' ? item.priority : null;
  }

  /** the request's dates as strings — the detail comes as an open bag of values */
  createdOf(item: MaintenanceDetail): string | null {
    return typeof item.created_at === 'string' ? item.created_at : null;
  }

  resolvedOf(item: MaintenanceDetail): string | null {
    return typeof item.resolved_at === 'string' ? item.resolved_at : null;
  }

  /** a priority is not a status the stamp shapes know: it borrows the nearest tone */
  priorityTone(priority: string): string {
    if (priority === 'urgent' || priority === 'high') {
      return 'danger';
    }
    return priority === 'medium' ? 'pending' : 'success';
  }

  openAssign(): void {
    this.assignError.set(null);
    this.assignTo = null;
    if (this.users().length === 0) {
      void firstValueFrom(this.api.loadLookups()).then((lookups) => {
        this.users.set(lookups.users);
      });
    }
    this.assignOpen.set(true);
  }

  submitAssign(): void {
    if (this.sending()) {
      return;
    }
    if (this.assignTo === null) {
      return;
    }
    this.sending.set(true);
    this.assignError.set(null);
    void firstValueFrom(this.api.action(`/maintenance-requests/${this.id()}/assign`, { assigned_to: this.assignTo }))
      .then((res) => { this.onActionDone(res.message, () => { this.assignOpen.set(false); }, this.assignError); })
      .catch((err: unknown) => { this.onActionFailed((err as HttpErrorResponse), this.assignError); });
  }

  submitReject(reason: string): void {
    if (this.sending()) {
      return;
    }
    this.sending.set(true);
    this.rejectError.set(null);
    // the controller currently ignores the reason field; it is sent for parity
    // with the other reject flows and forward-compatibility
    void firstValueFrom(this.api.action(`/maintenance-requests/${this.id()}/reject`, { rejection_reason: reason }))
      .then((res) => { this.onActionDone(res.message, () => { this.rejectDlg().done(); }, this.rejectError); })
      .catch((err: unknown) => { this.onActionFailed((err as HttpErrorResponse), this.rejectError); });
  }

  submitResolve(notes: string): void {
    if (this.sending()) {
      return;
    }
    this.sending.set(true);
    this.resolveError.set(null);
    void firstValueFrom(this.api.action(`/maintenance-requests/${this.id()}/resolve`, { resolution_notes: notes }))
      .then((res) => { this.onActionDone(res.message, () => { this.resolveDlg().done(); }, this.resolveError); })
      .catch((err: unknown) => { this.onActionFailed((err as HttpErrorResponse), this.resolveError); });
  }

  onDeleted(): void {
    void this.router.navigateByUrl('/procurement/maintenance');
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
