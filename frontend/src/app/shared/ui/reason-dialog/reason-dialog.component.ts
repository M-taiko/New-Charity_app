import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { DialogModule } from 'primeng/dialog';
import { DialogFocusRestoreDirective } from '@core/primeng/dialog-focus-restore.directive';
import { SharedModule } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { TextareaModule } from 'primeng/textarea';
import type { HttpErrorResponse } from '@angular/common/http';
import type { ApiErrorBody } from '@shared/models/api.models';
import { KeyValueListComponent, type KeyValueItem } from '@shared/ui/key-value-list/key-value-list.component';

/**
 * The shared reason/notes dialog (T3-02): every reject / cancel / resolve
 * action that the API requires a reason for goes through here — no action
 * ever sends hard-coded human text. The page receives the typed text via
 * `submit` and posts it under the field name its endpoint expects.
 *
 * N-06: `details` says what the decision is about, above the field.
 */
@Component({
  selector: 'app-reason-dialog',
  standalone: true,
  imports: [ SharedModule,TranslatePipe, DialogModule, DialogFocusRestoreDirective, ButtonModule, FormsModule, TextareaModule, KeyValueListComponent],
  template: `
    <p-dialog appendTo="body"
      appDialogFocusRestore
      [closeAriaLabel]="'common.close' | translate"
      [visible]="visible()"
      (visibleChange)="onVisibleChange($event)"
      [header]="header() | translate"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      styleClass="dialog"
      [breakpoints]="{ '576px': '100vw' }"
      [style]="{ width: 'min(480px, 94vw)' }"
      [closable]="!sending()"
      [dismissableMask]="!sending()"
      [closeOnEscape]="!sending()"
    >
      @if (details().length) {
        <div class="confirm-details">
          <app-key-value-list [items]="details()" />
        </div>
      }
      <div class="field">
        <label class="field__label" for="reason-dialog-input">{{ label() | translate }} @if (optional()) { <span class="u-muted">({{ 'common.optional' | translate }})</span> } @else { * }</label>
        <textarea
          id="reason-dialog-input"
          pTextarea
          rows="3"
          [(ngModel)]="reason"
          name="reason"
          [maxlength]="maxLength()"
          class="u-full"
          (keydown.control.enter)="confirm()"
        ></textarea>
        @if (invalid()) {
          <p class="field__error">{{ 'validation.reason_min' | translate: { min: minLength() } }}</p>
        }
      </div>
      @if (alert()) {
        <div class="dialog__alert" role="alert">
          <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
          <span>{{ alert() }}</span>
        </div>
      }
      <ng-template pTemplate="footer">
        <div class="u-flex u-gap-2 u-justify-end">
          <p-button [label]="'common.cancel' | translate" severity="secondary" [text]="true" [disabled]="sending()" (onClick)="onVisibleChange(false)" />
          <p-button [label]="submitLabel() | translate" [loading]="sending()" [disabled]="sending()" (onClick)="confirm()" />
        </div>
      </ng-template>
    </p-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReasonDialogComponent {
  header = input.required<string>();
  label = input('common.reason');
  submitLabel = input('common.confirm');
  /** set while the caller's request is in flight */
  sending = input(false);
  /** a failed request — its message is shown inside the dialog */
  error = input<HttpErrorResponse | null>(null);
  /** the server takes the decision without a reason */
  optional = input(false);
  minLength = input(3);
  maxLength = input(1000);
  /** what the decision is about (N-06) — the amount of a money movement first */
  details = input<readonly KeyValueItem[]>([]);

  submit = output<string>();
  /** fires on ANY hide (mask click, Esc, cancel button) — pages that need to react (T6-16) */
  dismissed = output();

  visible = signal(false);
  reason = signal('');
  private tried = signal(false);

  invalid = computed(() => !this.optional() && this.tried() && this.reason().trim().length < this.minLength());

  alert = computed(() => {
    const err = this.error();
    if (!err) {
      return null;
    }
    const body = err.error as ApiErrorBody | null;
    return body?.message ?? null;
  });

  open(): void {
    this.reason.set('');
    this.tried.set(false);
    this.visible.set(true);
  }

  done(): void {
    this.onVisibleChange(false);
  }

  onVisibleChange(next: boolean): void {
    if (!next) {
      this.dismissed.emit();
    }
    this.visible.set(next);
  }

  /** N-06: the footer button is disabled while sending — the Ctrl+Enter on the textarea is not, so the guard is here */
  confirm(): void {
    if (this.sending()) {
      return;
    }
    this.tried.set(true);
    const value = this.reason().trim();
    if (this.invalid()) {
      return;
    }
    this.submit.emit(value);
  }
}
