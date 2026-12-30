import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  computed,
  contentChildren,
  effect,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import { FormsModule, NgControl } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { DialogModule } from 'primeng/dialog';
import { DialogFocusRestoreDirective } from '@core/primeng/dialog-focus-restore.directive';
import { SharedModule } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import type { HttpErrorResponse } from '@angular/common/http';
import type { ApiErrorBody } from '../../models/api.models';
import { KeyValueListComponent, type KeyValueItem } from '../key-value-list/key-value-list.component';
import { ToastService } from '@core/errors/toast.service';
import { UnsavedChangesService } from '@core/guards/unsaved-changes.guard';
import { announceInvalid } from '../form/valid-submit.directive';

/**
 * One pattern for every modal form (plan 11.14): inline field errors stay in
 * the page form; this host shows the general alert, keeps values on error,
 * and disables submit while sending (T25).
 *
 * N-06: `details` says what the form decides about, above its fields.
 *
 * The Zad UI pattern sizes a form's dialog by its number of fields: up to five
 * the pattern's own dialog, six to nine twice the width, ten or more the whole
 * screen with the page behind it held still — a long form is not a tall column
 * of inputs whose buttons fall off a short screen.
 */
const DOUBLE_FROM_FIELDS = 6;
const FULLSCREEN_FROM_FIELDS = 10;

type DialogSize = 'regular' | 'double' | 'fullscreen';

/** each size as the pattern declares it for `.z-dialog`, `--double` and `--fullscreen` */
const DIALOG_STYLE: Readonly<Record<DialogSize, Readonly<Record<string, string>>>> = {
  regular: { width: 'min(32rem, 94vw)' },
  double: { width: '94vw', 'max-width': '64rem' },
  fullscreen: { width: '100vw', height: '100dvh', 'max-height': 'none' },
};

