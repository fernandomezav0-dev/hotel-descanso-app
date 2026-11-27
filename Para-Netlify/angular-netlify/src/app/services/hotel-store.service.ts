import { effect, Injectable, signal } from '@angular/core';

export interface Guest {
  id: number;
  name: string;
  paternal: string;
  maternal: string;
  dni: string;
  phone: string;
  email: string;
  status: string;
}

export interface Room {
  id: number;
  number: string;
  type: string;
  price: number;
  status: string;
  available: boolean;
  description: string;
  amenities: string[];
}

export interface Reservation {
  id: number;
  roomId?: number | null;
  guest: string;
  room: string;
  type: string;
  entry: string;
  exit: string;
  nights: number;
  total: number;
  status: string;
  price: number;
  observations: string;
  cancelReason: string;
}

const DATA_KEY = 'descanso-eterno-angular-netlify-v2';
const SESSION_KEY = 'descanso-eterno-angular-netlify-admin-v2';

const initialRooms: Room[] = [
  { id: 1, number: '101', type: 'Simple', price: 120, status: 'Disponible', available: true, description: 'Habitación cómoda con cama individual, escritorio de trabajo y baño privado.', amenities: ['WiFi', 'Desayuno', 'TV'] },
  { id: 2, number: '202', type: 'Doble', price: 190, status: 'Ocupada', available: false, description: 'Amplia habitación con cama doble, vista exterior a San Isidro y minibar.', amenities: ['WiFi', 'Desayuno', 'Minibar'] },
  { id: 3, number: '305', type: 'Pet-friendly', price: 230, status: 'Disponible', available: true, description: 'Espacio diseñado para disfrutar la estadía junto a tu mascota con kit de bienvenida.', amenities: ['WiFi', 'Desayuno', 'Kit para mascota'] },
];

const initialGuests: Guest[] = [
  { id: 1, name: 'María', paternal: 'Gutiérrez', maternal: 'López', dni: '72451238', phone: '987654321', email: 'maria@correo.com', status: 'Activo' },
  { id: 2, name: 'Jorge', paternal: 'Ramírez', maternal: 'Soto', dni: '45127896', phone: '956123789', email: 'jorge@correo.com', status: 'Hospedado' },
  { id: 3, name: 'Lucía', paternal: 'Torres', maternal: 'Vega', dni: '70894561', phone: '965478123', email: 'lucia@correo.com', status: 'Activo' },
];

const initialReservations: Reservation[] = [
  { id: 1, guest: 'María Gutiérrez', room: '101', type: 'Simple', entry: '2026-09-05', exit: '2026-09-08', nights: 3, total: 360, status: 'Confirmada', price: 120, observations: 'Llegada a las 14:00', cancelReason: '' },
  { id: 2, guest: 'Jorge Ramírez', room: '202', type: 'Doble', entry: '2026-09-12', exit: '2026-09-14', nights: 2, total: 380, status: 'Pendiente', price: 190, observations: 'Solicita almohada adicional', cancelReason: '' },
  { id: 3, guest: 'Lucía Torres', room: '305', type: 'Pet-friendly', entry: '2026-08-20', exit: '2026-08-24', nights: 4, total: 920, status: 'Anulada', price: 230, observations: 'Viaja con mascota pequeña', cancelReason: 'Solicitud del huésped' },
];

function loadData() {
  try {
    const value = localStorage.getItem(DATA_KEY);
    if (value) {
      const parsed = JSON.parse(value);
      return {
        rooms: parsed.rooms ?? initialRooms,
        guests: parsed.guests ?? initialGuests,
        reservations: parsed.reservations ?? initialReservations,
      };
    }
  } catch { /* fallback */ }
  return { rooms: initialRooms, guests: initialGuests, reservations: initialReservations };
}

