import type { Routes } from '@angular/router';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';
import { abilityGuard } from '@core/permissions/permissions';

export const SETTINGS_ROUTES: Routes = [
  { canActivate: [abilityGuard], data: { ability: 'may_manage_settings' }, canDeactivate: [unsavedChangesGuard], path: '', loadComponent: () => import('./pages/list/list.component').then((m) => m.SettingsPage) },
];
