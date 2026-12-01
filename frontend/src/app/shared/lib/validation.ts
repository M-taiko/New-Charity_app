import type { ValidationErrors } from '@angular/forms';
import type { TranslateService } from '@ngx-translate/core';

/**
 * A control's own message (W5, round 6): the first of its validation errors, in the app's language.
 * Before, the only errors ever painted under a field were the server's 422 answers — a form that was
 * invalid on the client returned nothing at all.
 */

/** the error key a validator sets → the i18n key of its message (`required` reuses the field's wording) */
const MESSAGE_KEYS: Readonly<Record<string, string>> = {
  required: 'common.required_field',
  minlength: 'validation.min_length',
  maxlength: 'validation.max_length',
  pattern: 'validation.pattern',
  email: 'validation.email',
  min: 'validation.min',
  max: 'validation.max',
  passwordMatch: 'validation.password_match',
};

/** '' when the control has no error */
export function validationMessage(errors: ValidationErrors | null, translate: TranslateService): string {
  if (errors === null) {
    return '';
  }
  const [key, details] = Object.entries(errors)[0] ?? [];
  if (key === undefined) {
    return '';
  }
  // a validator's own numbers ride along; the two length validators name theirs `requiredLength`
  const params: Record<string, unknown> = typeof details === 'object' && details !== null ? { ...(details as Record<string, unknown>) } : {};
  const requiredLength = params.requiredLength;
  if (typeof requiredLength === 'number') {
    if (key === 'minlength') {
      params.min = requiredLength;
    } else if (key === 'maxlength') {
      params.max = requiredLength;
    }
  }
  return translate.instant(MESSAGE_KEYS[key] ?? 'validation.invalid', params);
}
