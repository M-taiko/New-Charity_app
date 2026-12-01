import { Directive, input } from '@angular/core';
import { NG_VALIDATORS, type AbstractControl, type ValidationErrors, type Validator } from '@angular/forms';

/**
 * W5 (round 6): «confirm password» says so under itself when it differs from the password.
 * Put on the control that must match, with the name of the control it must match:
 *
 *   <input type="password" name="confirm" [(ngModel)]="confirm" appMatches="new" />
 *
 * The error key is `passwordMatch`; its message is `validation.password_match`. The check runs
 * when THIS control changes — a page re-validates it when the other one does.
 */
@Directive({
  selector: 'input[appMatches][ngModel]',
  providers: [{ provide: NG_VALIDATORS, useExisting: MatchesDirective, multi: true }],
})
export class MatchesDirective implements Validator {
  /** the name of the control in the same form this one must equal */
  appMatches = input.required<string>();

  validate(control: AbstractControl): ValidationErrors | null {
    const other = control.parent?.get(this.appMatches());
    return other !== null && other !== undefined && other.value !== control.value ? { passwordMatch: true } : null;
  }
}
