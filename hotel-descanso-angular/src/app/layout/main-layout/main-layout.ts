import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  LucideBedDouble,
  LucideBuilding2,
  LucideCalendarCheck,
  LucideDoorOpen,
  LucideInfo,
  LucideLogIn,
  LucideLogOut,
  LucideMenu,
  LucideUsers,
  LucideX,
} from '@lucide/angular';
import { HotelStore } from '../../services/hotel-store.service';

@Component({
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    LucideBedDouble,
    LucideBuilding2,
    LucideCalendarCheck,
    LucideDoorOpen,
    LucideInfo,
    LucideLogIn,
    LucideLogOut,
    LucideMenu,
    LucideUsers,
    LucideX,
  ],
  selector: 'app-main-layout',
  styleUrl: './main-layout.css',
  templateUrl: './main-layout.html',
})
export class MainLayout {
  readonly menuOpen = signal(false);
  readonly store = inject(HotelStore);
  private readonly router = inject(Router);
  readonly year = new Date().getFullYear();

  goToRooms(event: Event) {
    event.preventDefault();
    this.menuOpen.set(false);
    if (this.router.url === '/' || this.router.url.startsWith('/#')) {
      document.getElementById('habitaciones')?.scrollIntoView({ behavior: 'smooth' });
    } else {
      this.router.navigate(['/'], { fragment: 'habitaciones' }).then(() => {
        setTimeout(() => document.getElementById('habitaciones')?.scrollIntoView({ behavior: 'smooth' }), 80);
      });
    }
  }

  openLogin() {
    this.menuOpen.set(false);
    if (this.store.authenticated()) {
      this.store.logout();
      this.router.navigate(['/']);
    } else {
      this.router.navigate(['/ingresar']);
    }
  }
}
