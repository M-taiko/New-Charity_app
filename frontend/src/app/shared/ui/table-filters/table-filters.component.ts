import { ChangeDetectionStrategy, Component, Directive, ElementRef, HostListener, TemplateRef, computed, effect, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgTemplateOutlet } from '@angular/common';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { MultiSelectModule } from 'primeng/multiselect';
import { InputTextModule } from 'primeng/inputtext';
import { DatePickerModule } from 'primeng/datepicker';
import type { TableFilterDef, TableFilterValue } from '@shared/lib/table-filters';
import { activeFilterCount, fieldValue, isFilterActive } from '@shared/lib/table-filters';
import { isoToDate, toIsoDate } from '@shared/lib/date';

/**
 * T6-30 custom filter renderer: <ng-template appFilterCustom="direction" let-ctx>
 * receives { $implicit: currentValue, key, set: (value) => void } — e.g. the
 * expense direction cascade reuses direction-picker through this hook.
 */
@Directive({ selector: '[appFilterCustom]' })
export class FilterCustomDirective {
  appFilterCustom = input.required<string>();
  template = inject(TemplateRef<unknown>);
}

/**
 * The one filter UI (T6-30): a "Filters" button with an active-count badge
 * opening a panel, a row of removable chips for active filters, "Clear all",
 * and per-type controls (text with debounce, select, multiselect, boolean,
 * number/date ranges, month). Values are validated by type, applied on
 * "Apply" (live for text). The address is the table's (W2: it rebuilds the
 * whole list query — `DataTableComponent.syncAddress`), so links and refresh
 * reproduce a filtered view. Rendered by app-data-table — never by a page.
 */
