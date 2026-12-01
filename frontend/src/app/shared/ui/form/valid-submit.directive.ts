import { Directive, ElementRef, contentChildren, inject } from '@angular/core';
import { NgControl, NgForm } from '@angular/forms';
import { TranslateService } from '@ngx-translate/core';
import { ToastService } from '@core/errors/toast.service';

/**
 * What can take the focus inside an invalid control. A native input carries
 * `.ng-invalid` itself; a PrimeNG control carries it on its host, and the thing
 * that takes the focus is inside — an input, or the combobox a p-select is.
 */
const FOCUSABLE = 'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled]), [role="combobox"], [tabindex]:not([tabindex="-1"])';

/**
 * W5 (round 6): the focus goes to the first focusable thing of the first
 * invalid control in reading order. Hidden ones are skipped. Returns whether
 * anything took the focus.
 */
export function focusFirstInvalid(scope: ParentNode): boolean {
  for (const invalid of scope.querySelectorAll<HTMLElement>('.ng-invalid:not(form)')) {
    if (invalid.getClientRects().length === 0) {
      continue;
    }
    const target = invalid.matches(FOCUSABLE) ? invalid : invalid.querySelector<HTMLElement>(FOCUSABLE);
    if (target !== null) {
      target.focus();
      return true;
    }
  }
  return false;
}

/**
 * W5 (round 6): what an invalid form says when its submit is tried — every
 * control is marked touched (their fields paint their message), the first
 * invalid control is focused and ONE toast names the problem. Returns false
 * when something is invalid; true when the form may be submitted.
 */
export function announceInvalid(controls: readonly NgControl[], scope: ParentNode, toast: ToastService, translate: TranslateService): boolean {
  if (!controls.some((control) => control.invalid)) {
    return true;
  }
  for (const control of controls) {
    control.control?.markAsTouched();
  }
  focusFirstInvalid(scope);
  toast.error(translate.instant('validation.fix_errors'));
  return false;
}

/**
 * D-09/P-10 (R2): forms never submit silently and their button never looks
 * dead. Attach to the <form> (`#f="ngForm" appValidSubmit #vs="appValidSubmit"`)
 * and guard the handler in the template:
 *
 *   <form (ngSubmit)="vs.validate() && save()" #f="ngForm" appValidSubmit #vs="appValidSubmit">
 *
 * `validate()` returns true when the form may submit; otherwise it says what
 * is wrong (see `announceInvalid`). The submit button then only disables while
 * the request is in flight — not up front.
 */
@Directive({
  selector: '[appValidSubmit]',
  exportAs: 'appValidSubmit',
})
export class ValidSubmitDirective {
  private readonly host = inject<ElementRef<HTMLFormElement>>(ElementRef);
  private readonly controls = contentChildren(NgControl, { descendants: true });
  private readonly toast = inject(ToastService);
  private readonly translate = inject(TranslateService);

  constructor() {
    // NgForm is what makes the controls of this <form> one form: required here, so the directive is
    // only ever placed on a form that has it — it is not read
    inject(NgForm);
  }

  validate(): boolean {
    return announceInvalid(this.controls(), this.host.nativeElement, this.toast, this.translate);
  }
}
