import type { Routes } from '@angular/router';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { abilityGuard } from '@core/permissions/permissions';

export const TREASURY_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./pages/list/list.component').then((m) => m.TreasuryListPage) },
  { canActivate: [abilityGuard], data: { ability: 'may_manage_treasury' }, canDeactivate: [unsavedChangesGuard], path: 'new', loadComponent: () => import('./pages/new/new.component').then((m) => m.TreasuryFormPage) },
  { canActivate: [abilityGuard], data: { ability: 'may_manage_treasury' }, canDeactivate: [unsavedChangesGuard], path: 'transfer', loadComponent: () => import('./pages/transfer/transfer.component').then((m) => m.TreasuryTransferPage) },
  { canActivate: [abilityGuard], data: { ability: 'may_manage_treasury' }, canDeactivate: [unsavedChangesGuard], path: ':id/edit', loadComponent: () => import('./pages/edit/edit.component').then((m) => m.TreasuryFormPage) },
  { path: ':id', loadComponent: () => import('./pages/detail/detail.component').then((m) => m.TreasuryDetailPage) },
];
