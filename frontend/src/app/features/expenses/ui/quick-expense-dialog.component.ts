import { ChangeDetectionStrategy, Component, computed, inject, model, output, resource, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { ToastService } from '@core/errors/toast.service';
import { FieldComponent } from '@shared/ui/field/field.component';
import { FormDialogComponent } from '@shared/ui/form-dialog/form-dialog.component';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { serverFieldError } from '@shared/lib/server-field-errors';
import { toIsoDate } from '@shared/lib/date';
import type { ActionResponse, ItemResponse } from '@shared/models/api.models';

interface SpendableCustody {
  id: number;
  reason: string;
  agent: string | null;
  remaining: string;
  total_available: string;
}

interface QuickExpense {
  custody_id: number | null;
  amount: number | null;
  description: string;
  line_items: string;
  expense_date: Date | null;
}

/**
 * The quick expense: the amount and a description now, the rest later. One
 * dialog for the expenses list and "my expenses"; the custodies are loaded
 * when it opens, so the balances shown are the current ones.
 */
@Component({
  selector: 'app-quick-expense-dialog',
  standalone: true,
  imports: [FormsModule, TranslatePipe, DatePickerModule, InputNumberModule, SelectModule, TextareaModule, FieldComponent, FormDialogComponent, MoneyPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-form-dialog
      [header]="'expense.list.quick_dialog.title' | translate"
      [submitLabel]="'expense.form.submit' | translate"
      [sending]="sending()"
      [error]="error()"
      [(visible)]="visible"
      (submit)="submit()"
    >
      <div class="u-column u-gap-3">
        <app-field label="expense.form.custody" controlId="qe-custody" [required]="true" [error]="serverFieldError(error(), 'custody_id')">
          <p-select [ariaLabelledBy]="'qe-custody-label'" appendTo="body" inputId="qe-custody" [options]="options()" optionLabel="label" optionValue="id"
            [filter]="options().length > 8" [loading]="custodies.isLoading()" [placeholder]="'common.choose' | translate"
            [(ngModel)]="form.custody_id" (ngModelChange)="selectedId.set($event)" name="custody_id" required styleClass="u-full" />
          @if (selected(); as c) {
            <span class="field__hint u-bidi">
              {{ 'expense.form.selected_balance' | translate }}: {{ c.remaining | money }} -
              {{ 'expense.form.total_available' | translate }}: {{ c.total_available | money }}
            </span>
          }
        </app-field>
        <app-field label="expense.form.date" controlId="qe-date" [required]="true" [error]="serverFieldError(error(), 'expense_date')">
          <p-datepicker appendTo="body" inputId="qe-date" name="date" [(ngModel)]="form.expense_date" [showIcon]="true" required styleClass="u-full" />
        </app-field>
        <app-field label="expense.form.amount" controlId="qe-amount" [required]="true" [error]="serverFieldError(error(), 'amount')">
          <p-inputnumber [locale]="'en-US'" inputId="qe-amount" [(ngModel)]="form.amount" name="amount" mode="decimal" [minFractionDigits]="2" [min]="0.01" required styleClass="u-full" />
        </app-field>
        <app-field label="expense.form.description" controlId="qe-desc" [required]="true" [error]="serverFieldError(error(), 'description')">
          <textarea pTextarea id="qe-desc" rows="2" maxlength="500" [(ngModel)]="form.description" name="description" required class="u-full"></textarea>
        </app-field>
        <app-field label="expense.list.quick_dialog.line_items" controlId="qe-items" [error]="serverFieldError(error(), 'line_items')">
          <textarea pTextarea id="qe-items" rows="2" maxlength="1000" [(ngModel)]="form.line_items" name="line_items" class="u-full"></textarea>
        </app-field>
        <p class="field__hint">{{ 'expense.list.quick_dialog.note' | translate }}</p>
      </div>
    </app-form-dialog>
  `,
})
export class QuickExpenseDialogComponent {
  private http = inject(HttpClient);
  private toast = inject(ToastService);

  visible = model(false);
  saved = output();

  readonly sending = signal(false);
  readonly error = signal<HttpErrorResponse | null>(null);
  readonly serverFieldError = serverFieldError;
  readonly selectedId = signal<number | null>(null);

  form = emptyForm();

  readonly custodies = resource<SpendableCustody[], true | undefined>({
    params: () => (this.visible() ? true : undefined),
    loader: () =>
      firstValueFrom(this.http.get<ItemResponse<SpendableCustody[]>>('/user-custodies', { params: { scope: 'spend' } }))
        .then((r) => r.data)
        .catch(() => []),
  });

  readonly options = computed(() =>
    (this.custodies.value() ?? []).map((c) => ({ ...c, label: [`#${c.id}`, c.agent, c.reason].filter(Boolean).join(' - ') })));

  readonly selected = computed(() => this.options().find((c) => c.id === this.selectedId()) ?? null);

  submit(): void {
    const { custody_id, amount, description, line_items, expense_date } = this.form;
    if (this.sending() || custody_id === null || amount === null) {
      return;
    }
    this.sending.set(true);
    this.error.set(null);
    void firstValueFrom(this.http.post<ActionResponse>('/expenses/quick-store', {
      custody_id,
      amount,
      description,
      expense_date: toIsoDate(expense_date),
      is_quick_expense: true,
      ...(line_items.trim() === '' ? {} : { line_items }),
    }))
      .then((res) => {
        this.toast.success(res.message);
        this.form = emptyForm();
        this.selectedId.set(null);
        this.visible.set(false);
        this.saved.emit();
      })
      .catch((err: unknown) => {
        this.error.set(err instanceof HttpErrorResponse ? err : null);
      })
      .finally(() => { this.sending.set(false); });
  }
}

function emptyForm(): QuickExpense {
  return { custody_id: null, amount: null, description: '', line_items: '', expense_date: new Date() };
}
