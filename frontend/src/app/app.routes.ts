import type { Route, Routes } from '@angular/router';
import { authGuard, guestGuard } from '@core/auth/auth.guard';

/**
 * The shell (the Zad UI pattern's top bar, sidebar and workspace) is the root
 * component's own and wraps the outlet for every route; `data.shellless` marks
 * the pages that stand without its chrome.
 */
export const SHELLLESS: Route = { data: { shellless: true } };

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    ...SHELLLESS,
    loadChildren: () => import('@features/auth/auth.routes').then((m) => m.AUTH_ROUTES),
  },
  {
    path: '',
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadChildren: () => import('@features/dashboard/dashboard.routes').then((m) => m.DASHBOARD_ROUTES),
      },
      {
        path: 'treasury',
        loadChildren: () => import('@features/treasury/treasury.routes').then((m) => m.TREASURY_ROUTES),
      },
      {
        path: 'custodies',
        loadChildren: () => import('@features/custodies/custodies.routes').then((m) => m.CUSTODIES_ROUTES),
      },
      {
        path: 'transfers',
        loadChildren: () => import('@features/transfers/transfers.routes').then((m) => m.TRANSFERS_ROUTES),
      },
      {
        path: 'expenses',
        loadChildren: () => import('@features/expenses/expenses.routes').then((m) => m.EXPENSES_ROUTES),
      },
      {
        path: 'directions',
        loadChildren: () => import('@features/directions/directions.routes').then((m) => m.DIRECTIONS_ROUTES),
      },
      {
        path: 'reports',
        loadChildren: () => import('@features/reports/reports.routes').then((m) => m.REPORTS_ROUTES),
      },
      {
        path: 'social-cases',
        loadChildren: () => import('@features/social-cases/social-cases.routes').then((m) => m.CASES_ROUTES),
      },
      // B-10: /cases and /social-cases were duplicate route trees —
      // /social-cases is canonical; the old prefix redirects with its children
      { path: 'cases', redirectTo: 'social-cases' },
      { path: 'hr', loadChildren: () => import('@features/hr/hr.routes').then((m) => m.HR_ROUTES) },
      {
        path: 'procurement',
        loadChildren: () => import('@features/procurement/procurement.routes').then((m) => m.PROCUREMENT_ROUTES),
      },
      { path: 'tasks', loadChildren: () => import('@features/tasks/tasks.routes').then((m) => m.TASKS_ROUTES) },
      { path: 'chat', loadChildren: () => import('@features/chat/chat.routes').then((m) => m.CHAT_ROUTES) },
      {
        path: 'notifications',
        loadChildren: () => import('@features/notifications/notifications.routes').then((m) => m.NOTIFICATIONS_ROUTES),
      },
      {
        path: 'broadcasts',
        loadChildren: () => import('@features/broadcasts/broadcasts.routes').then((m) => m.BROADCASTS_ROUTES),
      },
      {
        path: 'activity',
        loadChildren: () => import('@features/activity/activity.routes').then((m) => m.ACTIVITY_ROUTES),
      },
      { path: 'users', loadChildren: () => import('@features/users/users.routes').then((m) => m.USERS_ROUTES) },
      {
        path: 'settings',
        loadChildren: () => import('@features/settings/settings.routes').then((m) => m.SETTINGS_ROUTES),
      },
      {
        path: 'profile',
        loadChildren: () => import('@features/profile/profile.routes').then((m) => m.PROFILE_ROUTES),
      },
    ],
  },
  // Error pages (plan 20)
  {
    path: 'forbidden',
    ...SHELLLESS,
    loadComponent: () => import('@features/errors/error-pages').then((m) => m.ForbiddenComponent),
  },
  {
    path: 'not-found',
    ...SHELLLESS,
    loadComponent: () => import('@features/errors/error-pages').then((m) => m.NotFoundComponent),
  },
  { path: '**', redirectTo: 'not-found' },
];
