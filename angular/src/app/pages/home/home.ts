import { Component, computed, HostListener, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  LucideAlertTriangle,
  LucideCalendar,
  LucideCar,
  LucideCheck,
  LucideChevronLeft,
  LucideChevronRight,
  LucideCoffee,
  LucideEye,
  LucidePawPrint,
  LucideWaves,
  LucideWifi,
  LucideX,
} from '@lucide/angular';
import { RoomCardSkeleton } from '../../components/skeletons/room-card-skeleton';
import { AuthService } from '../../services/auth.service';
import { BookingDraftService } from '../../services/booking-draft.service';
import { formatMoney, HotelStore, Room } from '../../services/hotel-store.service';
import { NoticeService } from '../../services/notice.service';
import {
  addDaysUtc,
  nightsBetween,
  todayUtc,
  validateBookingSelection,
} from '../../utils/booking-helpers';

function isoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

@Component({
  imports: [
    RouterLink,
    RoomCardSkeleton,
    LucideAlertTriangle,
    LucideCalendar,
    LucideCar,
    LucideCheck,
    LucideChevronLeft,
    LucideChevronRight,
    LucideCoffee,
    LucideEye,
    LucidePawPrint,
    LucideWaves,
    LucideWifi,
    LucideX,
  ],
  selector: 'app-home',
  styleUrl: './home.css',
  templateUrl: './home.html',
})
export class Home implements OnInit, OnDestroy {
  readonly store = inject(HotelStore);
  private readonly auth = inject(AuthService);
  private readonly draftService = inject(BookingDraftService);
  private readonly noticeService = inject(NoticeService);
  private readonly router = inject(Router);

  readonly roomPhotos = ['/img/isidro2.jpg', '/img/isidro1.jpg', '/img/isidro3.jpg'];
  readonly slides = [
    {
      src: '/img/isidro1.jpg',
      title: 'San Isidro al atardecer',
      caption: 'Hospitalidad tranquila en el corazón financiero y residencial de Lima.',
    },
    {
      src: '/img/isidro2.jpg',
      title: 'Habitaciones luminosas',
      caption: 'Descanso silencioso, desayuno incluido y atención personalizada.',
    },
    {
      src: '/img/isidro3.jpg',
      title: 'Espacios para viajar con tu mascota',
      caption: 'Suites pet-friendly equipadas para compartir cada estadía.',
    },
  ];

  readonly slide = signal(0);
  readonly paused = signal(false);
  readonly selectedRoom = signal<Room | null>(null);
  readonly bookingEntry = signal('');
  readonly bookingExit = signal('');
  readonly bookingObservations = signal('');
  readonly modalError = signal('');
  readonly loadError = signal('');
  readonly submitting = signal(false);
  readonly calendarDate = signal(new Date(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));

  readonly today = todayUtc();
  readonly rooms = this.store.rooms;
  readonly roomsLoading = this.store.roomsLoading;

  readonly availableRoomCount = computed(
    () => this.rooms().filter(room => room.available).length,
  );

  readonly minExit = computed(() => {
    const entry = this.bookingEntry();
    return addDaysUtc(entry && entry >= this.today ? entry : this.today, 1);
  });

  readonly bookingNights = computed(() => nightsBetween(this.bookingEntry(), this.bookingExit()));

  readonly bookingTotal = computed(() => {
    const room = this.selectedRoom();
    if (!room) return 0;
    return this.bookingNights() * Number(room.price || 0);
  });

  readonly liveValidationError = computed(() => {
    const room = this.selectedRoom();
    const entry = this.bookingEntry();
    const exit = this.bookingExit();
    if (!room) return null;
    if (room.status === 'Mantenimiento') return 'La habitación se encuentra en mantenimiento.';
    if (!entry && !exit) return null;
    return validateBookingSelection(room, entry, exit, this.today);
  });

  readonly occupiedDaysForRoom = computed(() => {
    const room = this.selectedRoom();
    const set = new Set<string>();
    if (!room?.bookedRanges) return set;
    for (const range of room.bookedRanges) {
      let cursor = range.entry;
      let guard = 0;
      while (cursor < range.exit && guard < 366) {
        set.add(cursor);
        cursor = addDaysUtc(cursor, 1);
        guard += 1;
      }
    }
    return set;
  });

