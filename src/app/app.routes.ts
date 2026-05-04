import { Routes } from '@angular/router';
import { authGuard } from './services/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
  },
  {
    path: 'signup',
    loadComponent: () => import('./pages/signup/signup').then((m) => m.Signup),
  },
  {
    path: '',
    pathMatch: 'full',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
  },
  {
    path: 'connections/:connectionId/workspaces',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/workspaces/workspaces').then((m) => m.WorkspacesPage),
  },
  {
    path: 'workspaces/:workspaceId',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/dashboard-view/dashboard-view').then((m) => m.DashboardView),
  },
  {
    // Legacy connection-scoped dashboard route (back-compat).
    path: 'dashboards/:connectionId',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/dashboard-view/dashboard-view').then((m) => m.DashboardView),
  },
  { path: '**', redirectTo: '' },
];
