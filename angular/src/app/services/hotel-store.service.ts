import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { BookedRange, formatMoney } from '../utils/booking-helpers';
import { extractApiError } from './auth.service';

export { formatMoney };

export interface Guest {
  id: number;
  name: string;
  paternal: string;
  maternal: string;
  dni: string;
  phone: string;
  email: string;
  status: 'Activo' | 'Hospedado' | string;
}

export interface Room {
  id: number;
  number: string;
  type: string;
  price: number;
  capacity: number;
  status: 'Disponible' | 'Ocupada' | 'Mantenimiento' | string;
  available: boolean;
  description: string;
  amenities: string[];
  image?: string;
  bookedRanges?: BookedRange[];
  availableForRange?: boolean;
}

export type ReservationStatus = 'Pendiente' | 'Confirmada' | 'En curso' | 'Completada' | 'Anulada';

export interface Reservation {
  id: number;
  guestId: number;
  roomId: number;
  guestName?: string;
  guest?: string;
  roomNumber?: string;
  room?: string;
  type: string;
  entry: string;
  exit: string;
  nights: number;
  price: number;
  total: number;
  status: ReservationStatus | string;
  observations: string;
  cancelReason: string;
  createdAt?: string;
}

export interface AdminMetrics {
  activeReservations: number;
  availableRooms: number;
  totalGuests: number;
  confirmedRevenue: number;
}

export interface AdminReservationPayload {
  id?: number;
  guestId: number;
  roomId: number;
  entry: string;
  exit: string;
  status: string;
  observations: string;
  cancelReason?: string;
}

export interface AdminRoomPayload {
  id?: number;
  number: string;
  type: string;
  price: number;
  capacity: number;
  status: string;
  description: string;
  amenities: string[];
  image?: string;
}

export interface AdminGuestPayload {
  id?: number;
  name: string;
  paternal: string;
  maternal: string;
  dni: string;
  phone: string;
  email: string;
  status?: string;
}

@Injectable({ providedIn: 'root' })
export class HotelStore {
  private readonly http = inject(HttpClient);

  readonly rooms = signal<Room[]>([]);
  readonly roomsLoading = signal(false);

  readonly myReservations = signal<Reservation[]>([]);
  readonly myReservationsLoading = signal(false);

  readonly adminMetrics = signal<AdminMetrics | null>(null);
  readonly adminMetricsLoading = signal(false);

  readonly adminRooms = signal<Room[]>([]);
  readonly adminRoomsLoading = signal(false);

  readonly guests = signal<Guest[]>([]);
  readonly guestsLoading = signal(false);

  readonly reservations = signal<Reservation[]>([]);
  readonly reservationsLoading = signal(false);

  async loadPublicRooms(range?: { entry?: string; exit?: string }): Promise<Room[]> {
    this.roomsLoading.set(true);
    try {
      let params = new HttpParams();
      if (range?.entry && range?.exit) {
        params = params.set('entry', range.entry).set('exit', range.exit);
      }
      const res = await firstValueFrom(
        this.http.get<{ rooms: Room[] }>('/api/rooms', { params, withCredentials: true }),
      );
      const list = Array.isArray(res?.rooms) ? res.rooms : [];
      this.rooms.set(list);
      return list;
    } catch (err) {
      throw new Error(extractApiError(err, 'No se pudieron cargar las habitaciones.'));
    } finally {
      this.roomsLoading.set(false);
    }
  }

  async loadMyReservations(): Promise<Reservation[]> {
    this.myReservationsLoading.set(true);
    try {
      const res = await firstValueFrom(
        this.http.get<{ reservations: Reservation[] }>('/api/my/reservations', {
          withCredentials: true,
        }),
      );
      const list = Array.isArray(res?.reservations) ? res.reservations : [];
      this.myReservations.set(list);
      return list;
    } catch (err) {
      throw new Error(extractApiError(err, 'No se pudieron cargar tus reservas.'));
    } finally {
      this.myReservationsLoading.set(false);
    }
  }

