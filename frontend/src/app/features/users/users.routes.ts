import type { Routes } from '@angular/router';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { abilityGuard } from '@core/permissions/permissions';

export const USERS_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./pages/list/list.component').then((m) => m.UserListPage) },
  { canActivate: [abilityGuard], data: { ability: 'may_manage_users' }, canDeactivate: [unsavedChangesGuard], path: 'new', loadComponent: () => import('./pages/new/new.component').then((m) => m.UserFormPage) },
  { canActivate: [abilityGuard], data: { ability: 'may_manage_users' }, canDeactivate: [unsavedChangesGuard], path: ':id/edit', loadComponent: () => import('./pages/edit/edit.component').then((m) => m.UserFormPage) },
  { path: ':id', loadComponent: () => import('./pages/detail/detail.component').then((m) => m.UserDetailPage) },
];