  readonly services = [
    { key: 'wifi', title: 'WiFi de alta velocidad', text: 'Fibra óptica estable en habitaciones y áreas de trabajo.' },
    { key: 'breakfast', title: 'Desayuno buffet', text: 'Productos frescos peruanos cada mañana desde las 6:30.' },
    { key: 'pool', title: 'Piscina temperada', text: 'Zona de descanso abierta durante todo el año.' },
    { key: 'pet', title: 'Pet-friendly real', text: 'Camas, platos y espacios pensados para tu mascota.' },
    { key: 'parking', title: 'Estacionamiento', text: 'Cochera privada vigilada y gratuita para huéspedes.' },
  ];

  readonly testimonials = [
    {
      initials: 'MG',
      name: 'María Gutiérrez',
      role: 'Estancia Pet-friendly',
      quote: 'Excelente atención y la habitación estaba impecable. Poder hospedarme con mi perro sin complicaciones fue lo mejor.',
    },
    {
      initials: 'JR',
      name: 'Jorge Ramírez',
      role: 'Viaje de negocios',
      quote: 'El check-in y la reserva fueron rapidísimos, el WiFi impecable y el desayuno buffet superó mis expectativas.',
    },
    {
      initials: 'LT',
      name: 'Lucía Torres',
      role: 'Fin de semana',
      quote: 'Un hotel sereno, limpio y con una ubicación inmejorable en San Isidro.',
    },
  ];

  readonly calendarDays = computed(() => {
    const base = this.calendarDate();
    const prefix = Array(base.getDay()).fill(null);
    const amount = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
    return [...prefix, ...Array.from({ length: amount }, (_, index) => index + 1)];
  });

  readonly monthLabel = computed(() =>
    new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' }).format(this.calendarDate()),
  );

  private timer?: ReturnType<typeof setInterval>;

  ngOnInit(): void {
    this.timer = setInterval(() => {
      if (!this.paused()) this.nextSlide();
    }, 5000);
    void this.fetchRooms();
  }

  ngOnDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async fetchRooms(): Promise<void> {
    this.loadError.set('');
    try {
      await this.store.loadPublicRooms();
    } catch (err) {
      this.loadError.set((err as Error).message || 'No se pudieron cargar las habitaciones.');
    }
  }

  money(value: number): string {
    return formatMoney(value);
  }

  scrollToRooms(event: Event): void {
    event.preventDefault();
    document.getElementById('habitaciones')?.scrollIntoView({ behavior: 'smooth' });
  }

  nextSlide(): void {
    this.slide.update(value => (value + 1) % this.slides.length);
  }

  previousSlide(): void {
    this.slide.update(value => (value - 1 + this.slides.length) % this.slides.length);
  }

  openRoom(room: Room): void {
    this.selectedRoom.set(room);
    this.modalError.set('');
    const existing = this.draftService.reload();
    if (existing && existing.roomId === room.id) {
      this.bookingEntry.set(existing.entry);
      this.bookingExit.set(existing.exit);
      this.bookingObservations.set(existing.observations);
      const [y, m] = existing.entry.split('-').map(Number);
      if (y && m) {
        this.calendarDate.set(new Date(y, m - 1, 1));
      }
    } else {
      this.bookingEntry.set('');
      this.bookingExit.set('');
      this.bookingObservations.set('');
      const [y, m] = this.today.split('-').map(Number);
      this.calendarDate.set(new Date(y, m - 1, 1));
    }
  }

  closeRoom(): void {
    this.selectedRoom.set(null);
    this.modalError.set('');
  }

  changeMonth(delta: number): void {
    this.calendarDate.update(value => new Date(value.getFullYear(), value.getMonth() + delta, 1));
  }

  dayIso(day: number): string {
    return isoDate(this.calendarDate().getFullYear(), this.calendarDate().getMonth(), day);
  }

  isDayDisabled(day: number): boolean {
    const iso = this.dayIso(day);
    return iso < this.today || this.occupiedDaysForRoom().has(iso);
  }

