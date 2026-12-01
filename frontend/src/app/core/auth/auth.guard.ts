import { inject } from '@angular/core';
import type { CanActivateFn, UrlTree } from '@angular/router';
import { Router } from '@angular/router';
import { map, catchError, of } from 'rxjs';
import { AuthService } from './auth.service';

/**
 * Blocks the shell until /me resolves; expired sessions redirect to login (plan 18).
 * W7 (round 6): the redirect remembers where the user was going (`returnUrl`), read from the
 * navigation's target state — during the first navigation `router.url` is still `/`.
 */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isLoggedIn()) {
    return true;
  }
  return auth.loadMe().pipe(
    map(() => true),
    catchError(() => of(router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } }))),
  );
};

/**
 * A signed-in user has no business on the login page: sent to the dashboard.
 * W7 (round 6): also on a full page load, where /me has not been asked yet — the guard used to be
 * synchronous then and such a user stayed on the login page.
 */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.isLoggedIn()) {
    return router.createUrlTree(['/dashboard']);
  }
  if (auth.isLoaded()) {
    return true;
  }
  return auth.loadMe().pipe(
    map(() => router.createUrlTree(['/dashboard'])),
    catchError(() => of(true)),
  );
};