export function formatMoney(value: number): string {
  return `S/ ${Number(value || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

@Injectable({ providedIn: 'root' })
export class HotelStore {
  private readonly initial = loadData();
  readonly rooms = signal<Room[]>(this.initial.rooms);
  readonly guests = signal<Guest[]>(this.initial.guests);
  readonly reservations = signal<Reservation[]>(this.initial.reservations);
  readonly authenticated = signal(this.readSession());

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(
          DATA_KEY,
          JSON.stringify({ rooms: this.rooms(), guests: this.guests(), reservations: this.reservations() }),
        );
      } catch { /* ignore */ }
    });
    effect(() => {
      try {
        localStorage.setItem(SESSION_KEY, JSON.stringify(this.authenticated()));
      } catch { /* ignore */ }
    });
  }

  private readSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'false') === true;
    } catch {
      return false;
    }
  }

  async login(username: string, password: string): Promise<boolean> {
    if (username !== 'admin' || password !== 'admin123') return false;
    this.authenticated.set(true);
    return true;
  }

  logout() {
    this.authenticated.set(false);
  }

  async saveGuest(guest: Omit<Guest, 'id' | 'status'> & { id?: number; status?: string }): Promise<string> {
    if (this.guests().some(item => item.dni === guest.dni && item.id !== guest.id)) {
      throw new Error('Ya existe un huésped registrado con ese DNI.');
    }
    if (guest.id) {
      this.guests.update(list => list.map(item => (item.id === guest.id ? { ...item, ...guest } : item)));
      return 'Los datos del huésped se actualizaron correctamente.';
    }
    this.guests.update(list => [...list, { ...guest, id: this.nextId(list), status: guest.status || 'Activo' }]);
    return 'Huésped registrado correctamente.';
  }

  async deleteGuest(id: number): Promise<string> {
    const target = this.guests().find(item => item.id === id);
    if (
      target &&
      this.reservations().some(
        r => r.guest === `${target.name} ${target.paternal}` && (r.status === 'Confirmada' || r.status === 'Pendiente'),
      )
    ) {
      throw new Error('No se puede eliminar: el huésped tiene reservas activas.');
    }
    this.guests.update(list => list.filter(item => item.id !== id));
    return 'Huésped eliminado correctamente.';
  }

  async saveRoom(room: Omit<Room, 'id'> & { id?: number }): Promise<string> {
    if (this.rooms().some(item => item.number === room.number && item.id !== room.id)) {
      throw new Error('Ya existe una habitación con ese número.');
    }
    if (room.id) {
      this.rooms.update(list => list.map(item => (item.id === room.id ? { ...item, ...room } : item)));
      return 'Habitación actualizada correctamente.';
    }
    this.rooms.update(list => [...list, { ...room, id: this.nextId(list) }]);
    return 'Habitación registrada correctamente.';
  }

  async deleteRoom(id: number): Promise<string> {
    const target = this.rooms().find(item => item.id === id);
    if (
      target &&
      this.reservations().some(
        r => r.room === target.number && (r.status === 'Confirmada' || r.status === 'Pendiente'),
      )
    ) {
      throw new Error('No se puede eliminar: la habitación tiene reservas activas.');
    }
    this.rooms.update(list => list.filter(item => item.id !== id));
    return 'Habitación eliminada correctamente.';
  }

  async saveReservation(
    reservation: Omit<Reservation, 'id' | 'cancelReason'> & { id?: number; cancelReason?: string },
  ): Promise<string> {
    if (reservation.id) {
      this.reservations.update(list =>
        list.map(item => (item.id === reservation.id ? { ...item, ...reservation } : item)),
      );
      return 'Reserva actualizada correctamente.';
    }
    this.reservations.update(list => [
      ...list,
      { ...reservation, id: this.nextId(list), cancelReason: '' },
    ]);
    return 'Reserva registrada correctamente.';
  }

  async cancelReservation(id: number, reason = ''): Promise<string> {
    this.reservations.update(list =>
      list.map(item => (item.id === id ? { ...item, status: 'Anulada', cancelReason: reason } : item)),
    );
    return 'La reserva fue anulada.';
  }

  private nextId(items: { id: number }[]): number {
    return Math.max(...items.map(item => item.id), 0) + 1;
  }
}
