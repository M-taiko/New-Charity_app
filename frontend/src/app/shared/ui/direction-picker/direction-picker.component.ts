import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { SelectModule } from 'primeng/select';
import type { DirectionItem, DirectionNode } from '@shared/models/api.models';

export interface DirectionSelection {
  category_id: number | null;
  item_id: number | null;
  /** the server's own rule (ExpenseDirectionRule): nothing deeper left to choose, and an item when the last level has any */
  complete: boolean;
}

/**
 * Cascading four-level direction picker (plan 11.6, T30/T31). Selection is
 * mandatory down to the last level. Emits on every level change. Stopped
 * categories and items are not offered, except the one already saved.
 */
@Component({
  selector: 'app-direction-picker',
  standalone: true,
  imports: [TranslatePipe, SelectModule, FormsModule],
  template: `
    <div class="u-column u-gap-3 u-full u-mt-2" role="group" [attr.aria-label]="'direction.picker.group' | translate">
      <div class="field">
        <label class="field__label" [for]="idBase() + '-l1'">
          {{ 'direction.picker.level_1' | translate }} @if (required()) { <span class="field__required" aria-hidden="true">*</span> }
        </label>
        <p-select appendTo="body"
          [inputId]="idBase() + '-l1'"
          [options]="level1()"
          optionLabel="name"
          optionValue="id"
          [(ngModel)]="selected1" name="selected1"
          (ngModelChange)="onLevel1()"
          [placeholder]="'common.choose' | translate"
          styleClass="u-full"
          [autofocus]="false"
        />
      </div>

      @if (level2().length) {
        <div class="field">
          <label class="field__label" [for]="idBase() + '-l2'">
            {{ 'direction.picker.level_2' | translate }}
          </label>
          <p-select appendTo="body"
            [inputId]="idBase() + '-l2'"
            [options]="level2()"
            optionLabel="name"
            optionValue="id"
            [(ngModel)]="selected2" name="selected2"
            (ngModelChange)="onLevel2()"
            [placeholder]="'common.choose' | translate"
            styleClass="u-full"
          />
        </div>
      }

      @if (level3().length) {
        <div class="field">
          <label class="field__label" [for]="idBase() + '-l3'">
            {{ 'direction.picker.level_3' | translate }}
          </label>
          <p-select appendTo="body"
            [inputId]="idBase() + '-l3'"
            [options]="level3()"
            optionLabel="name"
            optionValue="id"
            [(ngModel)]="selected3" name="selected3"
            (ngModelChange)="onLevel3()"
            [placeholder]="'common.choose' | translate"
            styleClass="u-full"
          />
        </div>
      }

      @if (items().length) {
        <div class="field">
          <label class="field__label" [for]="idBase() + '-item'">
            {{ 'direction.picker.item' | translate }} @if (required()) { <span class="field__required" aria-hidden="true">*</span> }
          </label>
          <p-select appendTo="body"
            [inputId]="idBase() + '-item'"
            [options]="items()"
            optionLabel="name"
            optionValue="id"
            [(ngModel)]="selectedItem" name="selectedItem"
            (ngModelChange)="emit()"
            [placeholder]="'common.choose' | translate"
            styleClass="u-full"
          />
          @if (selectedItem() && defaultAmount() !== null) {
            <p class="field__hint u-bidi">{{ 'direction.picker.default_amount' | translate }}: {{ defaultAmount() }}</p>
          }
        </div>
      }

      @if (required() && touched() && !complete()) {
        <p class="field__error">
          {{ 'direction.picker.incomplete' | translate }}
        </p>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DirectionPickerComponent {
  tree = input.required<DirectionNode[]>();
  idBase = input('dir');
  required = input(true);

  selectionChange = output<DirectionSelection>();

  selected1 = signal<number | null>(null);
  selected2 = signal<number | null>(null);
  selected3 = signal<number | null>(null);
  selectedItem = signal<number | null>(null);
  touched = signal(false);

  private counter = 0;
  readonly uid = `dir-${++DirectionPickerComponent.prototype.counter}-${Math.floor(Math.random() * 10000)}`;

  level1 = computed<DirectionNode[]>(() => offered(this.tree(), this.selected1()));
  level2 = computed<DirectionNode[]>(() => offered(this.find(this.selected1())?.children ?? [], this.selected2()));
  level3 = computed<DirectionNode[]>(() => offered(this.find(this.selected2())?.children ?? [], this.selected3()));
  /** the deepest category chosen so far */
  private node = computed<DirectionNode | undefined>(() => this.find(this.selected3() ?? this.selected2() ?? this.selected1()));
  items = computed<DirectionItem[]>(() => {
    return offered(this.node()?.items ?? [], this.selectedItem());
  });

  defaultAmount = computed<string | null>(() => {
    const item = this.items().find((i) => i.id === this.selectedItem());
    return item?.default_amount ?? null;
  });

  complete = computed(() => {
    const node = this.node();
    if (!node || node.children.some((child) => child.is_active)) {
      return false;
    }
    return this.selectedItem() !== null || !node.items.some((item) => item.is_active);
  });

  private find(id: number | null): DirectionNode | undefined {
    if (id === null) {
      return undefined;
    }
    const walk = (nodes: DirectionNode[]): DirectionNode | undefined => {
      for (const node of nodes) {
        if (node.id === id) {
          return node;
        }
        const child = walk(node.children);
        if (child) {
          return child;
        }
      }
      return undefined;
    };
    return walk(this.tree());
  }

  /**
   * Restore a saved selection (edit mode): resolves the ancestor chain of the
   * category from the tree and selects the item, then tells the form whether
   * the saved direction is complete.
   */
  seed(categoryId: number | null, itemId: number | null): void {
    if (categoryId === null) {
      return;
    }
    const path = this.findPath(categoryId);
    if (!path || path.length === 0) {
      return;
    }
    this.selected1.set(path[0] ?? null);
    this.selected2.set(path[1] ?? null);
    this.selected3.set(path[2] ?? null);
    this.selectedItem.set(itemId);
    this.emit();
  }

  private findPath(id: number, nodes: DirectionNode[] = this.tree(), acc: number[] = []): number[] | null {
    for (const node of nodes) {
      const next = [...acc, node.id];
      if (node.id === id) {
        return next;
      }
      const found = this.findPath(id, node.children, next);
      if (found) {
        return found;
      }
    }
    return null;
  }

  onLevel1(): void {
    this.selected2.set(null);
    this.selected3.set(null);
    this.selectedItem.set(null);
    this.touched.set(true);
    this.emit();
  }

  onLevel2(): void {
    this.selected3.set(null);
    this.selectedItem.set(null);
    this.touched.set(true);
    this.emit();
  }

  onLevel3(): void {
    this.selectedItem.set(null);
    this.touched.set(true);
    this.emit();
  }

  emit(): void {
    this.selectionChange.emit({
      category_id: this.selected3() ?? this.selected2() ?? this.selected1(),
      item_id: this.selectedItem(),
      complete: this.complete(),
    });
  }
}

/** what may be chosen: the active ones, and the one already chosen */
function offered<T extends { id: number; is_active: boolean }>(nodes: readonly T[], selected: number | null): T[] {
  return nodes.filter((node) => node.is_active || node.id === selected);
}
