import { Component, computed, HostListener, inject, signal } from '@angular/core';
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
import { Guest, HotelStore } from '../../services/hotel-store.service';

@Component({
  imports: [
    ReactiveFormsModule,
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
export class Guests {
  private readonly store = inject(HotelStore);
  readonly guests = this.store.guests;
  readonly query = signal('');
  readonly statusFilter = signal('');
  readonly modal = signal<'new' | 'edit' | null>(null);
  readonly deleteTarget = signal<Guest | null>(null);
  readonly notice = signal<{ type: 'success' | 'error'; text: string }>({ type: 'success', text: '' });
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
      name: ['', [Validators.required, Validators.minLength(3)]],
      paternal: ['', [Validators.required, Validators.minLength(3)]],
      maternal: ['', [Validators.required, Validators.minLength(3)]],
      dni: ['', [Validators.required, Validators.pattern(/^\d{8}$/)]],
      phone: ['', [Validators.required, Validators.pattern(/^\d{9}$/)]],
      email: ['', [Validators.required, Validators.email]],
      status: ['Activo'],
    });
  }

  initials(guest: Guest) { return `${guest.name[0]}${guest.paternal[0]}`; }
  clearFilters() { this.query.set(''); this.statusFilter.set(''); }
  clearNotice() { this.notice.set({ type: 'success', text: '' }); }

  openNew() {
    this.editingId = null;
    this.form.reset({ name: '', paternal: '', maternal: '', dni: '', phone: '', email: '', status: 'Activo' });
    this.modal.set('new');
  }
  openEdit(guest: Guest) {
    this.editingId = guest.id;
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
  close() {
    this.modal.set(null);
    this.form.reset({ name: '', paternal: '', maternal: '', dni: '', phone: '', email: '', status: 'Activo' });
  }

  async save() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    try {
      const value = this.form.getRawValue();
      const msg = await this.store.saveGuest(this.editingId ? { id: this.editingId, ...value } : value);
      this.notice.set({ type: 'success', text: msg });
      this.close();
    } catch (err) {
      this.notice.set({ type: 'error', text: (err as Error).message || 'No se pudo guardar el huésped.' });
    } finally {
      this.saving.set(false);
    }
  }

  async confirmDelete() {
    const target = this.deleteTarget();
    if (!target || this.saving()) return;
    this.saving.set(true);
    try {
      const msg = await this.store.deleteGuest(target.id);
      this.notice.set({ type: 'success', text: msg });
      this.deleteTarget.set(null);
    } catch (err) {
      this.notice.set({ type: 'error', text: (err as Error).message || 'No se pudo eliminar el huésped.' });
      this.deleteTarget.set(null);
    } finally {
      this.saving.set(false);
    }
  }

  @HostListener('document:keydown.escape') onEscape() {
    this.close();
    this.deleteTarget.set(null);
  }
}
