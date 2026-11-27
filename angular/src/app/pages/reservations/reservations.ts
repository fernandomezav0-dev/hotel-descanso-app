import { Component, computed, HostListener, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  LucideAlertTriangle,
  LucideBan,
  LucideCalendarCheck,
  LucideCheckCircle2,
  LucidePencil,
  LucidePlus,
  LucideRotateCcw,
  LucideSearch,
  LucideX,
} from '@lucide/angular';
import { TableSkeleton } from '../../components/skeletons/table-skeleton';
import { formatMoney, HotelStore, Reservation } from '../../services/hotel-store.service';
import {
  addDaysUtc,
  formatDateDisplay,
  nightsBetween,
  todayUtc,
} from '../../utils/booking-helpers';

@Component({
  imports: [
    ReactiveFormsModule,
    TableSkeleton,
    LucideAlertTriangle,
    LucideBan,
    LucideCalendarCheck,
    LucideCheckCircle2,
    LucidePencil,
    LucidePlus,
    LucideRotateCcw,
    LucideSearch,
    LucideX,
  ],
  selector: 'app-reservations',
  styleUrl: './reservations.css',
  templateUrl: './reservations.html',
})
export class Reservations implements OnInit {
  private readonly store = inject(HotelStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  readonly today = todayUtc();
  readonly statuses = ['Pendiente', 'Confirmada', 'En curso', 'Completada', 'Anulada'] as const;

  readonly guestFilter = signal('');
  readonly statusFilter = signal('');
  readonly typeFilter = signal('');
  readonly modal = signal<'new' | 'edit' | 'cancel' | null>(null);
  readonly notice = signal<{ type: 'success' | 'error'; text: string }>({ type: 'success', text: '' });
  readonly modalError = signal('');
  readonly selectedId = signal<number | null>(null);
  readonly saving = signal(false);
  readonly initialLoading = signal(true);

  readonly rooms = this.store.adminRooms;
  readonly guests = this.store.guests;
  readonly reservations = this.store.reservations;

  readonly filtered = computed(() => {
    const query = this.guestFilter().trim().toLowerCase();
    return this.reservations().filter(item => {
      const guestLabel = (item.guestName || item.guest || '').toLowerCase();
      const roomLabel = (item.roomNumber || item.room || '').toLowerCase();
      return (
        (!query || guestLabel.includes(query) || roomLabel.includes(query)) &&
        (!this.statusFilter() || item.status === this.statusFilter()) &&
        (!this.typeFilter() || item.type === this.typeFilter())
      );
    });
  });

  readonly form = this.fb.nonNullable.group({
    guestId: [0, Validators.min(1)],
    roomId: [0, Validators.min(1)],
    status: ['Confirmada', Validators.required],
    entry: ['', Validators.required],
    exit: ['', Validators.required],
    observations: [''],
  });

  readonly cancelForm = this.fb.nonNullable.group({ reason: [''] });

  async ngOnInit(): Promise<void> {
    const params = this.route.snapshot.queryParamMap;
    const status = params.get('status');
    if (status) this.statusFilter.set(status);

    this.initialLoading.set(true);
    try {
      await Promise.all([
        this.store.loadAdminReservations(),
        this.store.loadAdminRooms(),
        this.store.loadAdminGuests(),
      ]);
    } catch (err) {
      this.notice.set({
        type: 'error',
        text: (err as Error).message || 'No se pudieron cargar las reservas.',
      });
    } finally {
      this.initialLoading.set(false);
    }

    if (params.get('new') === '1') {
      const roomId = Number(params.get('roomId') || 0);
      const entry = params.get('entry') || '';
      const exit = params.get('exit') || (entry ? addDaysUtc(entry, 1) : '');
      const observations = params.get('observations') || '';
      this.selectedId.set(null);
      this.modalError.set('');
      this.form.reset({
        guestId: 0,
        roomId,
        status: 'Confirmada',
        entry,
        exit,
        observations,
      });
      this.modal.set('new');
      await this.router.navigate([], {
        relativeTo: this.route,
        queryParams: status ? { status } : {},
        replaceUrl: true,
      });
    }
  }

  money(value: number): string {
    return formatMoney(value);
  }

  formatDate(value: string): string {
    return formatDateDisplay(value);
  }

  minExit(): string {
    const entry = this.form.controls.entry.value;
    return addDaysUtc(entry || this.today, 1);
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

  clearFilters(): void {
    this.guestFilter.set('');
    this.statusFilter.set('');
    this.typeFilter.set('');
  }

  clearNotice(): void {
    this.notice.set({ type: 'success', text: '' });
  }

  openNew(): void {
    this.selectedId.set(null);
    this.modalError.set('');
    this.form.reset({
      guestId: 0,
      roomId: 0,
      status: 'Confirmada',
      entry: '',
      exit: '',
      observations: '',
    });
    this.modal.set('new');
  }

  openEdit(item: Reservation): void {
    this.selectedId.set(item.id);
    this.modalError.set('');
    this.form.setValue({
      guestId: Number(item.guestId || 0),
      roomId: Number(item.roomId || 0),
      status: item.status || 'Pendiente',
      entry: item.entry,
      exit: item.exit,
      observations: item.observations || '',
    });
    this.modal.set('edit');
  }

  openCancel(item: Reservation): void {
    this.selectedId.set(item.id);
    this.modalError.set('');
    this.cancelForm.reset({ reason: '' });
    this.modal.set('cancel');
  }

  close(): void {
    this.modal.set(null);
    this.modalError.set('');
  }

  nights(): number {
    const { entry, exit } = this.form.getRawValue();
    return nightsBetween(entry, exit);
  }

  total(): number {
    const roomId = Number(this.form.controls.roomId.value);
    const price = this.rooms().find(room => room.id === roomId)?.price ?? 0;
    return this.nights() * Number(price);
  }

  roomOptions() {
    const selectedRoomId = Number(this.form.controls.roomId.value);
    return this.rooms().filter(
      room => room.status !== 'Mantenimiento' || room.id === selectedRoomId,
    );
  }

  async save(): Promise<void> {
    this.form.markAllAsTouched();
    this.modalError.set('');
    const value = this.form.getRawValue();
    const guestId = Number(value.guestId);
    const roomId = Number(value.roomId);

    if (this.form.invalid || guestId < 1 || roomId < 1 || this.nights() < 1 || this.saving()) {
      return;
    }

    if (this.modal() === 'new' && value.entry < this.today) {
      this.modalError.set('La fecha de entrada no puede estar en el pasado.');
      return;
    }

    this.saving.set(true);
    try {
      const msg = await this.store.saveReservation({
        id: this.selectedId() ?? undefined,
        guestId,
        roomId,
        entry: value.entry,
        exit: value.exit,
        status: value.status || 'Confirmada',
        observations: value.observations.trim(),
      });
      this.notice.set({ type: 'success', text: msg });
      this.close();
    } catch (err) {
      const errorMsg = (err as Error).message || 'No se pudo guardar la reserva.';
      this.modalError.set(errorMsg);
      this.notice.set({ type: 'error', text: errorMsg });
    } finally {
      this.saving.set(false);
    }
  }

  async cancelReservation(): Promise<void> {
    const id = this.selectedId();
    if (!id || this.saving()) return;
    this.saving.set(true);
    this.modalError.set('');
    try {
      const reason = this.cancelForm.getRawValue().reason || '';
      const msg = await this.store.cancelReservation(id, reason);
      this.notice.set({ type: 'success', text: msg });
      this.close();
    } catch (err) {
      const errorMsg = (err as Error).message || 'No se pudo anular la reserva.';
      this.modalError.set(errorMsg);
      this.notice.set({ type: 'error', text: errorMsg });
    } finally {
      this.saving.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.close();
  }
}
