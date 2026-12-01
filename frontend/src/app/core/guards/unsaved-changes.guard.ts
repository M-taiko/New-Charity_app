import type { ActivatedRouteSnapshot, CanDeactivateFn, RouterStateSnapshot } from '@angular/router';
import { Injectable, inject, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

/**
 * UX-6.4 / W6 (round 6): every form that holds unsaved input is registered here — one place for the
 * route guard below and for the browser's own "leave site?" on a reload or a closed tab. Before, six
 * pages each answered the guard from their own `hasUnsavedChanges()`, eight form pages had no answer
 * at all, and nothing registered `beforeunload`, so a reload never warned.
 *
 * Forms register through `UnsavedChangesDirective` (`form[appUnsavedChanges]`) and
 * `FormDialogComponent` (a dialog whose fields were typed in).
 */
@Injectable({ providedIn: 'root' })
export class UnsavedChangesService {
  /** what tells one form from another */
  private readonly holders = new Set<symbol>();

  /** at least one form holds unsaved input */
  readonly hasUnsaved = signal(false);

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', (event: BeforeUnloadEvent) => {
        if (this.holders.size > 0) {
          event.preventDefault();
          // Chromium shows its own prompt only when the return value is set as well
          event.returnValue = '';
        }
      });
    }
  }

  /** register or clear one form's unsaved input */
  set(holder: symbol, unsaved: boolean): void {
    if (unsaved) {
      this.holders.add(holder);
    } else {
      this.holders.delete(holder);
    }
    this.hasUnsaved.set(this.holders.size > 0);
  }
}

/**
 * UX-6.4 / W6: one deactivation guard for every form route — asks before the user leaves a page
 * whose form holds unsaved input. A navigation that stays on the page (only its query changes —
 * a list's page, a filter) is no leaving.
 */
export const unsavedChangesGuard: CanDeactivateFn<unknown> = (_component, _currentRoute, currentState, nextState) => {
  if (!inject(UnsavedChangesService).hasUnsaved()) {
    return true;
  }
  const samePage = (currentState?.url ?? '').split('?')[0] === (nextState?.url ?? '').split('?')[0];
  if (samePage) {
    return true;
  }
  const translate = inject(TranslateService);
  // native confirm — the Angular dialog needs a component ref we don't have here
  // eslint-disable-next-line no-alert
  return window.confirm(translate.instant('common.unsaved_changes'));
};
