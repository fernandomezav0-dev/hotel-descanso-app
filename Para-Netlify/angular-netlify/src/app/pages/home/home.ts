import { Component, computed, HostListener, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  LucideArrowUpRight,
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
import { formatMoney, HotelStore, Room } from '../../services/hotel-store.service';

function isoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

@Component({
  imports: [
    RouterLink,
    LucideArrowUpRight,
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
  private readonly store = inject(HotelStore);
  readonly roomPhotos = ['/img/isidro2.jpg', '/img/isidro1.jpg', '/img/isidro3.jpg'];
  readonly slides = [
    { src: '/img/isidro1.jpg', title: 'San Isidro al atardecer', caption: 'Hospitalidad tranquila en el corazón financiero y residencial de Lima.' },
    { src: '/img/isidro2.jpg', title: 'Habitaciones luminosas', caption: 'Descanso silencioso, desayuno incluido y atención personalizada.' },
    { src: '/img/isidro3.jpg', title: 'Espacios para viajar con tu mascota', caption: 'Suites pet-friendly equipadas para compartir cada estadía.' },
  ];
  readonly slide = signal(0);
  readonly paused = signal(false);
  readonly selectedRoom = signal<Room | null>(null);
  readonly selectedEntry = signal('');
  readonly calendarDate = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  readonly rooms = this.store.rooms;
  readonly guests = this.store.guests;
  readonly reservations = this.store.reservations;

  readonly activeReservationsCount = computed(
    () => this.reservations().filter(r => r.status !== 'Anulada').length,
  );
  readonly availableRoomCount = computed(
    () => this.rooms().filter(room => room.available).length,
  );
  readonly confirmedRevenue = computed(() =>
    this.reservations()
      .filter(r => r.status === 'Confirmada')
      .reduce((acc, r) => acc + Number(r.total || 0), 0),
  );

  readonly occupiedDaysForRoom = computed(() => {
    const room = this.selectedRoom();
    const set = new Set<string>();
    if (!room) return set;
    this.reservations()
      .filter(r => r.room === room.number && r.status !== 'Anulada')
      .forEach(r => {
        const start = new Date(`${r.entry}T00:00:00`);
        const end = new Date(`${r.exit}T00:00:00`);
        for (let d = new Date(start); d < end; d.setDate(d.getDate() + 1)) {
          set.add(isoDate(d.getFullYear(), d.getMonth(), d.getDate()));
        }
      });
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
    { initials: 'MG', name: 'María Gutiérrez', role: 'Estancia Pet-friendly', quote: 'Excelente atención y la habitación estaba impecable. Poder hospedarme con mi perro sin complicaciones fue lo mejor.' },
    { initials: 'JR', name: 'Jorge Ramírez', role: 'Viaje de negocios', quote: 'El check-in y la reserva fueron rapidísimos, el WiFi impecable y el desayuno buffet superó mis expectativas.' },
    { initials: 'LT', name: 'Lucía Torres', role: 'Fin de semana', quote: 'Un hotel sereno, limpio y con una ubicación inmejorable en San Isidro.' },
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

  ngOnInit() {
    this.timer = setInterval(() => {
      if (!this.paused()) this.nextSlide();
    }, 5000);
  }
  ngOnDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  money(v: number) { return formatMoney(v); }
  scrollToRooms(event: Event) {
    event.preventDefault();
    document.getElementById('habitaciones')?.scrollIntoView({ behavior: 'smooth' });
  }
  nextSlide() { this.slide.update(value => (value + 1) % this.slides.length); }
  previousSlide() { this.slide.update(value => (value - 1 + this.slides.length) % this.slides.length); }
  openRoom(room: Room) {
    this.selectedRoom.set(room);
    this.selectedEntry.set('');
    this.calendarDate.set(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  }
  closeRoom() { this.selectedRoom.set(null); }
  changeMonth(delta: number) {
    this.calendarDate.update(value => new Date(value.getFullYear(), value.getMonth() + delta, 1));
  }
  dayIso(day: number): string {
    return isoDate(this.calendarDate().getFullYear(), this.calendarDate().getMonth(), day);
  }
  isDayDisabled(day: number): boolean {
    const date = new Date(this.calendarDate().getFullYear(), this.calendarDate().getMonth(), day);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return date < today || this.occupiedDaysForRoom().has(this.dayIso(day));
  }
  dayClass(day: number): string {
    const date = new Date(this.calendarDate().getFullYear(), this.calendarDate().getMonth(), day);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const iso = this.dayIso(day);
    if (date < today) return 'bg-[#f5f5f7] text-[#a1a1a6] cursor-default';
    if (this.occupiedDaysForRoom().has(iso)) return 'bg-red-50 text-[#d70015] line-through cursor-not-allowed';
    if (this.selectedEntry() === iso) return 'bg-[#0071e3] text-white font-semibold';
    return 'bg-[#eef6ff] text-[#0071e3] hover:bg-[#0071e3] hover:text-white cursor-pointer transition-colors duration-150';
  }
  selectDay(day: number) {
    if (!this.isDayDisabled(day)) {
      this.selectedEntry.set(this.dayIso(day));
    }
  }
  reserveQueryParams(roomId: number, includeEntry = false) {
    const params: Record<string, string> = { new: '1', roomId: String(roomId) };
    if (includeEntry && this.selectedEntry()) params['entry'] = this.selectedEntry();
    return params;
  }
  @HostListener('document:keydown.escape') onEscape() { this.closeRoom(); }
}
