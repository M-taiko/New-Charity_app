import type { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, finalize, retry, tap, throwError, timeout, timer } from 'rxjs';
import { APP_CONFIG } from '@core/config/app-config';
import { ToastService } from '@core/errors/toast.service';
import { isSafeToRepeat } from '@core/http/single-flight';
import { offline, trackRequestEnd, trackRequestStart } from '@core/http/progress-state';
import { AuthService } from '@core/auth/auth.service';

/** Prefixes every request with the /api/v1 base (absolute URLs untouched). */
export const apiUrlInterceptor: HttpInterceptorFn = (req, next) => {
  const url = req.url;
  // assets (./assets/..., assets/..., /assets/...) and absolute URLs pass through
  const isAsset = url.startsWith('.') || url.startsWith('assets/') || url.startsWith('/assets');
  const isAbsolute = /^https?:\/\//.test(url);
  const isApiPrefixed = url.startsWith('/api');
  if (isAsset || isAbsolute || isApiPrefixed) {
    return next(req);
  }
  // everything else is an API call: prefix with /api/v1 keeping one slash
  const path = url.replace(/^\/+/, '');
  return next(req.clone({ url: `${APP_CONFIG.apiBase}/${path}`, withCredentials: true }));
};

const RETRY_DELAY_MS = 250;

/**
 * Central error handling (plan 18): 401 → login and back, 403 → forbidden page,
 * 404 → not-found, 419 → one retry after refresh, 5xx/network → toast + offline flag.
 * 422 field errors pass through to the calling form untouched.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const toast = inject(ToastService);
  // W7 (round 6): read here, in the interceptor's own injection context — a 401 signs the user out
  const auth = inject(AuthService);

  return next(req).pipe(
    timeout(60_000),
    // N-06: only a request the server may safely receive twice is sent again on
    // its own. A write that timed out or failed may already have been processed —
    // repeating it is the double submit every page now guards against.
    retry({
      count: 1,
      delay: (error: unknown) => (isSafeToRepeat(req.method) ? timer(RETRY_DELAY_MS) : throwError(() => error)),
    }),
    catchError((err: HttpErrorResponse) => {
      // 419: CSRF expired — the cookie refreshes on this failed call, retry once.
      if (err.status === 419 && !req.headers.get('X-Retry-After-419')) {
        return next(req.clone({ headers: req.headers.set('X-Retry-After-419', '1') }));
      }
      if (err.status === 401 && !req.url.includes('/auth/login')) {
        // W7 (round 6): the session is gone — nobody is signed in from here on
        auth.clearUser();
        if (req.url.includes('/me')) {
          // the guard owns this request: it sends to /login with the address the user was going to
          return throwError(() => err);
        }
        // where the user was going: read from the navigation that is running — on the first one
        // `router.url` is still `/` and the address became `?returnUrl=%2F`
        const navigation = router.currentNavigation();
        const target = navigation !== null ? router.serializeUrl(navigation.finalUrl ?? navigation.extractedUrl) : router.url;
        if (target !== '/login') {
          void router.navigate(['/login'], { queryParams: { returnUrl: target } });
        }
        return throwError(() => err);
      }
      if (err.status === 403) {
        void router.navigate(['/forbidden']);
        return throwError(() => err);
      }
      if (err.status === 404 && !req.url.includes('/api/')) {
        void router.navigate(['/not-found']);
        return throwError(() => err);
      }
      if (err.status === 0) {
        offline.set(true);
        toast.error('errors.network');
      } else if (err.status >= 500) {
        toast.error('errors.500');
      }
      return throwError(() => err);
    }),
  );
};

/**
 * Global progress line (UX-6.1): every API call bumps the pending count; the
 * topbar renders a slim 2px primary bar while any request is in flight.
 * A successful response also clears the offline flag (auto-dismiss on recovery).
 */
export const progressInterceptor: HttpInterceptorFn = (req, next) => {
  // only API calls move the bar — assets and translations load silently
  if (!req.url.includes('/api/')) {
    return next(req);
  }
  trackRequestStart();
  return next(req).pipe(
    tap({
      next: () => {
        if (offline()) {
          offline.set(false);
        }
      },
    }),
    finalize(() => {
      trackRequestEnd();
    }),
  );
};
