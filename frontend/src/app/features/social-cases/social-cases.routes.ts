import type { Routes } from '@angular/router';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { abilityGuard } from '@core/permissions/permissions';

export const CASES_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./pages/list/list.component').then((m) => m.CaseListPage) },
  { canActivate: [abilityGuard], data: { ability: ['may_manage_social_cases', 'is_researcher'] }, canDeactivate: [unsavedChangesGuard], path: 'new', loadComponent: () => import('./pages/new/new.component').then((m) => m.CaseFormPage) },
  { path: 'mine', loadComponent: () => import('./pages/mine/mine.component').then((m) => m.MyCasesPage) },
  { canActivate: [abilityGuard], data: { ability: ['may_manage_social_cases', 'may_review_social_case'] }, canDeactivate: [unsavedChangesGuard], path: ':id/edit', loadComponent: () => import('./pages/edit/edit.component').then((m) => m.CaseFormPage) },
  { path: ':id', loadComponent: () => import('./pages/detail/detail.component').then((m) => m.CaseDetailPage) },
];
