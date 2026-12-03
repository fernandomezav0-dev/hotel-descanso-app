import { Routes } from '@angular/router';
import { adminGuard, authGuard } from './guards/auth.guards';
import { MainLayout } from './layout/main-layout/main-layout';

export const routes: Routes = [
  {
    path: '',
    component: MainLayout,
    children: [
      {
        path: '',
        loadComponent: () => import('./pages/home/home').then(m => m.Home),
      },
      {
        path: 'rendimiento',
        canActivate: [adminGuard],
        loadComponent: () => import('./pages/rendimiento/rendimiento').then(m => m.Rendimiento),
      },
      {
        path: 'nosotros',
        loadComponent: () => import('./pages/about/about').then(m => m.About),
      },
      {
        path: 'ingresar',
        loadComponent: () => import('./pages/auth/auth').then(m => m.Auth),
      },
      {
        path: 'mis-reservas',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./pages/my-reservations/my-reservations').then(m => m.MyReservations),
      },
      {
        path: 'admin',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./pages/admin-dashboard/admin-dashboard').then(m => m.AdminDashboard),
      },
      {
        path: 'reservas',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./pages/reservations/reservations').then(m => m.Reservations),
      },
      {
        path: 'huespedes',
        canActivate: [adminGuard],
        loadComponent: () => import('./pages/guests/guests').then(m => m.Guests),
      },
      {
        path: 'habitaciones-admin',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./pages/rooms-admin/rooms-admin').then(m => m.RoomsAdmin),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
