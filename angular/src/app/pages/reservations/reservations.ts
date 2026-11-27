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
import { formatMoney, HotelStore, Reservation } from '../../services/hotel-store.service';

@Component({
  imports: [
    ReactiveFormsModule,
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
  readonly guestFilter = signal('');
  readonly statusFilter = signal('');
  readonly typeFilter = signal('');
  readonly modal = signal<'new' | 'edit' | 'cancel' | null>(null);
  readonly notice = signal<{ type: 'success' | 'error'; text: string }>({ type: 'success', text: '' });
  readonly selectedId = signal<number | null>(null);
  readonly saving = signal(false);

  readonly rooms = this.store.rooms;
  readonly guests = computed(() => this.store.guests().map(guest => `${guest.name} ${guest.paternal}`));
  readonly reservations = this.store.reservations;
  readonly filtered = computed(() =>
    this.reservations().filter(
      item =>
        item.guest.toLowerCase().includes(this.guestFilter().toLowerCase()) &&
        (!this.statusFilter() || item.status === this.statusFilter()) &&
        (!this.typeFilter() || item.type === this.typeFilter()),
    ),
  );

  readonly form = inject(FormBuilder).nonNullable.group({
    guest: ['', Validators.required],
    roomId: [0, Validators.min(1)],
    status: ['Confirmada', Validators.required],
    entry: ['', Validators.required],
    exit: ['', Validators.required],
    observations: [''],
  });
  readonly cancelForm = inject(FormBuilder).nonNullable.group({ reason: [''] });

  ngOnInit() {
    const params = this.route.snapshot.queryParamMap;
    const status = params.get('status');
    if (status) this.statusFilter.set(status);
    if (params.get('new') === '1') {
      const roomId = Number(params.get('roomId') || 0);
      const entry = params.get('entry') || '';
      this.selectedId.set(null);
      this.form.reset({ guest: '', roomId, status: 'Confirmada', entry, exit: '', observations: '' });
      this.modal.set('new');
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: status ? { status } : {},
        replaceUrl: true,
      });
    }
  }

  money(v: number) { return formatMoney(v); }
  clearFilters() { this.guestFilter.set(''); this.statusFilter.set(''); this.typeFilter.set(''); }
  clearNotice() { this.notice.set({ type: 'success', text: '' }); }

  openNew() {
    this.selectedId.set(null);
    this.form.reset({ guest: '', roomId: 0, status: 'Confirmada', entry: '', exit: '', observations: '' });
    this.modal.set('new');
  }
  openEdit(item: Reservation) {
    const room = this.rooms().find(value => value.number === item.room);
    this.selectedId.set(item.id);
    this.form.setValue({
      guest: item.guest,
      roomId: room?.id ?? 0,
      status: item.status === 'Anulada' ? 'Pendiente' : item.status,
      entry: item.entry,
      exit: item.exit,
      observations: item.observations || '',
    });
    this.modal.set('edit');
  }
  openCancel(item: Reservation) {
    this.selectedId.set(item.id);
    this.cancelForm.reset({ reason: '' });
    this.modal.set('cancel');
  }
  close() { this.modal.set(null); }

  nights() {
    const { entry, exit } = this.form.getRawValue();
    if (!entry || !exit) return 0;
    return Math.max(
      0,
      Math.round((new Date(`${exit}T00:00:00`).getTime() - new Date(`${entry}T00:00:00`).getTime()) / 86400000),
    );
  }
  total() {
    return this.nights() * (this.rooms().find(room => room.id === Number(this.form.controls.roomId.value))?.price ?? 0);
  }
  roomOptions() {
    const selectedId = Number(this.form.controls.roomId.value);
    return this.rooms().filter(room => room.status === 'Disponible' || room.id === selectedId);
  }
  formatDate(value: string) {
    if (!value) return '';
    const [year, month, day] = value.slice(0, 10).split('-');
    return `${day}/${month}/${year}`;
  }

  async save() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.nights() < 1 || this.saving()) return;
    const value = this.form.getRawValue();
    const room = this.rooms().find(item => item.id === Number(value.roomId));
    if (!room) return;
    this.saving.set(true);
    try {
      const msg = await this.store.saveReservation({
        id: this.selectedId() ?? undefined,
        roomId: room.id,
        guest: value.guest,
        room: room.number,
        type: room.type,
        entry: value.entry,
        exit: value.exit,
        nights: this.nights(),
        total: this.total(),
        status: this.selectedId() ? value.status : 'Confirmada',
        price: room.price,
        observations: value.observations.trim(),
      });
      this.notice.set({ type: 'success', text: msg });
      this.close();
    } catch (err) {
      this.notice.set({ type: 'error', text: (err as Error).message || 'No se pudo guardar la reserva.' });
    } finally {
      this.saving.set(false);
    }
  }

  async cancelReservation() {
    const id = this.selectedId();
    if (!id || this.saving()) return;
    this.saving.set(true);
    try {
      const reason = this.cancelForm.getRawValue().reason || '';
      const msg = await this.store.cancelReservation(id, reason);
      this.notice.set({ type: 'success', text: msg });
      this.close();
    } catch (err) {
      this.notice.set({ type: 'error', text: (err as Error).message || 'No se pudo anular la reserva.' });
    } finally {
      this.saving.set(false);
    }
  }

  @HostListener('document:keydown.escape') onEscape() { this.close(); }
}