  async createMyReservation(payload: {
    roomId: number;
    entry: string;
    exit: string;
    observations?: string;
  }): Promise<{ reservation: Reservation; message: string }> {
    try {
      const res = await firstValueFrom(
        this.http.post<{ reservation: Reservation; message?: string }>(
          '/api/my/reservations',
          {
            roomId: Number(payload.roomId),
            entry: payload.entry,
            exit: payload.exit,
            observations: (payload.observations ?? '').trim(),
          },
          { withCredentials: true },
        ),
      );
      const reservation = res.reservation;
      this.myReservations.update(list => [reservation, ...list]);
      return {
        reservation,
        message: res.message || `Reserva #${reservation.id} confirmada correctamente.`,
      };
    } catch (err) {
      throw new Error(extractApiError(err, 'No se pudo confirmar la reserva.'));
    }
  }

  async cancelMyReservation(
    id: number,
    reason = '',
  ): Promise<{ reservation: Reservation; message: string }> {
    try {
      const res = await firstValueFrom(
        this.http.patch<{ reservation: Reservation; message?: string }>(
          `/api/my/reservations/${id}/cancel`,
          { reason },
          { withCredentials: true },
        ),
      );
      const updated = res.reservation;
      this.myReservations.update(list => list.map(item => (item.id === id ? updated : item)));
      this.reservations.update(list => list.map(item => (item.id === id ? updated : item)));
      return {
        reservation: updated,
        message: res.message || 'La reserva fue anulada.',
      };
    } catch (err) {
      throw new Error(extractApiError(err, 'No se pudo anular la reserva.'));
    }
  }

  async loadAdminMetrics(): Promise<AdminMetrics> {
    this.adminMetricsLoading.set(true);
    try {
      const metrics = await firstValueFrom(
        this.http.get<AdminMetrics>('/api/admin/metrics', { withCredentials: true }),
      );
      this.adminMetrics.set(metrics);
      return metrics;
    } catch (err) {
      throw new Error(extractApiError(err, 'No se pudieron cargar las métricas administrativas.'));
    } finally {
      this.adminMetricsLoading.set(false);
    }
  }

  async loadAdminRooms(): Promise<Room[]> {
    this.adminRoomsLoading.set(true);
    try {
      const res = await firstValueFrom(
        this.http.get<{ rooms: Room[] }>('/api/admin/rooms', { withCredentials: true }),
      );
      const list = Array.isArray(res?.rooms) ? res.rooms : [];
      this.adminRooms.set(list);
      return list;
    } catch (err) {
      throw new Error(extractApiError(err, 'No se pudieron cargar las habitaciones.'));
    } finally {
      this.adminRoomsLoading.set(false);
    }
  }

  async saveRoom(payload: AdminRoomPayload): Promise<string> {
    try {
      const body = {
        number: payload.number.trim(),
        type: payload.type,
        price: Number(payload.price),
        capacity: Number(payload.capacity || 2),
        status: payload.status || 'Disponible',
        description: payload.description ?? '',
        amenities: payload.amenities ?? [],
        image: payload.image,
      };
      const res = payload.id
        ? await firstValueFrom(
            this.http.put<{ room: Room; message?: string }>(
              `/api/admin/rooms/${payload.id}`,
              body,
              { withCredentials: true },
            ),
          )
        : await firstValueFrom(
            this.http.post<{ room: Room; message?: string }>('/api/admin/rooms', body, {
              withCredentials: true,
            }),
          );
      await this.loadAdminRooms();
      return (
        res.message ||
        (payload.id ? 'Habitación actualizada correctamente.' : 'Habitación registrada correctamente.')
      );
    } catch (err) {
      throw new Error(extractApiError(err, 'No se pudo guardar la habitación.'));
    }
  }

  async deleteRoom(id: number): Promise<string> {
    try {
      const res = await firstValueFrom(
        this.http.delete<{ ok: boolean; message?: string }>(`/api/admin/rooms/${id}`, {
          withCredentials: true,
        }),
      );
      this.adminRooms.update(list => list.filter(item => item.id !== id));
      return res.message || 'Habitación eliminada correctamente.';
    } catch (err) {
      throw new Error(extractApiError(err, 'No se pudo eliminar la habitación.'));
    }
  }

