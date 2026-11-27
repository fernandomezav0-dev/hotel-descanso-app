import { Component, HostListener, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  LucideAlertTriangle,
  LucideBan,
  LucideBedDouble,
  LucideCalendarCheck,
  LucideCheckCircle2,
  LucideX,
} from '@lucide/angular';
import { TableSkeleton } from '../../components/skeletons/table-skeleton';
import { formatMoney, HotelStore, Reservation } from '../../services/hotel-store.service';
import { NoticeService } from '../../services/notice.service';
import { formatDateDisplay } from '../../utils/booking-helpers';

@Component({
  imports: [
    RouterLink,
    ReactiveFormsModule,
    TableSkeleton,
    LucideAlertTriangle,
    LucideBan,
    LucideBedDouble,
    LucideCalendarCheck,
    LucideCheckCircle2,
    LucideX,
  ],
  selector: 'app-my-reservations',
  styleUrl: './my-reservations.css',
  templateUrl: './my-reservations.html',
})
export class MyReservations implements OnInit {
  readonly store = inject(HotelStore);
  private readonly noticeService = inject(NoticeService);
  private readonly fb = inject(FormBuilder);

  readonly reservations = this.store.myReservations;
  readonly loading = this.store.myReservationsLoading;
  readonly notice = signal<{ type: 'success' | 'error'; text: string }>({ type: 'success', text: '' });
  readonly cancelTarget = signal<Reservation | null>(null);
  readonly saving = signal(false);

  readonly cancelForm = this.fb.nonNullable.group({
    reason: ['Solicitud del huésped'],
  });

  async ngOnInit(): Promise<void> {
    const flash = this.noticeService.consume();
    if (flash) {
      this.notice.set(flash);
    }
    try {
      await this.store.loadMyReservations();
    } catch (err) {
      this.notice.set({
        type: 'error',
        text: (err as Error).message || 'No se pudieron cargar tus reservas.',
      });
    }
  }

  money(value: number): string {
    return formatMoney(value);
  }

  formatDate(value: string): string {
    return formatDateDisplay(value);
  }

  statusBadgeClass(status: string): string {
    switch (status) {
      case 'Confirmada':
        return 'badge badge-success';
      case 'En curso':
        return 'badge badge-info';
      case 'Pendiente':
        return 'badge badge-warning';
      case 'Anulada':
        return 'badge badge-danger';
      case 'Completada':
      default:
        return 'badge badge-neutral';
    }
  }

  canCancel(item: Reservation): boolean {
    return item.status !== 'Anulada' && item.status !== 'Completada';
  }

  openCancel(item: Reservation): void {
    this.cancelTarget.set(item);
    this.cancelForm.reset({ reason: 'Solicitud del huésped' });
  }

  closeCancel(): void {
    this.cancelTarget.set(null);
  }

  clearNotice(): void {
    this.notice.set({ type: 'success', text: '' });
  }

  async confirmCancel(): Promise<void> {
    const target = this.cancelTarget();
    if (!target || this.saving()) return;
    this.saving.set(true);
    try {
      const reason = this.cancelForm.getRawValue().reason || '';
      const result = await this.store.cancelMyReservation(target.id, reason);
      this.notice.set({ type: 'success', text: result.message });
      this.closeCancel();
    } catch (err) {
      this.notice.set({
        type: 'error',
        text: (err as Error).message || 'No se pudo anular la reserva.',
      });
    } finally {
      this.saving.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeCancel();
  }
}