  dayClass(day: number): string {
    const iso = this.dayIso(day);
    if (iso < this.today) {
      return 'bg-[var(--surface-canvas)] text-[var(--ink-muted)] cursor-default';
    }
    if (this.occupiedDaysForRoom().has(iso)) {
      return 'badge-danger line-through cursor-not-allowed';
    }
    const entry = this.bookingEntry();
    const exit = this.bookingExit();
    if (entry === iso || (entry && exit && iso >= entry && iso < exit)) {
      return 'bg-[#0071e3] text-white font-semibold cursor-pointer';
    }
    return 'bg-blue-50 text-[#0071e3] dark:bg-blue-500/15 dark:text-[#7cc0ff] hover:bg-[#0071e3] hover:text-white cursor-pointer transition-colors duration-150';
  }

  selectDay(day: number): void {
    if (this.isDayDisabled(day)) return;
    const clickedIso = this.dayIso(day);
    this.bookingEntry.set(clickedIso);
    if (!this.bookingExit() || this.bookingExit() <= clickedIso) {
      this.bookingExit.set(addDaysUtc(clickedIso, 1));
    }
    this.modalError.set('');
    this.persistDraftIfValid();
  }

  onEntryChange(value: string): void {
    this.bookingEntry.set(value);
    if (value && (!this.bookingExit() || this.bookingExit() <= value)) {
      this.bookingExit.set(addDaysUtc(value, 1));
    }
    this.modalError.set('');
    this.persistDraftIfValid();
  }

  onExitChange(value: string): void {
    this.bookingExit.set(value);
    this.modalError.set('');
    this.persistDraftIfValid();
  }

  onObservationsChange(value: string): void {
    this.bookingObservations.set(value);
    this.persistDraftIfValid();
  }

  private persistDraftIfValid(): void {
    const room = this.selectedRoom();
    const entry = this.bookingEntry();
    const exit = this.bookingExit();
    if (!room || !entry || !exit) return;
    const err = validateBookingSelection(room, entry, exit, this.today);
    if (err) return;
    this.draftService.save({
      roomId: room.id,
      roomNumber: room.number,
      roomType: room.type,
      price: room.price,
      entry,
      exit,
      observations: this.bookingObservations().trim(),
    });
  }

  async confirmBooking(): Promise<void> {
    const room = this.selectedRoom();
    if (!room || this.submitting()) return;

    const entry = this.bookingEntry();
    const exit = this.bookingExit();
    const observations = this.bookingObservations().trim();
    const validationErr = validateBookingSelection(room, entry, exit, this.today);
    if (validationErr) {
      this.modalError.set(validationErr);
      return;
    }

    this.draftService.save({
      roomId: room.id,
      roomNumber: room.number,
      roomType: room.type,
      price: room.price,
      entry,
      exit,
      observations,
    });

    const user = this.auth.user();
    if (!user) {
      this.closeRoom();
      await this.router.navigate(['/ingresar'], { queryParams: { next: 'confirm-booking' } });
      return;
    }

    if (user.role === 'admin') {
      this.draftService.clear();
      this.closeRoom();
      await this.router.navigate(['/reservas'], {
        queryParams: {
          new: '1',
          roomId: String(room.id),
          entry,
          exit,
          observations,
        },
      });
      return;
    }

    this.submitting.set(true);
    this.modalError.set('');
    try {
      const result = await this.store.createMyReservation({
        roomId: room.id,
        entry,
        exit,
        observations,
      });
      this.draftService.clear();
      await this.store.loadPublicRooms();
      this.noticeService.set(
        'success',
        `Reserva #${result.reservation.id} confirmada correctamente.`,
      );
      this.closeRoom();
      await this.router.navigate(['/mis-reservas']);
    } catch (err) {
      this.modalError.set((err as Error).message || 'No se pudo confirmar la reserva.');
      try {
        const refreshed = await this.store.loadPublicRooms();
        const updatedRoom = refreshed.find(r => r.id === room.id);
        if (updatedRoom) this.selectedRoom.set(updatedRoom);
      } catch {
        /* ignore refresh error */
      }
    } finally {
      this.submitting.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closeRoom();
  }
}
