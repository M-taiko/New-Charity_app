import type { Routes } from '@angular/router';
import { unsavedChangesGuard } from '@core/guards/unsaved-changes.guard';

export const PROFILE_ROUTES: Routes = [
  { canDeactivate: [unsavedChangesGuard], path: '', loadComponent: () => import('./pages/list/list.component').then((m) => m.ProfilePage) },
];