@Component({
  selector: 'app-form-dialog',
  standalone: true,
  imports: [
    SharedModule,
    TranslatePipe,
    DialogModule,
    DialogFocusRestoreDirective,
    ButtonModule,
    FormsModule,
    KeyValueListComponent,
  ],
  template: `
    <p-dialog
      appendTo="body"
      appDialogFocusRestore
      [closeAriaLabel]="'common.close' | translate"
      [visible]="visible()"
      (visibleChange)="onVisibleChange($event)"
      [header]="header() | translate"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [styleClass]="'dialog dialog--' + size()"
      [breakpoints]="{ '576px': '100vw' }"
      [style]="dialogStyle()"
      [closable]="!sending()"
      [dismissableMask]="false"
      [closeOnEscape]="false"
    >
      @if (details().length) {
        <div class="confirm-details">
          <app-key-value-list [items]="details()" />
        </div>
      }
      <ng-content />
      @if (alert()) {
        <div class="dialog__alert" role="alert">
          <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
          <span>{{ alert() }}</span>
        </div>
      }
      <ng-template pTemplate="footer">
        <div class="u-flex u-gap-2 u-justify-end">
          <p-button
            [label]="'common.cancel' | translate"
            severity="secondary"
            [text]="true"
            (onClick)="cancel()"
            [disabled]="sending()"
          />
          <p-button
            [label]="submitLabel() | translate"
            (onClick)="submitNow()"
            [loading]="sending()"
            [disabled]="sending()"
          />
        </div>
      </ng-template>
    </p-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormDialogComponent {
  header = input.required<string>();
  submitLabel = input('common.save');
  sending = input(false);
  error = input<HttpErrorResponse | null>(null);
  /** what the form decides about (N-06) — the amount of a money movement first */
  details = input<readonly KeyValueItem[]>([]);

  visible = model(false);
  submit = output();
  closed = output();
  /** fires on ANY hide (mask click, Esc, cancel button) — pages that need to react (T6-16) */
  dismissed = output();

  /** every control the page projects into the dialog (W5): what the submit is checked against — and what its size follows */
  private readonly controls = contentChildren(NgControl, { descendants: true });

  readonly size = computed<DialogSize>(() => {
    const fields = this.controls().length;
    return fields >= FULLSCREEN_FROM_FIELDS ? 'fullscreen' : fields >= DOUBLE_FROM_FIELDS ? 'double' : 'regular';
  });

  readonly dialogStyle = computed<Readonly<Record<string, string>>>(() => DIALOG_STYLE[this.size()]);
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);

  alert = computed(() => {
    const err = this.error();
    if (!err) {
      return null;
    }
    const body = err.error as ApiErrorBody | null;
    return body?.message ?? null;
  });

  open(): void {
    this.visible.set(true);
  }

  /**
   * N-06: the disabled state is drawn after the handler ran — a click that lands before then submits nothing.
   * W5 (round 6): an invalid form is not submitted. It says so instead — every control touched (its
   * field paints its message), the first invalid one focused, one toast. Before, the dialog returned
   * silently.
   */
  submitNow(): void {
    if (this.sending()) {
      return;
    }
    if (!announceInvalid(this.controls(), this.scope(), this.toast, this.translate)) {
      return;
    }
    this.submit.emit();
  }

  /** the dialog lies under `<body>` (appendTo), not under this host: the top-most dialog on screen is the one being submitted */
  private scope(): ParentNode {
    const shown = [...document.querySelectorAll<HTMLElement>('.p-dialog')].filter(
      (dialog) => dialog.getClientRects().length > 0,
    );
    return shown.at(-1) ?? document;
  }

  onVisibleChange(next: boolean): void {
    if (!next) {
      this.dismissed.emit();
    }
    this.visible.set(next);
  }

  close(): void {
    this.onVisibleChange(false);
    this.closed.emit();
  }

  cancel(): void {
    this.close();
  }

  // ── W6 (round 6): unsaved input is not discarded unasked ────────────────────────────────────

  private readonly unsaved = inject(UnsavedChangesService);
  /** what tells this dialog's fields from any other form on the page */
  private readonly holder = Symbol('dialog');
  /** whether the dialog was on screen at the effect's last run */
  private wasVisible = false;

  constructor() {
    // A field typed in registers the dialog among the unsaved forms (the route guard and
    // beforeunload). A dialog that opens again starts clean: what was discarded is not unsaved.
    effect((onCleanup) => {
      const shown = this.visible();
      if (shown && !this.wasVisible) {
        for (const control of this.controls()) {
          control.control?.markAsPristine();
        }
      }
      this.wasVisible = shown;
      const subscriptions = this.controls().map((control) => {
        const events = control.control?.events;
        if (events === undefined) {
          return null;
        }
        return events.subscribe(() => {
          this.sync();
        });
      });
      this.sync();
      onCleanup(() => {
        for (const subscription of subscriptions) {
          subscription?.unsubscribe();
        }
      });
    });
    // the whole-screen form holds the page behind it still (the pattern's `zad-blocked`)
    effect(() => {
      document.body.classList.toggle('zad-blocked', this.visible() && this.size() === 'fullscreen');
    });
    inject(DestroyRef).onDestroy(() => {
      this.unsaved.set(this.holder, false);
      document.body.classList.remove('zad-blocked');
    });
  }

  private hasTypedInput(): boolean {
    return this.controls().some((control) => control.dirty);
  }

  private sync(): void {
    this.unsaved.set(this.holder, this.visible() && this.hasTypedInput());
  }

  /** Escape and a click on the mask close the dialog — after asking, when something was typed in */
  @HostListener('document:keydown.escape')
  onEscape(): void {
    // an open dropdown or menu takes the Escape itself
    if (
      document.querySelector('.p-select-overlay, .p-datepicker-panel, .p-menu-overlay, .p-multiselect-overlay') !== null
    ) {
      return;
    }
    this.tryClose();
  }

  @HostListener('document:click', ['$event'])
  onMaskClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.classList.contains('p-dialog-mask')) {
      this.tryClose();
    }
  }

  private tryClose(): void {
    if (!this.visible() || this.sending()) {
      return;
    }
    if (this.hasTypedInput()) {
      // native confirm — the same question the route guard asks
      // eslint-disable-next-line no-alert
      if (!window.confirm(this.translate.instant('common.unsaved_changes'))) {
        return;
      }
    }
    this.close();
  }
}
