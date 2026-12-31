import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DecimalPipe } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { IconComponent } from '@shared/ui/icon/icon.component';

export interface LineItem {
  description: string;
  quantity: number;
  unit_price: number;
}

/** an expense's stored items as editor rows; a quick expense's free text ({ raw_text }) becomes the first row */
export function storedLineItems(value: unknown): LineItem[] {
  if (Array.isArray(value)) {
    return (value as Partial<LineItem>[]).map((row) => ({
      description: row.description ?? '',
      quantity: Number(row.quantity ?? 1),
      unit_price: Number(row.unit_price ?? 0),
    }));
  }
  const raw = rawLineItems(value);
  return raw === null ? [] : [{ description: raw, quantity: 1, unit_price: 0 }];
}

/** the free text of a quick expense's items, or null */
export function rawLineItems(value: unknown): string | null {
  if (value !== null && typeof value === 'object' && 'raw_text' in value) {
    const raw = value.raw_text;
    return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : null;
  }
  return null;
}

/**
 * Line items editor (plan 11.10, T4/T5/D3): rows with a running total and a
 * NON-BLOCKING warning when the total differs from the expense amount.
 */
@Component({
  selector: 'app-line-items-editor',
  standalone: true,
  imports: [DecimalPipe, TranslatePipe, FormsModule, ButtonModule, InputTextModule, InputNumberModule, IconComponent],
  template: `
    <div class="u-column u-gap-2 u-full">
      @for (item of items(); track $index; let i = $index) {
        <div class="line-items__row">
          <input
            pInputText
            type="text"
            [(ngModel)]="item.description" [name]="'li-desc-' + i"
            (ngModelChange)="change()"
            [placeholder]="'expense.form.line_items.description' | translate"
            [attr.aria-label]="'expense.form.line_items.description' | translate"
          />
          <p-inputnumber [locale]="'en-US'"
            [(ngModel)]="item.quantity" [name]="'li-qty-' + i"
            (ngModelChange)="change()"
            [min]="1"
            [showButtons]="true"
            [ariaLabel]="'expense.form.line_items.quantity' | translate"
          />
          <div class="line-items__cell-price">
            <p-inputnumber [locale]="'en-US'"
              [(ngModel)]="item.unit_price" [name]="'li-price-' + i"
              (ngModelChange)="change()"
              [minFractionDigits]="2"
              [maxFractionDigits]="2"
              [min]="0"
              mode="decimal"
              [ariaLabel]="'expense.form.line_items.unit_price' | translate"
            />
          </div>
          <p-button severity="danger" [text]="true" (onClick)="removeRow(i)" [ariaLabel]="'common.remove' | translate">
            <ng-template pTemplate="icon"><app-icon name="trash" [size]="14" /></ng-template>
          </p-button>
        </div>
      }
      @if (items().length === 0) {
        <!-- W5 (round 6): the list may be emptied (OWNER-7) — and then it says so, instead of showing nothing -->
        <p class="u-small u-muted u-m-0" role="status">{{ 'expense.form.line_items.empty' | translate }}</p>
      }
      <div>
        <p-button [label]="'expense.form.line_items.add' | translate" size="small" [outlined]="true" (onClick)="addRow()" />
      </div>
      <div class="line-items__total">
        <span>{{ 'expense.form.line_items.total' | translate }}:</span>
        <strong class="u-bidi">{{ total() | number: '1.2-2' }}</strong>
        {{ 'common.egp' | translate }}
      </div>
      @if (mismatch()) {
        <div class="line-items__warning" role="status">
          <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
          {{ 'expense.form.line_items.mismatch' | translate }}
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LineItemsEditorComponent {
  amount = input<number>(0);

  items = signal<LineItem[]>([{ description: '', quantity: 1, unit_price: 0 }]);
  itemsChange = output<LineItem[]>();

  total = computed(() =>
    this.items().reduce((sum, item) => sum + (item.quantity || 0) * (item.unit_price || 0), 0),
  );

  mismatch = computed(() => {
    const amount = this.amount();
    return amount > 0 && Math.abs(this.total() - amount) > 0.009;
  });

  addRow(): void {
    this.items.update((rows) => [...rows, { description: '', quantity: 1, unit_price: 0 }]);
    this.change();
  }

  /** W5 (round 6): the last row may go too — the page then sends the empty list; before, «إزالة» on the only row did nothing */
  removeRow(index: number): void {
    this.items.update((rows) => rows.filter((_, i) => i !== index));
    this.change();
  }

  /** the rows an expense already has (an edit request starts from them); an empty or missing list empties the editor */
  preset(rows: LineItem[] | null | undefined): void {
    const stored = Array.isArray(rows) ? rows : [];
    this.items.set(stored.length > 0 ? stored.map((r) => ({ ...r })) : []);
  }

  change(): void {
    this.itemsChange.emit(this.items());
  }
}
