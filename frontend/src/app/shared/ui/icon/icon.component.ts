import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { iconClass } from './icon-class';

/**
 * An icon of the Zad UI pattern's set: a PrimeIcons glyph (`<i class="pi pi-…">`).
 * A concept maps to its glyph once — icon-map.ts.
 *
 * `size` is one of the kit's steps (12 / 14 / 16 / 18 / 20 px); it becomes a
 * host class, never an inline value — the pattern's icon contract.
 *
 * `chip` (T6-40) paints the glyph in a module accent — for stat tiles, page
 * headers, section nav and empty states: chip="custodies|expenses|treasury|cases|hr|tasks|procurement|reports".
 */

/** the eight module accent keys (T6-40) — shared by every accent input (T7-09) */
export type ModuleAccent = 'custodies' | 'expenses' | 'treasury' | 'cases' | 'hr' | 'tasks' | 'procurement' | 'reports';

const SIZE_STEPS: readonly (readonly [number, string])[] = [
  [12, 'icon--xs'],
  [14, 'icon--sm'],
  [16, 'icon--md'],
  [18, 'icon--lg'],
  [20, 'icon--xl'],
];

@Component({
  selector: 'app-icon',
  standalone: true,
  template: `<i [class]="glyph()" aria-hidden="true"></i>`,
  host: { '[class]': 'hostClass()' },
  styles: `
    :host {
      display: inline-flex;
      flex-shrink: 0;
      font-size: 1rem;
    }

    /* the size is the host's: the glyph's own class sets a font size of its own,
       which made every size come out the same */
    :host > .pi {
      font-size: inherit;
    }

    :host(.icon--xs) {
      font-size: 0.75rem;
    }

    :host(.icon--sm) {
      font-size: 0.875rem;
    }

    :host(.icon--lg) {
      font-size: 1.125rem;
    }

    :host(.icon--xl) {
      font-size: 1.25rem;
    }

    /* chip = the module accent as a PLAIN colored glyph — no box, no border,
       no tinted square behind the icon (the icon itself is the visual) */
    :host(.chip-icon) {
      color: var(--chip-fg, var(--color-primary));
    }

    :host(.chip-icon--custodies) {
      --chip-fg: var(--accent-custodies);
    }

    :host(.chip-icon--expenses) {
      --chip-fg: var(--accent-expenses);
    }

    :host(.chip-icon--treasury) {
      --chip-fg: var(--accent-treasury);
    }

    :host(.chip-icon--cases) {
      --chip-fg: var(--accent-cases);
    }

    :host(.chip-icon--hr) {
      --chip-fg: var(--accent-hr);
    }

    :host(.chip-icon--tasks) {
      --chip-fg: var(--accent-tasks);
    }

    :host(.chip-icon--procurement) {
      --chip-fg: var(--accent-procurement);
    }

    :host(.chip-icon--reports) {
      --chip-fg: var(--accent-reports);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IconComponent {
  name = input.required<string>();
  size = input(18);
  /** domain accent chip: custodies|expenses|treasury|cases|hr|tasks|procurement|reports */
  chip = input<ModuleAccent | ''>('');

  readonly glyph = computed(() => iconClass(this.name()));

  readonly hostClass = computed(() => {
    const [, step] = SIZE_STEPS.find(([px]) => px === this.size()) ?? SIZE_STEPS[3];
    const chip = this.chip();
    return chip === '' ? step : `${step} chip-icon chip-icon--${chip}`;
  });
}
