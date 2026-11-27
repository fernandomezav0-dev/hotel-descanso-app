import {
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  OnInit,
  signal,
  ViewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  LucideAlertTriangle,
  LucideCheckCircle2,
  LucideDoorOpen,
  LucidePencil,
  LucideSearch,
  LucideTrash2,
  LucideX,
} from '@lucide/angular';
import { CardGridSkeleton } from '../../components/skeletons/card-grid-skeleton';
import { formatMoney, HotelStore, Room } from '../../services/hotel-store.service';

@Component({
  imports: [
    ReactiveFormsModule,
    CardGridSkeleton,
    LucideAlertTriangle,
    LucideCheckCircle2,
    LucideDoorOpen,
    LucidePencil,
    LucideSearch,
    LucideTrash2,
    LucideX,
  ],
  selector: 'app-rooms-admin',
  styleUrl: './rooms-admin.css',
  templateUrl: './rooms-admin.html',
})
export class RoomsAdmin implements OnInit {
  readonly store = inject(HotelStore);
  readonly rooms = this.store.adminRooms;
  readonly loading = this.store.adminRoomsLoading;

  readonly notice = signal<{ type: 'success' | 'error'; text: string }>({ type: 'success', text: '' });
  readonly editingId = signal<number | null>(null);
  readonly deleteTarget = signal<Room | null>(null);
  readonly query = signal('');
  readonly saving = signal(false);
  readonly amenities = ['WiFi', 'Desayuno', 'TV', 'Minibar', 'Kit para mascota'];
  readonly selectedAmenities = signal<string[]>([]);

  readonly filteredRooms = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return this.rooms();
    return this.rooms().filter(
      r =>
        r.number.toLowerCase().includes(q) ||
        r.type.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q),
    );
  });

  private readonly fb = inject(FormBuilder);
  readonly form = this.fb.group({
    number: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(8)]),
    type: this.fb.nonNullable.control('Simple', Validators.required),
    price: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
    capacity: this.fb.nonNullable.control(2, [
      Validators.required,
      Validators.min(1),
      Validators.max(20),
    ]),
    status: this.fb.nonNullable.control('Disponible', Validators.required),
    description: this.fb.nonNullable.control(''),
  });

  @ViewChild('roomNumber') private roomNumber?: ElementRef<HTMLInputElement>;

  async ngOnInit(): Promise<void> {
    try {
      await this.store.loadAdminRooms();
    } catch (err) {
      this.notice.set({
        type: 'error',
        text: (err as Error).message || 'No se pudieron cargar las habitaciones.',
      });
    }
  }

  money(value: number): string {
    return formatMoney(value);
  }

  clearNotice(): void {
    this.notice.set({ type: 'success', text: '' });
  }

  roomBadgeClass(status: string): string {
    if (status === 'Disponible') return 'badge badge-success';
    if (status === 'Mantenimiento') return 'badge badge-danger';
    return 'badge badge-warning';
  }

  toggleAmenity(value: string, checked: boolean): void {
    this.selectedAmenities.update(items =>
      checked ? [...items, value] : items.filter(item => item !== value),
    );
  }

  isAmenitySelected(value: string): boolean {
    return this.selectedAmenities().includes(value);
  }

  edit(room: Room): void {
    this.editingId.set(room.id);
    this.form.setValue({
      number: room.number,
      type: room.type,
      price: room.price,
      capacity: Number(room.capacity || 2),
      status: room.status,
      description: room.description,
    });
    this.selectedAmenities.set([...room.amenities]);
    setTimeout(() => this.roomNumber?.nativeElement.focus());
  }

  reset(): void {
    this.form.reset({
      number: '',
      type: 'Simple',
      price: null,
      capacity: 2,
      status: 'Disponible',
      description: '',
    });
    this.editingId.set(null);
    this.selectedAmenities.set([]);
  }

  async save(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    try {
      const value = this.form.getRawValue();
      const id = this.editingId();
      const message = await this.store.saveRoom({
        id: id ?? undefined,
        number: value.number.trim(),
        type: value.type,
        price: Number(value.price),
        capacity: Number(value.capacity || 2),
        status: id ? value.status : value.status || 'Disponible',
        description: value.description,
        amenities: this.selectedAmenities(),
      });
      this.notice.set({ type: 'success', text: message });
      this.reset();
    } catch (err) {
      this.notice.set({
        type: 'error',
        text: (err as Error).message || 'No se pudo guardar la habitación.',
      });
    } finally {
      this.saving.set(false);
    }
  }

  async confirmDelete(): Promise<void> {
    const target = this.deleteTarget();
    if (!target || this.saving()) return;
    this.saving.set(true);
    try {
      const msg = await this.store.deleteRoom(target.id);
      if (this.editingId() === target.id) this.reset();
      this.notice.set({ type: 'success', text: msg });
      this.deleteTarget.set(null);
    } catch (err) {
      this.notice.set({
        type: 'error',
        text: (err as Error).message || 'No se pudo eliminar la habitación.',
      });
      this.deleteTarget.set(null);
    } finally {
      this.saving.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.deleteTarget.set(null);
  }
}
