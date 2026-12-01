import type { Routes } from '@angular/router';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { abilityGuard } from '@core/permissions/permissions';

export const EXPENSES_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./pages/list/list.component').then((m) => m.ExpenseListPage) },
  { canActivate: [abilityGuard], data: { ability: ['may_spend', 'owns_custody'] }, canDeactivate: [unsavedChangesGuard], path: 'new', loadComponent: () => import('./pages/new/new.component').then((m) => m.ExpenseFormPage) },
  { path: 'mine', loadComponent: () => import('./pages/mine/mine.component').then((m) => m.MyExpensesPage) },
  { path: 'edit-requests', loadComponent: () => import('./pages/edit-requests/edit-requests.component').then((m) => m.EditRequestsPage) },
  { path: 'edit-requests/:id', loadComponent: () => import('./pages/edit-request-detail/edit-request-detail.component').then((m) => m.EditRequestDetailPage) },
  { canActivate: [abilityGuard], data: { ability: ['may_spend', 'owns_custody'] }, canDeactivate: [unsavedChangesGuard], path: ':id/edit-request', loadComponent: () => import('./pages/edit-request/edit-request.component').then((m) => m.EditRequestFormPage) },
  { canActivate: [abilityGuard], data: { ability: ['may_spend', 'owns_custody'] }, canDeactivate: [unsavedChangesGuard], path: ':id/edit', loadComponent: () => import('./pages/edit/edit.component').then((m) => m.ExpenseFormPage) },
  { path: ':id', loadComponent: () => import('./pages/detail/detail.component').then((m) => m.ExpenseDetailPage) },
];
