import type { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/home').then((m) => m.Home), title: 'Spread Pulse by Spread Apps · See why your Node.js API is slow' },
  { path: 'learn', loadComponent: () => import('./pages/learn').then((m) => m.Learn), title: 'Learn Node.js in simple English · Spread Pulse' },
  { path: 'dashboard', loadComponent: () => import('./dashboard/dashboard').then((m) => m.Dashboard), title: 'Dashboard · Spread Pulse' },
  { path: '**', redirectTo: '' },
];
