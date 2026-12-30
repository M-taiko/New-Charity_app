import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ToastService } from '@core/errors/toast.service';
import { iconClass } from '@shared/ui/icon/icon-class';
import { isEditableTarget, isUndoKey, undoShortcutLabel } from '@shared/lib/undo-shortcut';

/** Success / error / info messages, app-wide (plan 16.2 + T6-40 semantic colors). */
@Component({
  selector: 'app-toast-host',
  standalone: true,
  imports: [TranslatePipe],
  host: {
    '(document:keydown)': 'onKeydown($event)',
  },
  template: `
    <div class="toast-host z-toasts" role="status" aria-live="polite">
      @for (toast of svc.toasts(); track toast.id) {
        <div class="toast-host__item z-toast z-toast-{{ toneClass(toast.tone) }}">
          <i class="toast-host__icon" [class]="'toast-host__icon ' + iconClass(iconFor(toast.tone))" aria-hidden="true"></i>
          <span class="toast-host__text">{{ toast.message }}</span>
          @if (toast.undo) {
            <button type="button" class="toast-host__undo" (click)="svc.undo(toast.id)">
              {{ 'common.undo' | translate }}
              <kbd class="toast-host__key" aria-hidden="true">{{ shortcut }}</kbd>
            </button>
          }
          <button type="button" class="toast-host__close z-btn z-btn-text z-btn-rounded z-btn-icon-only z-btn-sm" (click)="svc.dismiss(toast.id)" [attr.aria-label]="'common.close' | translate">
            <i class="pi pi-times" aria-hidden="true"></i>
          </button>
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastHostComponent {
  readonly iconClass = iconClass;

  readonly svc = inject(ToastService);

  /** the shortcut as this platform writes it */
  readonly shortcut = undoShortcutLabel();

  onKeydown(event: KeyboardEvent): void {
    if (isUndoKey(event) && !isEditableTarget(event.target) && this.svc.undoLatest()) {
      event.preventDefault();
    }
  }

  /** the kit names its toast tones info / success / warn / danger */
  toneClass(tone: 'success' | 'error' | 'info'): string {
    return tone === 'error' ? 'danger' : tone;
  }

  iconFor(tone: 'success' | 'error' | 'info'): string {
    if (tone === 'success') {
      return 'check-circle';
    }
    return tone === 'error' ? 'exclamation-triangle' : 'info-circle';
  }
}
