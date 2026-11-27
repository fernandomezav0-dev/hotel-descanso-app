import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { HotelStore } from './services/hotel-store.service';

const receptionistGuard: CanActivateFn = (_route, state) => {
  const store = inject(HotelStore);
  return store.authenticated() || inject(Router).createUrlTree(['/ingresar'], { queryParams: { returnUrl: state.url } });
};

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./layout/main-layout/main-layout').then(m => m.MainLayout),
    children: [
      { path: '', loadComponent: () => import('./pages/home/home').then(m => m.Home) },
      { path: 'reservas', canActivate: [receptionistGuard], loadComponent: () => import('./pages/reservations/reservations').then(m => m.Reservations) },
      { path: 'huespedes', canActivate: [receptionistGuard], loadComponent: () => import('./pages/guests/guests').then(m => m.Guests) },
      { path: 'habitaciones-admin', canActivate: [receptionistGuard], loadComponent: () => import('./pages/rooms-admin/rooms-admin').then(m => m.RoomsAdmin) },
      { path: 'ingresar', loadComponent: () => import('./pages/login/login').then(m => m.Login) },
      { path: 'nosotros', loadComponent: () => import('./pages/about/about').then(m => m.About) },
    ],
  },
  { path: '**', redirectTo: '' },
];
