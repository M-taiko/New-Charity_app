import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { EnumLabelPipe } from '@shared/pipes/enum-label.pipe';
import { iconClass } from '@shared/ui/icon/icon-class';

/**
 * The stamp (plan 10.1.3): a kit tag (`z-tag`) — meaning carried by icon + label;
 * the pattern's green / amber / rose / blue / neutral tints do the rest. Variants
 * come from the semantic mapping below.
 */
const STAMP_SHAPES: Record<string, { variant: string; icon: string }> = {
  // custody statuses
  pending: { variant: 'pending', icon: 'clock' },
  // R2-08: the bare "i" glyph read as a dot — accepted gets the clear check
  accepted: { variant: 'info', icon: 'success' },
  active: { variant: 'success', icon: 'success' },
  rejected: { variant: 'danger', icon: 'rejected' },
  cancelled: { variant: 'neutral', icon: 'closed' },
  closed: { variant: 'neutral', icon: 'closed' },
  partially_returned: { variant: 'info', icon: 'return' },
  pending_return: { variant: 'pending', icon: 'hourglass' },
  // transfers / requests
  approved: { variant: 'success', icon: 'success' },
  direct: { variant: 'info', icon: 'edit' },
  // review
  reviewed: { variant: 'success', icon: 'success' },
  not_reviewed: { variant: 'pending', icon: 'clock' },
  // cases
  in_progress: { variant: 'pending', icon: 'clock' },
  resolved: { variant: 'success', icon: 'success' },
  completed: { variant: 'success', icon: 'success' },
  // purchase
  purchased: { variant: 'info', icon: 'purchase' },
  // salary
  draft: { variant: 'neutral', icon: 'edit' },
  recorded: { variant: 'info', icon: 'success' },
  // broadcasts
  active_broadcast: { variant: 'success', icon: 'broadcast' },
  inactive: { variant: 'neutral', icon: 'closed' },
};

/** the kit tag that paints each variant */
const VARIANT_TAG: Record<string, string> = {
  success: 'z-tag-good',
  info: 'z-tag-info',
  pending: 'z-tag-warn',
  danger: 'z-tag-bad',
  neutral: '',
};

@Component({
  selector: 'app-status-stamp',
  standalone: true,
  imports: [EnumLabelPipe],
  template: `
    <span class="stamp z-tag z-tag-rounded" [class]="classes()" [class.stamp--lg]="large()" [class.stamp--stamp-in]="stampIn()">
      <i [class]="iconClass(shape().icon)" aria-hidden="true"></i>
      <span>{{ status() | enumLabel: namespace() }}</span>
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusStampComponent {
  readonly iconClass = iconClass;

  status = input.required<string>();
  namespace = input.required<string>();
  large = input(false);
  stampIn = input(false);

  shape = computed(() => STAMP_SHAPES[this.status()] ?? { variant: 'neutral', icon: 'info' });

  /** the variant's own class (what the specs and gates read) and the kit tag that paints it */
  classes = computed(() => {
    const variant = this.shape().variant;
    return `stamp--${variant} ${VARIANT_TAG[variant] ?? ''}`;
  });
}