@Component({
  selector: 'app-table-filters',
  standalone: true,
  imports: [TranslatePipe, FormsModule, ButtonModule, SelectModule, MultiSelectModule, InputTextModule, DatePickerModule, NgTemplateOutlet],
  template: `
    <div class="table-filters">
      <p-button [outlined]="true" size="small" severity="secondary" (onClick)="toggle()">
        <span class="u-flex u-gap-1 u-center">
          <svg width="16" height="16" aria-hidden="true"><use href="assets/icons/sprite.svg#tabler-filter" /></svg>
          {{ 'common.filters' | translate }}
          @if (activeCount() > 0) {
            <span class="app-tabs__badge">{{ activeCount() }}</span>
          }
        </span>
      </p-button>

      @if (panelOpen()) {
        <div class="table-filters__panel" role="dialog" [attr.aria-label]="'common.filters' | translate" [style.inset-inline-start]="panelOffset()">
          @for (def of visibleDefs(); track def.key) {
            <label class="table-filters__field" [class.table-filters__field--range]="def.type === 'number-range' || def.type === 'date-range'">
              <span class="table-filters__label" [attr.id]="'filter-label-' + def.key">{{ def.label | translate }}</span>
              @switch (def.type) {
                @case ('text') {
                  <input pInputText type="search" [ngModel]="textValue(def.key)" (ngModelChange)="setDraft(def.key, $event)" name="f-{{ def.key }}" />
                }
                @case ('select') {
                  <p-select appendTo="body" [ariaLabelledBy]="'filter-label-' + def.key" [options]="optionsFor(def)" optionLabel="label" optionValue="value"
                            [ngModel]="draftValue(def.key)" (ngModelChange)="setDraft(def.key, $event)"
                            [showClear]="true" name="f-{{ def.key }}" styleClass="u-full" />
                }
                @case ('multiselect') {
                  <p-multiselect appendTo="body" [ariaLabelledBy]="'filter-label-' + def.key" [options]="optionsFor(def)" optionLabel="label"
                            [ngModel]="draftValue(def.key) ?? []" (ngModelChange)="setDraft(def.key, $event)"
                            name="f-{{ def.key }}" styleClass="u-full" [display]="'chip'" />
                }
                @case ('boolean') {
                  <!-- "نعم" or "لا", and nothing chosen = both. A switch cannot say "only the no's",
                       and a select of the raw values said "true" -->
                  <p-select appendTo="body" [ariaLabelledBy]="'filter-label-' + def.key" [options]="yesNo" optionLabel="label" optionValue="value"
                            [ngModel]="booleanValue(def.key)" (ngModelChange)="setDraft(def.key, $event)"
                            [showClear]="true" name="f-{{ def.key }}" styleClass="u-full" />
                }
                @case ('number-range') {
                  <span class="table-filters__range">
                    <input pInputText type="number" [placeholder]="'common.min' | translate"
                           [ngModel]="rangePart(def.key, 'min')" (ngModelChange)="setRange(def.key, 'min', $event)" name="f-{{ def.key }}-min" />
                    <input pInputText type="number" [placeholder]="'common.max' | translate"
                           [ngModel]="rangePart(def.key, 'max')" (ngModelChange)="setRange(def.key, 'max', $event)" name="f-{{ def.key }}-max" />
                  </span>
                }
                @case ('date-range') {
                  <!-- W22 (round 6, F-164): dd/mm/yy on screen (the PrimeNG translation default),
                       ISO in the bag — the picker holds a Date in transit and each edge converts -->
                  <span class="table-filters__range">
                    <p-datepicker appendTo="body" [ariaLabelledBy]="'filter-label-' + def.key" view="date" [showIcon]="true"
                                  [placeholder]="'common.from' | translate"
                                  [ngModel]="isoToDate(rangePart(def.key, 'from'))" (ngModelChange)="setRange(def.key, 'from', toIsoDate($event))"
                                  name="f-{{ def.key }}-from" />
                    <p-datepicker appendTo="body" [ariaLabelledBy]="'filter-label-' + def.key" view="date" [showIcon]="true"
                                  [placeholder]="'common.to' | translate"
                                  [ngModel]="isoToDate(rangePart(def.key, 'to'))" (ngModelChange)="setRange(def.key, 'to', toIsoDate($event))"
                                  name="f-{{ def.key }}-to" />
                  </span>
                }
                @case ('month') {
                  <p-datepicker appendTo="body" [ariaLabelledBy]="'filter-label-' + def.key" view="month" dateFormat="mm/yy"
                                [ngModel]="monthToDate(draftValue(def.key))" (ngModelChange)="setDraft(def.key, monthIso($event))"
                                name="f-{{ def.key }}" styleClass="u-full" />
                }
                @default {
                  @if (customTemplates()[def.key]; as tpl) {
                    <ng-container
                      [ngTemplateOutlet]="tpl"
                      [ngTemplateOutletContext]="customContext(def)"
                    />
                  } @else {
                    <span class="u-small u-muted">{{ 'common.filter_custom' | translate }}</span>
                  }
                }
              }
            </label>
          }
          <span class="table-filters__actions">
            <p-button [label]="'common.clear_all' | translate" severity="secondary" [text]="true" size="small" (onClick)="clearAll()" />
            <p-button [label]="'common.apply' | translate" size="small" (onClick)="apply()" />
          </span>
        </div>
      }

      @if (chips().length > 0) {
        <div class="table-filters__chips" role="list">
          @for (chip of chips(); track chip.key) {
            <button type="button" class="table-filters__chip" (click)="remove(chip.key)">
              {{ chip.label }}
              <svg width="12" height="12" aria-hidden="true"><use href="assets/icons/sprite.svg#tabler-x" /></svg>
            </button>
          }
          <button type="button" class="table-filters__chip table-filters__chip--clear" (click)="clearAll()">
            {{ 'common.clear_all' | translate }}
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    .table-filters {
      position: relative;
      display: flex;
      align-items: center;
      gap: var(--space-2);
      flex-wrap: wrap;
    }
    .table-filters__panel {
      position: absolute;
      inset-block-start: calc(100% + var(--space-2));
      /* flush with the table card's start edge — the component measures it when the panel opens */
      inset-inline-start: 0;
      z-index: 60;
      background: var(--color-surface);
      border: 1px solid var(--color-hairline);
      border-radius: var(--radius-m);
      box-shadow: 2px 2px 0 var(--color-hairline);
      padding: var(--space-3);
      box-sizing: border-box;
      /* AS WIDE AS ITS FIELDS NEED ON ONE LINE, and never wider than the table card (a size
         container: 100cqw is the card's inner width) — past that the fields wrap. It used to be
         a fixed three-column grid of 190px: a range's two date pickers were squeezed into one
         cell, landed on top of each other and ran out of the panel. */
      display: flex;
      flex-wrap: wrap;
      align-items: flex-start;
      gap: var(--space-3);
      inline-size: max-content;
      max-inline-size: min(46rem, 100cqw);
    }
    .table-filters__field {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
      font-size: var(--text-xs);
      flex: 1 1 10.5rem;
      min-inline-size: min(10.5rem, 100%);
      max-inline-size: 13rem;
    }
    /* a range holds two controls: room for both */
    .table-filters__field--range {
      flex-basis: 21rem;
      min-inline-size: min(21rem, 100%);
      max-inline-size: 26rem;
    }
    .table-filters__label {
      color: var(--color-text-muted);
      font-weight: 600;
    }
    .table-filters__range {
      display: flex;
      gap: var(--space-1);
    }
    .table-filters__range > * {
      min-width: 0;
      flex: 1 1 0;
    }
    .table-filters__actions {
      flex-basis: 100%;
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
    }
    .table-filters__chips {
      display: flex;
      gap: var(--space-1);
      flex-wrap: wrap;
    }
    .table-filters__chip {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      border: 1px solid var(--color-hairline);
      border-radius: var(--radius-full);
      background: var(--color-surface-inset);
      color: var(--color-text);
      font-size: var(--text-2xs);
      font-weight: 600;
      padding: 2px var(--space-2);
      cursor: pointer;
    }
    .table-filters__chip:hover {
      border-color: var(--color-control-border);
    }
    .table-filters__chip--clear {
      background: transparent;
      color: var(--color-text-muted);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TableFiltersComponent {
  defs = input.required<TableFilterDef[]>();
  values = model<Record<string, TableFilterValue | undefined>>({});
  /** options resolved for lookup defs by the host (keyed by filter key) */
  lookupOptions = input<Record<string, { value: unknown; label: string }[]>>({});
  /** custom renderer templates by filter key (T6-30 type:'custom') */
  customTemplates = input<Record<string, TemplateRef<unknown> | null>>({});
  /** the loaded rows — a def with optionsFrom:\'rows\' derives its options from them */
  rows = input<unknown[]>([]);

  applied = output<Record<string, TableFilterValue | undefined>>();
  /** N-02: the panel was opened — the table closes the saved-views panel, the two never lie on top of each other */
  opened = output();

  panelOpen = signal(false);
  draft = signal<Record<string, TableFilterValue | undefined>>({});
  private translate = inject(TranslateService);
  protected readonly toIsoDate = toIsoDate;
  protected readonly isoToDate = isoToDate;
  /** the month picker's edge: a Date in, YYYY-MM out (and back for the model) */
  protected monthIso(value: Date | string | null): string | null {
    return toIsoDate(value)?.slice(0, 7) ?? null;
  }
  protected monthToDate(value: unknown): Date | null {
    const s = value == null ? null : String(value);
    return s && /^\d{4}-\d{2}$/.test(s) ? new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, 1) : null;
  }
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** where the panel opens, from the control's start edge (see `placePanel`) */
  readonly panelOffset = signal('0px');

  /** the two answers of a yes/no filter, in the app's language */
  readonly yesNo = [
    { value: true, label: this.translate.instant('common.true') },
    { value: false, label: this.translate.instant('common.false') },
  ];

  toggle(): void {
    if (this.panelOpen()) {
      this.panelOpen.set(false);
      return;
    }
    this.panelOpen.set(true);
    this.opened.emit();
    this.placePanel();
    // W18 (round 6, F-002/F-059): placePanel measures BEFORE the panel is laid
    // out — the vertical fit is decided once it has a box
    requestAnimationFrame(() => { this.fitPanel(); });
  }

  /** the window changed while the panel is open: it is put back against the card's edge */
  @HostListener('window:resize')
  onResize(): void {
    if (this.panelOpen()) {
      this.placePanel();
      requestAnimationFrame(() => { this.fitPanel(); });
    }
  }

  /**
   * W18 (round 6, F-002/F-059): the panel always opened BELOW the trigger — near the
   * bottom of a long page that put its far edge past the viewport with no way to see
   * it. After it opens: flip it ABOVE the trigger when there is room, else bring it
   * into view. On a phone its width is clamped to the viewport.
   */
  private fitPanel(): void {
    if (!this.panelOpen()) return;
    const panel = this.host.nativeElement.querySelector<HTMLElement>('.table-filters__panel');
    if (panel === null) return;
    const box = panel.getBoundingClientRect();
    const control = this.host.nativeElement.getBoundingClientRect();
    const margin = 8;
    if (box.bottom > window.innerHeight - margin) {
      const roomAbove = control.top - margin;
      if (box.height + margin <= roomAbove) {
        panel.style.insetBlockStart = 'auto';
        panel.style.insetBlockEnd = `calc(100% + var(--space-2))`;
      } else {
        panel.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      }
    } else {
      panel.style.insetBlockStart = '';
      panel.style.insetBlockEnd = '';
    }
    if (box.width > window.innerWidth - 2 * margin) {
      panel.style.maxInlineSize = `${window.innerWidth - 2 * margin}px`;
    }
  }

  /**
   * The panel opens flush with the TABLE CARD's start edge and is never wider
   * than the card. It is positioned from this control, which sits anywhere in
   * the toolbar, so the distance between the two is measured here.
   */
  private placePanel(): void {
    const control = this.host.nativeElement;
    const card = control.closest<HTMLElement>('.ledger-table');
    if (card === null) {
      return;
    }
    const cardStyle = getComputedStyle(card);
    const cardBox = card.getBoundingClientRect();
    const controlBox = control.getBoundingClientRect();
    const padding = parseFloat(cardStyle.paddingInlineStart) || 0;
    // from the control's start edge to the card's inner start edge, outward
    const outward = cardStyle.direction === 'rtl' ? cardBox.right - padding - controlBox.right : controlBox.left - (cardBox.left + padding);
    // inset-inline-start counts inward from the control's start edge: the start edge is on the right in RTL
    const inset = cardStyle.direction === 'rtl' ? -outward : outward;
    this.panelOffset.set(`${Math.round(inset)}px`);
  }

  /** a yes/no filter: true, false, or nothing chosen */
  booleanValue(key: string): boolean | null {
    const value = this.draft()[key];
    return typeof value === 'boolean' ? value : null;
  }

  readonly visibleDefs = computed(() =>
    this.defs()
      .filter((d) => !d.hidden && (d.type !== 'custom' || this.customTemplates()[d.key] != null))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
  );

  readonly activeCount = computed(() => activeFilterCount(this.values(), this.defs()));

  constructor() {
    effect(() => {
      // keep the draft in sync with applied values
      this.draft.set({ ...this.values() });
    });
  }

  /** typed draft accessors — template expressions can't spread objects */
  draftValue(key: string): TableFilterValue | undefined {
    return this.draft()[key];
  }

  textValue(key: string): string {
    const v = this.draft()[key];
    return typeof v === 'string' ? v : '';
  }

  setDraft(key: string, value: unknown): void {
    this.draft.update((d) => ({ ...d, [key]: value as TableFilterValue }));
  }

  /** setter handed to custom filter renderers via the template context */
  makeSetter(key: string): (value: unknown) => void {
    return (value: unknown) => { this.draft.update((d) => ({ ...d, [key]: value as TableFilterValue })); };
  }

  /**
   * The context a custom filter template receives through `let-ctx` — the
   * documented contract `{ $implicit: currentValue, key, set }`. `let-ctx`
   * binds to the context's `$implicit`, so that has to BE this object: it
   * used to be the bare value, and the template read `.$implicit` and `.set`
   * off it — a TypeError on every open, and the filter could never be set.
   */
  customContext(def: TableFilterDef): { $implicit: { $implicit: TableFilterValue | undefined; key: string; set: (value: unknown) => void } } {
    return { $implicit: { $implicit: this.draft()[def.key], key: def.key, set: this.makeSetter(def.key) } };
  }

  optionsFor(def: TableFilterDef): { value: unknown; label: string }[] {
    if (def.options) {
      return def.options;
    }
    const lookup = this.lookupOptions()[def.key];
    if (lookup) {
      return lookup;
    }
    if (def.optionsFrom === 'rows') {
      const field = def.field ?? def.key;
      const distinct = [...new Set(this.rows().map((r) => fieldValue(r, field)).filter((v) => v !== null && v !== undefined && v !== ''))];
      return distinct.sort((a, b) => String(a).localeCompare(String(b), 'ar')).map((v) => ({ value: v, label: String(v) }));
    }
    return [];
  }

  rangePart(key: string, part: string): number | string | null {
    const v = this.draft()[key] as Record<string, unknown> | undefined;
    const val = v?.[part];
    return (val as number | string | null) ?? null;
  }

  setRange(key: string, part: string, value: number | string | null): void {
    this.draft.update((d: Record<string, TableFilterValue | undefined>) => {
      const current = (d[key] as Record<string, unknown> | undefined) ?? {};
      return { ...d, [key]: { ...current, [part]: value === '' ? null : value } };
    });
  }

  apply(): void {
    this.values.set({ ...this.draft() });
    this.applied.emit({ ...this.draft() });
    this.panelOpen.set(false);
  }

  remove(key: string): void {
    const next = { ...this.values(), [key]: undefined };
    this.values.set(next);
    this.draft.set({ ...next });
    this.applied.emit(next);
  }

  /** the panel's own «مسح الكل»: the values and the chips emptied, announced to the table */
  clearAll(): void {
    this.clearValues();
    this.applied.emit({});
  }

  /**
   * W3 (round 6): the values and the chips emptied WITHOUT announcing — for the table, which then
   * announces once for everything it cleared (its filters and the search together).
   */
  clearValues(): void {
    const next: Record<string, TableFilterValue | undefined> = {};
    this.values.set(next);
    this.draft.set({});
  }

  /** chips for active filters with human labels */
  chips = computed(() => {
    const out: { key: string; label: string }[] = [];
    for (const def of this.defs()) {
      const value = this.values()[def.key];
      if (!isFilterActive(value)) {
        continue;
      }
      out.push({ key: def.key, label: `${this.translate.instant(def.label)}: ${this.describe(def, value)}` });
    }
    return out;
  });

  private describe(def: TableFilterDef, value: TableFilterValue | undefined): string {
    if (value === undefined || value === null || value === '') {
      return '';
    }
    if (def.type === 'select' || def.type === 'lookup') {
      const opt = (def.options ?? this.lookupOptions()[def.key] ?? []).find((o) => String(o.value) === String(value));
      return opt?.label ?? String(value);
    }
    if (def.type === 'boolean') {
      return this.translate.instant(value === true ? 'common.true' : 'common.false');
    }
    if (Array.isArray(value)) {
      return value.map((v) => String(v)).join(this.translate.instant('common.list_separator'));
    }
    if (value && typeof value === 'object') {
      return Object.entries(value as Record<string, unknown>)
        .filter(([, v]) => v !== null && v !== undefined && v !== '')
        .map(([k, v]) => `${this.translate.instant(k === 'min' || k === 'from' ? 'common.from' : 'common.to')}: ${String(v)}`)
        .join(' ');
    }
    return String(value);
  }
}
