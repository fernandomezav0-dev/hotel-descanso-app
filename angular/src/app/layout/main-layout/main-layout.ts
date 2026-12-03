import { Component, DestroyRef, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationStart,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import {
  LucideBuilding2,
  LucideCalendarCheck,
  LucideDoorOpen,
  LucideGauge,
  LucideHome,
  LucideInfo,
  LucideLayoutDashboard,
  LucideLogIn,
  LucideLogOut,
  LucideMenu,
  LucideMoon,
  LucideShieldCheck,
  LucideSun,
  LucideUser,
  LucideUsers,
  LucideX,
} from '@lucide/angular';
import { PageSkeleton } from '../../components/skeletons/page-skeleton';
import { AuthService } from '../../services/auth.service';
import { HotelStore } from '../../services/hotel-store.service';
import { ThemeService } from '../../services/theme.service';

@Component({
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    PageSkeleton,
    LucideBuilding2,
    LucideCalendarCheck,
    LucideDoorOpen,
    LucideGauge,
    LucideHome,
    LucideInfo,
    LucideLayoutDashboard,
    LucideLogIn,
    LucideLogOut,
    LucideMenu,
    LucideMoon,
    LucideShieldCheck,
    LucideSun,
    LucideUser,
    LucideUsers,
    LucideX,
  ],
  selector: 'app-main-layout',
  styleUrl: './main-layout.css',
  templateUrl: './main-layout.html',
})
export class MainLayout implements OnInit, OnDestroy {
  readonly menuOpen = signal(false);
  readonly routeLoading = signal(false);
  readonly loggingOut = signal(false);

  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  private readonly store = inject(HotelStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly year = new Date().getFullYear();

  constructor() {
    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(event => {
      if (event instanceof NavigationStart) {
        this.routeLoading.set(true);
        this.menuOpen.set(false);
      } else if (
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError
      ) {
        this.routeLoading.set(false);
      }
    });
  }

  ngOnInit(): void {
    this.auth.setLayoutMounted(true);
    void this.auth.ensureHydrated();
  }

  ngOnDestroy(): void {
    this.auth.setLayoutMounted(false);
  }

  toggleTheme(): void {
    this.theme.toggle();
  }

  async logout(): Promise<void> {
    if (this.loggingOut()) return;
    this.loggingOut.set(true);
    this.menuOpen.set(false);
    try {
      try {
        await this.auth.logout();
      } catch {
        /* Always clear private state and redirect even if logout fails */
      }
      this.store.clearPrivateState();
      await this.router.navigate(['/'], { replaceUrl: true });
    } finally {
      this.loggingOut.set(false);
    }
  }
}
