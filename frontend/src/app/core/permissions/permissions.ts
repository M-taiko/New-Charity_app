import { Directive, computed, inject, input } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { Router } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';

/** what a route demands of the signed-in user: `data: { ability }` (W9, round 6) */
export type Ability = string | readonly string[];

/**
 * W9 (round 6): an ATTRIBUTE directive now — on `app-action-button` or `p-button` — that takes a write
 * control off the page when the signed-in user lacks the ability (plan 16.2: the API remains the
 * authority; this only stops offering what the server would refuse). One key or several — with
 * several, any one is enough:
 *
 *   <app-action-button kind="create" … [appCan]="'may_create_custody'" />
 *   <p-button type="submit" … [appCan]="['may_spend', 'owns_custody']" />
 *
 * Before it was a structural directive (`*can`) that no page used; write controls were offered to
 * everyone and the server answered 403.
 */
@Directive({
  selector: '[appCan]',
  host: { '[style.display]': 'allowed() ? null : "none"' },
})
export class CanDirective {
  private readonly auth = inject(AuthService);

  /** the ability key(s) the control needs — one of the keys `/me` answers */
  readonly appCan = input.required<Ability>();

  readonly allowed = computed(() => {
    const wanted = this.appCan();
    return (typeof wanted === 'string' ? [wanted] : [...wanted]).some((ability) => this.auth.can(ability));
  });
}

/**
 * W9 (round 6): a route may say what it demands — `data: { ability: 'may_manage_treasury' }` or
 * several keys, any one of which is enough. Placed AFTER `authGuard` in `canActivate`, so `/me` has
 * answered. A user without the ability is sent to the forbidden page, not to a form that cannot save.
 */
export const abilityGuard: CanActivateFn = (route) => {
  const ability = route.data.ability;
  if (ability === undefined || ability === null) {
    return true;
  }
  if (typeof ability !== 'string' && !Array.isArray(ability)) {
    return true;
  }
  const auth = inject(AuthService);
  const keys: readonly string[] = typeof ability === 'string' ? [ability] : (ability as readonly unknown[]).filter((key): key is string => typeof key === 'string');
  if (keys.some((key) => auth.can(key))) {
    return true;
  }
  return inject(Router).createUrlTree(['/forbidden']);
};
