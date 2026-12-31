import type {
  AfterViewInit,
} from '@angular/core';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { MoneyPipe } from '@shared/pipes/money.pipe';
import { MotionService } from '@core/motion/motion.service';
import { IconComponent } from '@shared/ui/icon/icon.component';
import type { ModuleAccent } from '@shared/ui/icon/icon.component';
import { SparklineComponent } from '@shared/ui/sparkline/sparkline.component';

/** the kit tone (zad-kit.css `tone-*`) that carries each status meaning */
const TONE_CLASS: Record<string, string> = {
  success: 'green',
  warning: 'amber',
  danger: 'red',
  info: 'sky',
  primary: 'neutral',
};

/**
 * Stat tile (plan 11.2): label, hero figure in the display face, companion
 * line. The figure counts up once per session view when motion allows (12.2).
 * T7-09: `accent` + `iconName` render the module chip — each module is
 * recognizable by its accent in tiles as in headers and navigation.
 *
 * R4-04: every tile of a KPI row carries its icon (20px glyph in a soft
 * circle, in the row's module accent) — a row never mixes tiles with and
 * without one. The card reads its own width (the host is its query container)
 * so a narrow tile in a five-up row tightens instead of overflowing.
 */
@Component({
  selector: 'app-stat-tile',
  standalone: true,
  imports: [TranslatePipe, MoneyPipe, IconComponent, SparklineComponent],
  template: `
    <div
      class="stat-tile z-kpi"
      [class.stat-tile--wide]="wide()"
      [class.stat-tile--inset]="inset()"
      [class.stat-tile--icon-circle]="circle()"
      [class]="toneClass()"
    >
      <div class="z-kpi-glow" aria-hidden="true"></div>
      <div class="stat-tile__head z-kpi-top">
        <div class="z-kpi-title">
          <!-- R3-06: the icon renders whenever iconName is set — accent is
               optional (a neutral chip), not a precondition. The kit's chip
               sits at the row's far corner, which is what the circle variant asked for -->
          @if (iconName() !== '') {
            <span class="stat-tile__icon z-kpi-chip" [class.stat-tile__circle]="circle()" [attr.data-chip]="accent() || null">
              <app-icon [name]="iconName()" [chip]="accent()" [size]="20" />
            </span>
          }
          <span class="stat-tile__label z-kpi-label">{{ label() | translate }}</span>
        </div>
        @if (icon()) {
          <ng-content select="[icon]" />
        }
      </div>
      <!-- the figure and the currency unit are two elements: the count-up
           writes into the FIGURE only. It used to set textContent on the
           whole value line, which deleted the "ج.م" unit from every non-zero
           money tile (a zero skips the animation — so only "0.00 ج.م" kept it) -->
      @if (money()) {
        <span class="stat-tile__value z-kpi-value" [class.stat-tile__value--hero]="hero()">
          <!-- N-09: the figure's box is sized by the FINAL figure (the hidden
               sizer). The count-up rewrites the number every frame and used to
               change its width with it, nudging the chip beside the tile -->
          <span class="stat-tile__figure">
            <span class="stat-tile__number">{{ displayValue() | money: false }}</span>
            <span class="stat-tile__sizer" aria-hidden="true">{{ finalFigure() | money: false }}</span>
          </span>
          <span class="stat-tile__currency z-kpi-unit">{{ 'common.egp' | translate }}</span>
        </span>
      } @else {
        <span class="stat-tile__value z-kpi-value" [class.stat-tile__value--hero]="hero()">
          <span class="stat-tile__number">{{ displayValue() }}</span>
        </span>
      }
      @if (caption()) {
        <span class="stat-tile__caption z-kpi-foot">{{ caption() | translate: captionParams() }}</span>
      }
      <!-- N-09: with reserveSpark, the delta line and the sparkline have
           their place before the slow request that fills them arrives — the
           tile is as tall at first paint as it will be -->
      @if (delta() !== null || reserveSpark()) {
        <span
          class="stat-tile__delta z-kpi-delta z-kpi-foot"
          [class.stat-tile__delta--reserved]="delta() === null"
          [class.is-up]="(delta() ?? 0) > 0"
          [class.is-down]="(delta() ?? 0) < 0"
          [attr.aria-hidden]="delta() === null || null"
        >
          <i class="pi" [class]="(delta() ?? 0) > 0 ? 'pi pi-arrow-up-right' : (delta() ?? 0) < 0 ? 'pi pi-arrow-down-right' : 'pi pi-minus'" aria-hidden="true"></i>
          {{ abs(delta() ?? 0) }}%
        </span>
      }
      @if (hint()) {
        <span class="stat-tile__caption z-kpi-foot u-bidi">{{ hint() }}</span>
      }
      <!-- the kit pins the sparkline to the card's bottom edge, under the text -->
      @if (spark().length > 1 || reserveSpark()) {
        <span class="stat-tile__spark z-kpi-spark" [class.stat-tile__spark--reserved]="spark().length <= 1">
          <app-sparkline [values]="spark().length > 1 ? spark() : noSpark" [tone]="(delta() ?? 0) >= 0 ? 'up' : 'down'" />
        </span>
      }
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatTileComponent implements AfterViewInit {
  label = input.required<string>();
  value = input<string | number>(0);
  money = input(false);
  hero = input(false);
  wide = input(false);
  inset = input(false);
  caption = input('');
  /** interpolation params for the caption key (e.g. { n: 17 }) */
  captionParams = input<Record<string, unknown> | null>(null);
  hint = input('');
  icon = input(false);
  /** module key (T7-09) — renders the icon as a chip in the module accent */
  accent = input<ModuleAccent | ''>('');
  /** Tabler icon name shown as the accent chip (T7-09) */
  iconName = input('');
  /**
   * Colours the VALUE — and only when the figure is not zero. A tone carries
   * meaning (incoming green, outgoing red); a coloured `0.00` carries none.
   * It no longer adds a 4px top bar: a KPI row has one shape, and four
   * different coloured bars over one row said nothing (R3-06 / R4-04).
   */
  tone = input<'' | 'success' | 'warning' | 'danger' | 'info' | 'primary'>('');
  /** RD-3.2 pattern 3 — circular status icon chip at the card's far corner */
  circle = input(false);
  /** RD-4.10 — tinted mini-card: tint background + tinted border (custody detail) */
  tinted = input(false);
  /** D-05: percent change vs the previous period — renders the ▲/▼ delta chip */
  delta = input<number | null>(null);
  /** D-05: sparkline values (oldest first) rendered as the card's bottom area */
  spark = input<number[]>([]);
  /**
   * N-09: the tile WILL get a delta and a sparkline, from a request that is
   * still running — reserve their two rows now (invisible) so the tile keeps
   * one height from its first frame. Off by default: a tile that never gets
   * a sparkline must not carry two empty rows.
   */
  reserveSpark = input(false);

  /** a flat, hidden stand-in for a sparkline that has not arrived */
  protected readonly noSpark: number[] = [0, 0];

  /** the final figure the count-up ends on */
  protected readonly finalFigure = computed(() => this.value());

  abs(n: number): number {
    return Math.abs(n);
  }

  /** the figure is exactly zero ("0", "0.00") — a tone on it would be decoration */
  private zero = computed(() => {
    const raw = this.value();
    return (typeof raw === 'string' ? Number.parseFloat(raw) : raw) === 0;
  });

  /**
   * tinted → `stat-tile--tinted stat-tile--tint-<tone>` (the custody-detail
   * mini-cards, unchanged); plain → `stat-tile--accent-<tone>`, which colours
   * the value only, and not on a zero figure. Either way the kit's tone rides
   * along: it paints the card's chip and glow (the status meaning maps onto
   * the pattern's green / amber / red / sky).
   */
  toneClass = computed(() => {
    const tone = this.tone();
    const kit = `tone-${TONE_CLASS[tone] ?? 'neutral'}`;
    if (!tone) {
      return kit;
    }
    if (this.tinted()) {
      return `stat-tile--tinted stat-tile--tint-${tone} ${kit}`;
    }
    return this.zero() ? kit : `stat-tile--accent-${tone} ${kit}`;
  });

  private motion = inject(MotionService);
  private counted = false;

  /** the figure of the count-up's current frame; null = the value itself */
  private readonly counting = signal<number | null>(null);

  /**
   * What the tile shows. The count-up goes through here, never into the element: writing its
   * text took the node Angular updates away, and a total then kept its first figure after
   * every filter and search.
   */
  readonly displayValue = computed(() => this.counting() ?? this.value());

  ngAfterViewInit(): void {
    const target = this.parse(this.value());
    if (!this.money() || this.counted || this.motion.level() === 'off' || !target) {
      return;
    }
    this.counted = true;
    this.countUp(target);
  }

  private parse(v: string | number): number | null {
    const n = typeof v === 'string' ? parseFloat(v) : v;
    return isFinite(n) ? n : null;
  }

  /** 600ms one-shot count-up; a value that changes meanwhile ends it */
  private countUp(target: number): void {
    const start = performance.now();
    const dur = 600;
    const step = (now: number): void => {
      const t = Math.min((now - start) / dur, 1);
      if (t < 1 && this.parse(this.value()) === target) {
        this.counting.set(target * (1 - Math.pow(1 - t, 3)));
        requestAnimationFrame(step);
      } else {
        this.counting.set(null);
      }
    };
    requestAnimationFrame(step);
  }
}
