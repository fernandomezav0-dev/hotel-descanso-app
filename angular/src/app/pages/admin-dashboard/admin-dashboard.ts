import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideAlertTriangle,
  LucideArrowUpRight,
  LucideCalendarCheck,
  LucideDoorOpen,
  LucideLayoutDashboard,
  LucideUsers,
} from '@lucide/angular';
import { KpiRowSkeleton } from '../../components/skeletons/kpi-row-skeleton';
import { formatMoney, HotelStore } from '../../services/hotel-store.service';

@Component({
  imports: [
    RouterLink,
    KpiRowSkeleton,
    LucideAlertTriangle,
    LucideArrowUpRight,
    LucideCalendarCheck,
    LucideDoorOpen,
    LucideLayoutDashboard,
    LucideUsers,
  ],
  selector: 'app-admin-dashboard',
  styleUrl: './admin-dashboard.css',
  templateUrl: './admin-dashboard.html',
})
export class AdminDashboard implements OnInit {
  readonly store = inject(HotelStore);
  readonly metrics = this.store.adminMetrics;
  readonly loading = this.store.adminMetricsLoading;
  readonly error = signal('');

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.error.set('');
    try {
      await this.store.loadAdminMetrics();
    } catch (err) {
      this.error.set((err as Error).message || 'No se pudieron cargar las métricas.');
    }
  }

  money(value: number): string {
    return formatMoney(value);
  }
}
