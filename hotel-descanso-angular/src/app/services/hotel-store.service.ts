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

function resolveApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://127.0.0.1:3002';
    }
  }
  return '';
}

export const API_BASE_URL = resolveApiBaseUrl();

export const API_ENDPOINTS = {
  health: `${API_BASE_URL}/api/health`,
  login: `${API_BASE_URL}/api/auth/login`,
  habitaciones: `${API_BASE_URL}/api/habitaciones`,
  huespedes: `${API_BASE_URL}/api/huespedes`,
  reservas: `${API_BASE_URL}/api/reservas`,
};

const DATA_KEY = 'descanso-eterno-angular-v2';
const SESSION_KEY = 'descanso-eterno-angular-admin-v2';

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

async function apiRequest<T>(url: string, options: RequestInit & { timeout?: number } = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeout ?? 4000);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const err = new Error(payload.message || `Error HTTP ${response.status}`) as Error & { isHttpError?: boolean };
      err.isHttpError = true;
      throw err;
    }
    return payload as T;
  } finally {
    clearTimeout(timer);
  }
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
  readonly apiMode = signal<'checking' | 'api' | 'local'>('checking');

  constructor() {
    this.syncFromApi();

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

  async syncFromApi() {
    if (!API_BASE_URL) {
      this.apiMode.set('local');
      return;
    }
    try {
      const [roomsRes, guestsRes, reservationsRes] = await Promise.all([
        apiRequest<Room[]>(API_ENDPOINTS.habitaciones),
        apiRequest<Guest[]>(API_ENDPOINTS.huespedes),
        apiRequest<Reservation[]>(API_ENDPOINTS.reservas),
      ]);
      this.rooms.set(roomsRes);
      this.guests.set(guestsRes);
      this.reservations.set(reservationsRes);
      this.apiMode.set('api');
    } catch {
      this.apiMode.set('local');
    }
  }

  private readSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'false') === true;
    } catch {
      return false;
    }
  }

  async login(username: string, password: string): Promise<boolean> {
    if (this.apiMode() === 'api') {
      try {
        const res = await apiRequest<{ authenticated: boolean }>(API_ENDPOINTS.login, {
          method: 'POST',
          body: JSON.stringify({ username, password }),
        });
        if (res.authenticated) {
          this.authenticated.set(true);
          return true;
        }
        return false;
      } catch (err) {
        if ((err as { isHttpError?: boolean }).isHttpError) return false;
      }
    }
    if (username !== 'admin' || password !== 'admin123') return false;
    this.authenticated.set(true);
    return true;
  }

  logout() {
    this.authenticated.set(false);
  }

  async saveGuest(guest: Omit<Guest, 'id' | 'status'> & { id?: number; status?: string }): Promise<string> {
    if (this.apiMode() === 'api') {
      const res = guest.id
        ? await apiRequest<{ data: Guest; message: string }>(`${API_ENDPOINTS.huespedes}/${guest.id}`, {
            method: 'PUT',
            body: JSON.stringify(guest),
          })
        : await apiRequest<{ data: Guest; message: string }>(API_ENDPOINTS.huespedes, {
            method: 'POST',
            body: JSON.stringify(guest),
          });
      this.guests.update(list =>
        guest.id ? list.map(item => (item.id === guest.id ? res.data : item)) : [...list, res.data],
      );
      return res.message;
    }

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
    if (this.apiMode() === 'api') {
      const res = await apiRequest<{ message: string }>(`${API_ENDPOINTS.huespedes}/${id}`, { method: 'DELETE' });
      this.guests.update(list => list.filter(item => item.id !== id));
      return res.message;
    }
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
    if (this.apiMode() === 'api') {
      const res = room.id
        ? await apiRequest<{ data: Room; message: string }>(`${API_ENDPOINTS.habitaciones}/${room.id}`, {
            method: 'PUT',
            body: JSON.stringify(room),
          })
        : await apiRequest<{ data: Room; message: string }>(API_ENDPOINTS.habitaciones, {
            method: 'POST',
            body: JSON.stringify(room),
          });
      this.rooms.update(list =>
        room.id ? list.map(item => (item.id === room.id ? res.data : item)) : [...list, res.data],
      );
      return res.message;
    }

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
    if (this.apiMode() === 'api') {
      const res = await apiRequest<{ message: string }>(`${API_ENDPOINTS.habitaciones}/${id}`, { method: 'DELETE' });
      this.rooms.update(list => list.filter(item => item.id !== id));
      return res.message;
    }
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
    if (this.apiMode() === 'api') {
      const res = reservation.id
        ? await apiRequest<{ data: Reservation; message: string }>(`${API_ENDPOINTS.reservas}/${reservation.id}`, {
            method: 'PUT',
            body: JSON.stringify(reservation),
          })
        : await apiRequest<{ data: Reservation; message: string }>(API_ENDPOINTS.reservas, {
            method: 'POST',
            body: JSON.stringify(reservation),
          });
      this.reservations.update(list =>
        reservation.id ? list.map(item => (item.id === reservation.id ? res.data : item)) : [...list, res.data],
      );
      return res.message;
    }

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
    if (this.apiMode() === 'api') {
      const res = await apiRequest<{ data: Reservation; message: string }>(`${API_ENDPOINTS.reservas}/${id}/anular`, {
        method: 'PATCH',
        body: JSON.stringify({ reason }),
      });
      this.reservations.update(list => list.map(item => (item.id === id ? res.data : item)));
      return res.message;
    }
    this.reservations.update(list =>
      list.map(item => (item.id === id ? { ...item, status: 'Anulada', cancelReason: reason } : item)),
    );
    return 'La reserva fue anulada.';
  }

  private nextId(items: { id: number }[]): number {
    return Math.max(...items.map(item => item.id), 0) + 1;
  }
}
