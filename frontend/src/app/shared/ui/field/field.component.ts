import { ChangeDetectionStrategy, Component, computed, contentChildren, effect, inject, input, signal } from '@angular/core';
import { NgControl } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { validationMessage } from '@shared/lib/validation';

/**
 * The one field wrapper (T4-23): label + required marker + control + hint +
 * error, with for/id wiring and aria-describedby on the error. Pages project
 * the control itself and pass the server 422 message via `error` (resolved
 * text, not a key). The hint renders BELOW the control so every input in a
 * grid row aligns at the same height regardless of whether its field has a
 * hint.
 *
 * W5 (round 6): the field also speaks for the control it holds — when that
 * control is invalid and touched, the first of its own validation errors is
 * shown in the same block (the server's message wins while there is one).
 * Before, the block was fed from the server only, so an invalid form said
 * nothing and a submit that could not go through looked like a dead button.
 */
@Component({
  selector: 'app-field',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    <div class="field" [class.field--invalid]="shownError() !== null">
      @if (label() !== '') {
        <label class="field__label" [attr.for]="controlId() || null" [attr.id]="labelId() || null">
          {{ label() | translate }}
          @if (required()) {
            <span class="field__required" aria-hidden="true">*</span>
            <span class="u-visually-hidden">({{ 'common.required_field' | translate }})</span>
          }
        </label>
      }
      <ng-content />
      @if (hint() !== '') {
        <p class="field__hint" [attr.id]="describedId()">
          {{ hint() | translate }}
        </p>
      }
      @if (shownError(); as message) {
        <p class="field__error" role="alert" [attr.id]="errorId()">
          <svg width="14" height="14" aria-hidden="true">
            <use href="assets/icons/sprite.svg#tabler-alert-triangle" />
          </svg>
          <span>{{ message }}</span>
        </p>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldComponent {
  /** i18n key */
  label = input('');
  /** the projected control's id — wires label/for and aria-describedby */
  controlId = input('');
  required = input(false);
  /** i18n key */
  hint = input('');
  /** resolved error text for this field (server validation message), or null */
  error = input<string | null>(null);

  private translate = inject(TranslateService);

  /** the control the page projects into the field (an input with ngModel, a p-select…) */
  private readonly controls = contentChildren(NgControl, { descendants: true });
  /** bumped for every event of that control — `touched` is not a signal */
  private readonly controlEvents = signal(0);

  constructor() {
    effect((onCleanup) => {
      const control = this.controls()[0];
      const model = control?.control;
      if (control === undefined || model === null) {
        return;
      }
      // the control's own event stream (value, status, touched, pristine): `touched` itself is no signal
      const subscription = model.events.subscribe(() => {
        this.controlEvents.update((count) => count + 1);
      });
      onCleanup(() => {
        subscription.unsubscribe();
      });
    });
  }

  /** the control's own first message: a touched control with an error; '' otherwise */
  readonly clientError = computed(() => {
    void this.controlEvents();
    const control = this.controls()[0];
    if (control === undefined || control.valid || !control.touched) {
      return '';
    }
    return validationMessage(control.errors, this.translate);
  });

  /** what the block shows: the server's message, else the control's own */
  readonly shownError = computed<string | null>(() => this.error() ?? (this.clientError() === '' ? null : this.clientError()));

  /** the label's id — what a PrimeNG control is named by (its focus element is no `<input for>`) */
  labelId = (): string => (this.controlId() ? `${this.controlId()}-label` : '');
  errorId = (): string => (this.controlId() ? `${this.controlId()}-error` : '');
  describedId = (): string => (this.controlId() ? `${this.controlId()}-hint` : '');
}