  async loadAdminGuests(): Promise<Guest[]> {
    this.guestsLoading.set(true);
    try {
      const res = await firstValueFrom(
        this.http.get<{ guests: Guest[] }>('/api/admin/guests', { withCredentials: true }),
      );
      const list = Array.isArray(res?.guests) ? res.guests : [];
      this.guests.set(list);
      return list;
    } catch (err) {
      throw new Error(extractApiError(err, 'No se pudieron cargar los huéspedes.'));
    } finally {
      this.guestsLoading.set(false);
    }
  }

  async saveGuest(payload: AdminGuestPayload): Promise<string> {
    try {
      const body = {
        name: payload.name.trim(),
        paternal: payload.paternal.trim(),
        maternal: payload.maternal.trim(),
        dni: payload.dni.trim(),
        phone: payload.phone.trim(),
        email: payload.email.trim(),
        status: payload.status || 'Activo',
      };
      const res = payload.id
        ? await firstValueFrom(
            this.http.put<{ guest: Guest; message?: string }>(
              `/api/admin/guests/${payload.id}`,
              body,
              { withCredentials: true },
            ),
          )
        : await firstValueFrom(
            this.http.post<{ guest: Guest; message?: string }>('/api/admin/guests', body, {
              withCredentials: true,
            }),
          );
      await this.loadAdminGuests();
      return (
        res.message ||
        (payload.id
          ? 'Los datos del huésped se actualizaron correctamente.'
          : 'Huésped registrado correctamente.')
      );
    } catch (err) {
      throw new Error(extractApiError(err, 'No se pudo guardar el huésped.'));
    }
  }

  async deleteGuest(id: number): Promise<string> {
    try {
      const res = await firstValueFrom(
        this.http.delete<{ ok: boolean; message?: string }>(`/api/admin/guests/${id}`, {
          withCredentials: true,
        }),
      );
      this.guests.update(list => list.filter(item => item.id !== id));
      return res.message || 'Huésped eliminado correctamente.';
    } catch (err) {
      throw new Error(extractApiError(err, 'No se pudo eliminar el huésped.'));
    }
  }

  async loadAdminReservations(): Promise<Reservation[]> {
    this.reservationsLoading.set(true);
    try {
      const res = await firstValueFrom(
        this.http.get<{ reservations: Reservation[] }>('/api/admin/reservations', {
          withCredentials: true,
        }),
      );
      const list = Array.isArray(res?.reservations) ? res.reservations : [];
      this.reservations.set(list);
      return list;
    } catch (err) {
      throw new Error(extractApiError(err, 'No se pudieron cargar las reservas.'));
    } finally {
      this.reservationsLoading.set(false);
    }
  }

  async saveReservation(payload: AdminReservationPayload): Promise<string> {
    try {
      const body = {
        guestId: Number(payload.guestId),
        roomId: Number(payload.roomId),
        entry: payload.entry,
        exit: payload.exit,
        status: payload.status || 'Confirmada',
        observations: (payload.observations ?? '').trim(),
        cancelReason: payload.cancelReason ?? '',
      };
      const res = payload.id
        ? await firstValueFrom(
            this.http.put<{ reservation: Reservation; message?: string }>(
              `/api/admin/reservations/${payload.id}`,
              body,
              { withCredentials: true },
            ),
          )
        : await firstValueFrom(
            this.http.post<{ reservation: Reservation; message?: string }>(
              '/api/admin/reservations',
              body,
              { withCredentials: true },
            ),
          );
      await Promise.all([this.loadAdminReservations(), this.loadAdminRooms(), this.loadAdminGuests()]);
      return (
        res.message ||
        (payload.id ? 'Reserva actualizada correctamente.' : 'Reserva registrada correctamente.')
      );
    } catch (err) {
      throw new Error(extractApiError(err, 'No se pudo guardar la reserva.'));
    }
  }

  async cancelReservation(id: number, reason = ''): Promise<string> {
    const res = await this.cancelMyReservation(id, reason);
    await Promise.all([this.loadAdminReservations(), this.loadAdminRooms(), this.loadAdminGuests()]);
    return res.message;
  }

  clearPrivateState(): void {
    this.myReservations.set([]);
    this.adminMetrics.set(null);
    this.adminRooms.set([]);
    this.guests.set([]);
    this.reservations.set([]);
  }
}
