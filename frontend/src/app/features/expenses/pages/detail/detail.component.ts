import { iconClass } from '@shared/ui/icon/icon-class';
import { ChangeDetectionStrategy, Component, computed, inject, input, resource, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import type { HttpErrorResponse} from '@angular/common/http';
import { HttpClient } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';
import { SharedModule } from 'primeng/api';
import { MenuModule } from 'primeng/menu';
import type { MenuItem } from 'primeng/api';
import { ToastService } from '@core/errors/toast.service';
import { AuthService } from '@core/auth/auth.service';
import { ContentDialogComponent } from '@shared/ui/content-dialog/content-dialog.component';
import { PageHeaderComponent } from '@shared/ui/page-header/page-header.component';
import { AsyncPageComponent } from '@shared/ui/async-page/async-page.component';
import { KeyValueListComponent, type KeyValueItem } from '@shared/ui/key-value-list/key-value-list.component';
import { StatusStampComponent } from '@shared/ui/status-stamp/status-stamp.component';
import { PrintSheetComponent } from '@shared/ui/print-sheet/print-sheet.component';
import { StatTileComponent } from '@shared/ui/stat-tile/stat-tile.component';
import type { TableColumn } from '@shared/ui/data-table/data-table.component';
import { DataTableComponent, TableCellDirective } from '@shared/ui/data-table/data-table.component';
import { ConfirmDeleteComponent } from '@shared/ui/confirm-delete/confirm-delete.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { ActionButtonComponent } from '@shared/ui/actions/action-button.component';
import { DatetimePipe } from '@shared/pipes/datetime.pipe';
import type { ActionResponse, ItemResponse } from '@shared/models/api.models';
import { rawLineItems } from '@shared/ui/line-items-editor/line-items-editor.component';
import { EditComparisonComponent } from '../../ui/edit-comparison.component';
import { reloadList } from '@shared/lib/list-state';

/** Expense details (plan 20, T3-20): summary tiles, grouped info cards, review
 *  panel, the full Blade action set (delete / request edit / review) and an
 *  in-page attachment preview. Visibility mirrors expenses/modern-show. */
@Component({
  selector: 'app-expense-detail',
  standalone: true,
  imports: [MenuModule, TranslatePipe, SharedModule, ContentDialogComponent, RouterLink, ButtonModule, PageHeaderComponent, AsyncPageComponent, KeyValueListComponent, StatusStampComponent, PrintSheetComponent, StatTileComponent, DataTableComponent, TableCellDirective, ConfirmDeleteComponent, EditComparisonComponent, MoneyPipe, ActionButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-print-sheet [title]="'expense.detail.title' | translate">
      <app-page-header [title]="headerTitle()" [subtitle]="safeValue()?.user ?? ''" accent="expenses" iconName="expense">
        <div actions class="u-flex u-gap-2 u-flex-wrap">
          <!-- T6-10: max 3 visible buttons; decisions live in the sticky bar -->
          <app-action-button kind="print" label="common.print" size="small" (action)="printPage()" />
          @if (safeValue()?.can_edit) {
            <app-action-button kind="edit" label="common.edit" size="small" [route]="['/expenses', id(), 'edit']" />
          }
          @if (moreMenuItems().length > 0) {
            <app-action-button kind="more" label="common.more" size="small" (action)="moreMenu.toggle($event)" />
            <p-menu #moreMenu appendTo="body" [model]="moreMenuItems()" popup="true" />
          }
        </div>
      </app-page-header>

      <app-async-page [resource]="data" variant="detail" [backLink]="['/expenses']">
        @if (safeValue(); as e) {
          <!-- T6-10: one sticky action bar — primary decision first, destructive last -->
          <div class="sticky-actions u-flex u-gap-2 u-flex-wrap">
            @if (e.can_review) {
              <app-action-button kind="markReviewed" label="expense.list.review" size="small" (action)="act('mark-reviewed')" [loading]="sending()" />
            }
            @if (e.can_unreview) {
              <app-action-button kind="unreview" label="expense.list.unreview" size="small" (action)="act('unreview')" [loading]="sending()" />
            }
            @if (canDelete()) {
              <app-action-button kind="delete" label="common.delete" size="small" (action)="confirmDelete.open()" />
            }
          </div>

          <!-- summary band: amount / type / date / source -->
          <div class="kpi-grid">
            <app-stat-tile [label]="'expense.detail.amount'" [value]="e.amount" [money]="true" accent="expenses" iconName="expense" />
            <app-stat-tile [label]="'expense.detail.type'" [value]="typeLabel(e)" iconName="myExpense" accent="expenses" />
            <app-stat-tile [label]="'expense.detail.date'" [value]="fmtDate(e.expense_date)" iconName="calendar" accent="expenses" />
            <app-stat-tile [label]="'expense.detail.source_tile'" [value]="sourceLabel(e)" iconName="wallet" accent="expenses" />
          </div>

          <div class="detail-grid u-mt-2">
            <!-- main facts -->
            <section class="chart-card">
              <div class="chart-card__head">
                <span class="chart-card__title">{{ 'expense.detail.facts' | translate }}</span>
                @if (e.is_quick_expense) { <span class="stamp stamp--info">{{ 'expense.list.quick' | translate }}</span> }
              </div>
              <app-key-value-list [items]="facts(e)" />
            </section>

            <!-- review panel -->
            <section class="chart-card">
              <div class="chart-card__head"><span class="chart-card__title">{{ 'expense.detail.review_panel' | translate }}</span></div>
              <div class="detail-grid__stamp">
                <app-status-stamp [status]="e.reviewed ? 'reviewed' : 'not_reviewed'" namespace="review_state" [large]="true" />
              </div>
              @if (approvalState() === 'pending_edit') {
                <p class="u-mt-2"><span class="stamp stamp--pending">{{ 'expense.detail.state_pending_edit' | translate }}</span></p>
              } @else if (approvalState() === 'approved_edit') {
                <p class="u-mt-2"><span class="stamp stamp--info">{{ 'expense.detail.state_approved_edit' | translate }}</span></p>
              }
              @if (pendingEdit(); as req) {
                <p class="u-mt-2 u-small">
                  <a [routerLink]="['/expenses/edit-requests', req.id]">{{ 'expense.detail.view_request' | translate }}</a>
                </p>
              }
              <app-key-value-list [items]="reviewFacts(e)" />
            </section>
          </div>

          @if (lineItems().length) {
            <section class="chart-card u-mt-4">
              <div class="chart-card__head"><span class="chart-card__title">{{ 'expense.detail.line_items' | translate }}</span></div>
              <app-data-table mode="static" [autoFilters]="true" [staticPaginated]="false" [phoneFirst]="['description', 'total']" [columns]="lineItemColumns" [rows]="lineItems()">
                <ng-template appCell="description" let-item>{{ item.description }}</ng-template>
                <ng-template appCell="quantity" let-item><span class="u-bidi">{{ item.quantity }}</span></ng-template>
                <ng-template appCell="unit_price" let-item>{{ item.unit_price | money: false }}</ng-template>
                <ng-template appCell="total" let-item>{{ lineTotal(item) | money: false }}</ng-template>
                <ng-template footer>
                  <tr class="ledger-table__total">
                    <td colspan="3">{{ 'common.total' | translate }}</td>
                    <td class="ledger-table__cell-num">{{ itemsTotal() | money: false }}</td>
                  </tr>
                </ng-template>
              </app-data-table>
            </section>
          }

          @if (rawItems(); as raw) {
            <section class="chart-card u-mt-4">
              <div class="chart-card__head"><span class="chart-card__title">{{ 'expense.detail.line_items' | translate }}</span></div>
              <p class="u-mb-0">{{ raw }}</p>
            </section>
          }

          @if (e.custody_split.length > 1) {
            <section class="chart-card u-mt-4">
              <div class="chart-card__head"><span class="chart-card__title">{{ 'expense.detail.custody_split' | translate }}</span></div>
              <p class="u-small u-muted">{{ 'expense.detail.custody_split_note' | translate }}</p>
              @for (s of e.custody_split; track s.id) {
                <div class="u-flex-between u-small detail-split__row">
                  <a [routerLink]="['/custodies', s.id]">#{{ s.id }}</a>
                  <span class="u-bidi">{{ s.amount | money }}</span>
                </div>
              }
            </section>
          }

          @if (e.edit_requests?.length) {
            <section class="chart-card u-mt-4">
              <div class="chart-card__head"><span class="chart-card__title">{{ 'expense.detail.edit_history' | translate }}</span></div>
              @for (r of e.edit_requests; track r.id) {
                <div class="u-column u-gap-2 u-mb-4">
                  <div class="u-flex u-gap-2 u-flex-wrap u-center-y">
                    <strong>{{ 'expense.detail.edit_number' | translate: { number: r.id } }}</strong>
                    <app-status-stamp [status]="r.is_direct ? 'direct' : r.status" namespace="edit_request" />
                  </div>
                  <app-key-value-list [items]="editFacts(r)" />
                  @if (r.requested_changes; as changes) {
                    <details>
                      <summary>{{ 'expense.detail.show_changes' | translate }}</summary>
                      <app-edit-comparison [original]="r.original_data ?? {}" [requested]="changes" />
                    </details>
                  }
                </div>
              }
            </section>
          }
        }
      </app-async-page>

      <!-- attachment preview (T3-20): images inline, other files open/download -->
      <app-content-dialog
        [visible]="previewOpen()"
        (visibleChange)="previewOpen.set($event)"
        [header]="'expense.detail.attachment'"
        [width]="'min(720px, 94vw)'"
      >
        <div class="u-column u-gap-3 u-center">
          @if (attachmentIsImage()) {
            <img
              [src]="downloadUrl()"
              [alt]="'expense.detail.attachment_image_alt' | translate"
              [style.max-width]="'100%'"
              [style.max-height]="'65vh'"
              [style.object-fit]="'contain'"
              [style.margin-inline]="'auto'"
              [style.display]="'block'"
            />
          } @else {
            <div class="u-flex u-gap-2 u-center">
              <i class="pi pi-paperclip" aria-hidden="true"></i>
              <span class="u-bidi">{{ attachmentName() }}</span>
            </div>
            <p class="u-small u-muted">{{ 'expense.detail.attachment_file_hint' | translate }}</p>
          }
        </div>
        <ng-template pTemplate="footer">
          <div class="u-flex u-gap-2 u-justify-end">
            <app-action-button kind="close" label="common.cancel" (action)="previewOpen.set(false)" />
            <a class="p-button p-button-sm p-button-outlined p-button-text-only" [href]="downloadUrl()" target="_blank" rel="noopener">
              {{ 'expense.detail.download' | translate }}
            </a>
          </div>
        </ng-template>
      </app-content-dialog>

      <app-confirm-delete
        #confirmDelete
        [path]="'/expenses/' + id() + '/delete'"
        [entity]="'#' + id()"
        [details]="deleteDetails()"
        (deleted)="afterDelete()"
      />
    </app-print-sheet>
  `,
})
export class ExpenseDetailPage {
  /** secondary actions in the header More menu (T6-10) */
  readonly moreMenuItems = computed<MenuItem[]>(() => {
    const items: MenuItem[] = [];
    const e = this.safeValue();
    if (e?.has_attachment) {
      items.push({ label: this.translate.instant('expense.detail.view_attachment'), icon: iconClass('paperclip'), command: () => { this.openPreview(); } });
    }
    if (this.canRequestEdit()) {
      items.push({
        label: e?.reviewed
          ? this.translate.instant('expense.detail.request_edit_pending')
          : this.translate.instant('expense.detail.request_edit'),
        icon: iconClass('pencil'),
        routerLink: ['/expenses', this.id(), 'edit-request'],
      });
    }
    return items;
  });

  private http = inject(HttpClient);
  private toast = inject(ToastService);
  private translate = inject(TranslateService);
  private router = inject(Router);
  private auth = inject(AuthService);
  private dateTime = new DatetimePipe();
  private money = new MoneyPipe();

  id = input.required<number>();
  sending = signal(false);
  previewOpen = signal(false);

  data = resource<ExpenseDetail, { id: number }>({
    params: () => ({ id: this.id() }),
    loader: ({ params }) =>
      firstValueFrom(this.http.get<ItemResponse<ExpenseDetail>>(`/expenses/${params.id}`)).then((r) => r.data),
  });

  /** (data.hasValue() ? data.value() : null) throws on an errored resource (e.g. 404) — null keeps the template alive */
  readonly safeValue = computed(() => {
    try {
      return this.data.value() ?? null;
    } catch {
      return null;
    }
  });

  /** "#12 — 1,234.50 ج.م" (T4-30: the currency label comes from the money pipe, no literal) */
  readonly headerTitle = computed(() => {
    const e = this.safeValue();
    return e ? `#${e.id} — ${this.money.transform(e.amount)}` : `#${this.id()}`;
  });

  /** the pending edit request on this expense, if any (T3-20 item 5) */
  readonly pendingEdit = computed(() => this.safeValue()?.edit_requests?.find((r) => r.status === 'pending') ?? null);

  /** an approved edit request ≈ Blade's hasApprovedEdit()/isApproved() badges */
  readonly approvalState = computed<'pending_edit' | 'approved_edit' | null>(() => {
    const requests = this.safeValue()?.edit_requests ?? [];
    if (requests.some((r) => r.status === 'pending')) {
      return 'pending_edit';
    }
    if (this.safeValue()?.approval_status === 'approved') {
      return 'approved_edit';
    }
    return null;
  });

  /** Blade 207: delete for محاسب or مدير (the API enforces it again) */
  readonly canDelete = computed(() => this.auth.can('is_accountant') || this.auth.can('is_manager'));

  /** the server's answer: the agent who recorded it, not approved, no request waiting */
  readonly canRequestEdit = computed(() => this.safeValue()?.can_request_edit === true);

  /** the free text of a quick expense's items */
  readonly rawItems = computed(() => rawLineItems(this.safeValue()?.line_items));

  editFacts(r: EditRequestSummary): KeyValueItem[] {
    return [
      { label: 'expense.edit_requests.col_requester', value: r.requested_by ?? '—' },
      { label: 'common.date', value: this.dateTime.transform(r.requested_at), ltr: true },
      ...(r.reviewed_by ? [{ label: 'expense.detail.reviewed_by', value: r.reviewed_by }] : []),
      ...(r.reviewed_at ? [{ label: 'expense.detail.reviewed_at', value: this.dateTime.transform(r.reviewed_at), ltr: true }] : []),
      ...(r.rejection_reason ? [{ label: 'expense.edit_requests.detail.rejection_reason', value: r.rejection_reason }] : []),
    ];
  }

  /** the static ledger columns for the line-items card (T4-21) */
  readonly lineItemColumns: TableColumn[] = [
    { field: 'description', header: 'expense.detail.item_description' },
    { field: 'quantity', header: 'expense.detail.item_quantity', numeric: true },
    { field: 'unit_price', header: 'expense.detail.item_unit_price', numeric: true },
    { field: 'total', header: 'expense.detail.item_total', numeric: true },
  ];

  lineItems = computed(() => {
    const items = this.data.value()?.line_items;
    return Array.isArray(items) ? (items as LineItem[]) : [];
  });

  lineTotal(item: LineItem): number {
    return (Number(item.quantity) || 0) * (Number(item.unit_price) || 0);
  }

  itemsTotal(): number {
    return this.lineItems().reduce((sum, i) => sum + this.lineTotal(i), 0);
  }

  downloadUrl(): string {
    return `/api/v1/expenses/${this.id()}/download-attachment`;
  }

  attachmentName(): string {
    return basename(this.safeValue()?.attachment ?? '');
  }

  attachmentIsImage(): boolean {
    return isImagePath(this.safeValue()?.attachment);
  }

  openPreview(): void {
    this.previewOpen.set(true);
  }

  afterDelete(): void {
    void this.router.navigate(['/expenses']);
  }

  fmtDate(value: string | null): string {
    return this.dateTime.transform(value, false);
  }

  /** enums.<ns>.<value> with the raw-code fallback — never blank */
  enumLabel(value: string | null | undefined, namespace: string): string {
    if (!value) return '—';
    const key = `enums.${namespace}.${value}`;
    const label = this.translate.instant(key);
    return label !== key ? label : value;
  }

  typeLabel(e: ExpenseDetail): string {
    return this.enumLabel(e.type, 'expense_type');
  }

  sourceLabel(e: ExpenseDetail): string {
    return this.translate.instant(e.source === 'treasury' ? 'expense.detail.source_treasury' : 'expense.detail.source_custody');
  }

  facts(e: ExpenseDetail): KeyValueItem[] {
    return [
      { label: 'expense.detail.direction', value: e.direction ?? '—' },
      { label: 'expense.detail.description', value: e.description ?? '—' },
      { label: 'expense.detail.location', value: e.location ?? '—' },
      { label: 'expense.detail.case', value: e.case ?? '—', ...(e.case_id ? { link: ['/social-cases', e.case_id] } : {}) },
      ...(e.notes ? [{ label: 'expense.detail.notes', value: e.notes }] : []),
    ];
  }

  reviewFacts(e: ExpenseDetail): KeyValueItem[] {
    return [
      {
        label: 'expense.detail.review_state',
        value: this.enumLabel(e.reviewed ? 'reviewed' : 'not_reviewed', 'review_state'),
      },
      { label: 'expense.detail.reviewed_by', value: e.reviewed_by ?? '—' },
      { label: 'expense.detail.reviewed_at', value: e.reviewed_at ? this.dateTime.transform(e.reviewed_at) : '—', ltr: true },
      { label: 'expense.detail.created_at', value: e.created_at ? this.dateTime.transform(e.created_at) : '—', ltr: true },
    ];
  }

  /** N-06: what the delete confirm is about — the money first */
  readonly deleteDetails = computed<readonly KeyValueItem[]>(() => {
    const e = this.safeValue();
    if (e === null) {
      return [];
    }
    return [
      { label: 'common.amount_egp', value: this.money.transform(e.amount, false) },
      { label: 'expense.list.col_user', value: e.user ?? '—' },
      { label: 'common.date', value: this.dateTime.transform(e.expense_date ?? e.created_at, false) },
    ];
  });

  /**
   * A review decision, or its undo (N-06): the toast offers the inverse for a
   * few seconds after a decision; an undo has no undo.
   */
  act(path: 'mark-reviewed' | 'unreview' | 'review-undo' | 'unreview-undo'): void {
    if (this.sending()) {
      return;
    }
    const undoPath = path === 'mark-reviewed' ? 'review-undo' : path === 'unreview' ? 'unreview-undo' : null;
    this.sending.set(true);
    void firstValueFrom(this.http.post<ActionResponse>(`/expenses/${this.id()}/${path}`, {}))
      .then((res) => {
        this.sending.set(false);
        if (undoPath === null) {
          this.toast.info(res.message);
        } else {
          const undo = (): void => { this.act(undoPath); };
          this.toast.success(res.message, { undo });
        }
        reloadList(this.data);
      })
      .catch((err: unknown) => { this.toast.apiError((err as HttpErrorResponse).error?.message ?? 'errors.generic'); });
  }

  printPage(): void {
    window.print();
  }
}

interface LineItem {
  description: string;
  quantity: number;
  unit_price: number;
}

interface EditRequestSummary {
  id: number;
  status: string;
  requested_by: string | null;
  requested_at: string | null;
  is_direct?: boolean;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  rejection_reason?: string | null;
  original_data?: Record<string, unknown> | null;
  requested_changes?: Record<string, unknown> | null;
}

interface ExpenseDetail {
  id: number; user: string | null; type: string; amount: string; description: string | null;
  created_at: string | null; expense_date: string | null; direction: string | null;
  reviewed: boolean; reviewed_by: string | null; reviewed_at: string | null;
  is_quick_expense: boolean; has_attachment: boolean;
  can_review: boolean; can_unreview: boolean; can_edit: boolean;
  case: string | null; case_id?: number | null; approval_status?: string | null; can_request_edit?: boolean; location: string | null; notes: string | null;
  source: string | null; treasury: unknown;
  attachment: string | null;
  edit_requests: EditRequestSummary[] | null;
  custody_split: { id: number; amount: string }[];
  line_items: unknown;
}

/** "expense_attachments/abc.jpg" → "abc.jpg" (display only) */
function basename(path: string): string {
  if (!path) {
    return '—';
  }
  const parts = path.split('/');
  return parts[parts.length - 1] || path;
}

/** images preview inline in the dialog; everything else opens/downloads */
function isImagePath(path: string | null | undefined): boolean {
  return typeof path === 'string' && /\.(jpe?g|png|gif|webp)$/i.test(path);
}
