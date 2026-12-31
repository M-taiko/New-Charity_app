import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { DataTableComponent, TableCellDirective, type TableColumn } from '@shared/ui/data-table/data-table.component';
import { DatetimePipe } from '@shared/pipes/datetime.pipe';
import { MoneyPipe } from '@shared/pipes/money.pipe';

interface ComparisonRow {
  label: string;
  before: string;
  after: string;
}

/** An expense edit, before and after: the request's page and the expense's edit history show the same table. */
@Component({
  selector: 'app-edit-comparison',
  standalone: true,
  imports: [TranslatePipe, DataTableComponent, TableCellDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-data-table mode="static" [staticPaginated]="false" [phoneFirst]="['field']" [columns]="columns" [rows]="rows()">
      <ng-template appCell="field" let-row>{{ row.label | translate }}</ng-template>
      <ng-template appCell="before" let-row><span class="u-bidi">{{ row.before }}</span></ng-template>
      <ng-template appCell="after" let-row><span class="u-bidi">{{ row.after }}</span></ng-template>
    </app-data-table>
  `,
})
export class EditComparisonComponent {
  private translate = inject(TranslateService);
  private money = new MoneyPipe();
  private dateTime = new DatetimePipe();

  original = input.required<Record<string, unknown>>();
  requested = input.required<Record<string, unknown>>();

  readonly columns: TableColumn[] = [
    { field: 'field', header: 'expense.edit_requests.detail.field' },
    { field: 'before', header: 'expense.edit_requests.detail.before' },
    { field: 'after', header: 'expense.edit_requests.detail.after' },
  ];

  /** every requested field beside its value before the edit; the ones that stay the same are left out */
  readonly rows = computed<ComparisonRow[]>(() => {
    const orig = this.original();
    const req = this.requested();
    const rows: ComparisonRow[] = [];
    if ('amount' in req) {
      rows.push({ label: 'common.amount', before: this.fmtMoney(orig.amount), after: this.fmtMoney(req.amount) });
    }
    if ('description' in req) {
      rows.push({ label: 'expense.detail.description', before: this.fmtText(orig.description), after: this.fmtText(req.description) });
    }
    if ('location' in req) {
      rows.push({ label: 'expense.form.location', before: this.fmtText(orig.location), after: this.fmtText(req.location) });
    }
    if ('expense_category_id' in req) {
      rows.push({
        label: 'expense.detail.direction',
        before: this.fmtText(orig.expense_category_path ?? orig.expense_category_name ?? orig.expense_category_id),
        after: this.fmtText(req.expense_category_path ?? req.expense_category_id),
      });
    }
    if ('expense_item_id' in req) {
      rows.push({
        label: 'direction.picker.item',
        before: this.fmtText(orig.expense_item_name ?? orig.expense_item_id),
        after: this.fmtText(req.expense_item_name ?? req.expense_item_id),
      });
    }
    if ('social_case_id' in req) {
      rows.push({
        label: 'expense.detail.case',
        before: this.fmtText(orig.social_case_name ?? orig.social_case_id),
        after: this.fmtText(req.social_case_name ?? req.social_case_id),
      });
    }
    if ('attachment' in req) {
      rows.push({
        label: 'expense.detail.attachment',
        before: this.fmtText(orig.attachment ? basename(orig.attachment as string) : null),
        after: req.attachment === null
          ? this.translate.instant('expense.edit_requests.detail.attachment_removed')
          : this.fmtText(req.attachment ? basename(req.attachment as string) : null),
      });
    }
    if ('expense_date' in req) {
      rows.push({ label: 'common.date', before: this.fmtDate(orig.expense_date), after: this.fmtDate(req.expense_date) });
    }
    if ('type' in req) {
      rows.push({ label: 'common.type', before: this.enumLabel(orig.type), after: this.enumLabel(req.type) });
    }
    if ('line_items' in req) {
      rows.push({
        label: 'expense.detail.line_items',
        before: this.fmtLineItems(orig.line_items),
        after: this.fmtLineItems(req.line_items),
      });
    }
    const changed = rows.filter((row) => row.before !== row.after);
    return changed.length > 0 ? changed : rows;
  });

  private fmtMoney(value: unknown): string {
    return (typeof value === 'string' && value !== '') || typeof value === 'number' ? this.money.transform(value, false) : '—';
  }

  private fmtText(value: unknown): string {
    if (value === null || value === undefined || value === '') {
      return '—';
    }
    if (typeof value === 'string' || typeof value === 'number') {
      return String(value);
    }
    return '—';
  }

  private fmtDate(value: unknown): string {
    if (typeof value !== 'string' || value === '') {
      return '—';
    }
    return this.dateTime.transform(value, false) ?? '—';
  }

  private enumLabel(value: unknown): string {
    if (typeof value !== 'string' || value === '') {
      return '—';
    }
    const key = `enums.expense_type.${value}`;
    const label = this.translate.instant(key);
    return label !== key ? label : value;
  }

  /** sanitized rows [{description, quantity, unit_price}] or legacy {raw_text} */
  private fmtLineItems(value: unknown): string {
    if (Array.isArray(value)) {
      const parts = value.map((item) => {
        if (item !== null && typeof item === 'object' && 'description' in item) {
          const row = item as { description?: unknown; quantity?: unknown };
          const description = typeof row.description === 'string' || typeof row.description === 'number' ? String(row.description) : '';
          const quantity = typeof row.quantity === 'string' || typeof row.quantity === 'number' ? ` ×${row.quantity}` : '';
          return `${description}${quantity}`;
        }
        return String(item);
      });
      return parts.length > 0 ? parts.join(this.translate.instant('expense.edit_requests.detail.items_separator')) : '—';
    }
    if (value !== null && typeof value === 'object' && 'raw_text' in value) {
      const raw = (value as { raw_text?: unknown }).raw_text;
      return typeof raw === 'string' && raw !== '' ? raw : '—';
    }
    return '—';
  }
}

/** "expense_attachments/abc.pdf" → "abc.pdf" (display only) */
function basename(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1] || path;
}
