import { Component, computed, HostListener, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  LucideAlertTriangle,
  LucideCheckCircle2,
  LucideCreditCard,
  LucideMail,
  LucidePencil,
  LucidePhone,
  LucidePlus,
  LucideRotateCcw,
  LucideSearch,
  LucideTrash2,
  LucideUsers,
  LucideX,
} from '@lucide/angular';
import { CardGridSkeleton } from '../../components/skeletons/card-grid-skeleton';
import { Guest, HotelStore } from '../../services/hotel-store.service';

@Component({
  imports: [
    ReactiveFormsModule,
    CardGridSkeleton,
    LucideAlertTriangle,
    LucideCheckCircle2,
    LucideCreditCard,
    LucideMail,
    LucidePencil,
    LucidePhone,
    LucidePlus,
    LucideRotateCcw,
    LucideSearch,
    LucideTrash2,
    LucideUsers,
    LucideX,
  ],
  selector: 'app-guests',
  styleUrl: './guests.css',
  templateUrl: './guests.html',
})
export class Guests implements OnInit {
  private readonly store = inject(HotelStore);
  readonly guests = this.store.guests;
  readonly loading = this.store.guestsLoading;

  readonly query = signal('');
  readonly statusFilter = signal('');
  readonly modal = signal<'new' | 'edit' | null>(null);
  readonly deleteTarget = signal<Guest | null>(null);
  readonly notice = signal<{ type: 'success' | 'error'; text: string }>({ type: 'success', text: '' });
  readonly modalError = signal('');
  readonly saving = signal(false);
  readonly form;
  private editingId: number | null = null;

  readonly filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    return this.guests().filter(g => {
      const full = `${g.name} ${g.paternal} ${g.maternal} ${g.dni} ${g.email}`.toLowerCase();
      return (!q || full.includes(q)) && (!this.statusFilter() || g.status === this.statusFilter());
    });
  });

  constructor(fb: FormBuilder) {
    this.form = fb.nonNullable.group({
      name: ['', [Validators.required, Validators.minLength(2)]],
      paternal: ['', [Validators.required, Validators.minLength(2)]],
      maternal: ['', [Validators.required, Validators.minLength(2)]],
      dni: ['', [Validators.required, Validators.pattern(/^\d{8}$/)]],
      phone: ['', [Validators.required, Validators.pattern(/^\d{9}$/)]],
      email: ['', [Validators.required, Validators.email]],
      status: ['Activo'],
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      await this.store.loadAdminGuests();
    } catch (err) {
      this.notice.set({
        type: 'error',
        text: (err as Error).message || 'No se pudieron cargar los huéspedes.',
      });
    }
  }

  initials(guest: Guest): string {
    return `${guest.name?.[0] ?? ''}${guest.paternal?.[0] ?? ''}`.toUpperCase();
  }

  clearFilters(): void {
    this.query.set('');
    this.statusFilter.set('');
  }

  clearNotice(): void {
    this.notice.set({ type: 'success', text: '' });
  }

  openNew(): void {
    this.editingId = null;
    this.modalError.set('');
    this.form.reset({
      name: '',
      paternal: '',
      maternal: '',
      dni: '',
      phone: '',
      email: '',
      status: 'Activo',
    });
    this.modal.set('new');
  }

  openEdit(guest: Guest): void {
    this.editingId = guest.id;
    this.modalError.set('');
    this.form.setValue({
      name: guest.name,
      paternal: guest.paternal,
      maternal: guest.maternal,
      dni: guest.dni,
      phone: guest.phone,
      email: guest.email,
      status: guest.status || 'Activo',
    });
    this.modal.set('edit');
  }

  close(): void {
    this.modal.set(null);
    this.modalError.set('');
    this.form.reset({
      name: '',
      paternal: '',
      maternal: '',
      dni: '',
      phone: '',
      email: '',
      status: 'Activo',
    });
  }

  async save(): Promise<void> {
    this.form.markAllAsTouched();
    this.modalError.set('');
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    try {
      const value = this.form.getRawValue();
      const payload = this.editingId
        ? { id: this.editingId, ...value }
        : { ...value, status: 'Activo' };
      const msg = await this.store.saveGuest(payload);
      this.notice.set({ type: 'success', text: msg });
      this.close();
    } catch (err) {
      const errorMsg = (err as Error).message || 'No se pudo guardar el huésped.';
      this.modalError.set(errorMsg);
      this.notice.set({ type: 'error', text: errorMsg });
    } finally {
      this.saving.set(false);
    }
  }

  async confirmDelete(): Promise<void> {
    const target = this.deleteTarget();
    if (!target || this.saving()) return;
    this.saving.set(true);
    try {
      const msg = await this.store.deleteGuest(target.id);
      this.notice.set({ type: 'success', text: msg });
      this.deleteTarget.set(null);
    } catch (err) {
      this.notice.set({
        type: 'error',
        text: (err as Error).message || 'No se pudo eliminar el huésped.',
      });
      this.deleteTarget.set(null);
    } finally {
      this.saving.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.close();
    this.deleteTarget.set(null);
  }
}
