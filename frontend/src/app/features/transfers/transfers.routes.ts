import type { Routes } from '@angular/router';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { abilityGuard } from '@core/permissions/permissions';

export const TRANSFERS_ROUTES: Routes = [
  { path: '', loadComponent: () => import('./pages/list/list.component').then((m) => m.TransferListPage) },
  { canActivate: [abilityGuard], data: { ability: 'may_transfer_custody' }, canDeactivate: [unsavedChangesGuard], path: 'new', loadComponent: () => import('./pages/new/new.component').then((m) => m.TransferFormPage) },
  { path: ':id', loadComponent: () => import('./pages/detail/detail.component').then((m) => m.TransferDetailPage) },
];
