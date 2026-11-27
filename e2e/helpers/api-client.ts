import { request, type APIRequestContext, type APIResponse } from '@playwright/test';
import { requireAdminCredentials } from '../config/targets.js';
import type { DateRange } from './dates.js';

export type RoomStatus = 'Disponible' | 'Ocupada' | 'Mantenimiento';
export type GuestStatus = 'Activo' | 'Hospedado';
export type ReservationStatus =
  | 'Pendiente'
  | 'Confirmada'
  | 'En curso'
  | 'Completada'
  | 'Anulada';

export interface PublicRoom {
  id: number;
  number: string;
  type: string;
  price: number;
  capacity: number;
  status: RoomStatus;
  available: boolean;
  description: string;
  amenities: string[];
  image: string;
  bookedRanges: DateRange[];
  availableForRange?: boolean;
}

export interface Room {
  id: number;
  number: string;
  type: string;
  price: number;
  capacity: number;
  status: RoomStatus;
  available: boolean;
  description: string;
  amenities: string[];
  image: string;
}

export interface Guest {
  id: number;
  name: string;
  paternal: string;
  maternal: string;
  dni: string;
  phone: string;
  email: string;
  status: GuestStatus;
}

export interface Reservation {
  id: number;
  guestId: number;
  roomId: number;
  guestName?: string;
  roomNumber?: string;
  entry: string;
  exit: string;
  nights: number;
  total: number;
  status: ReservationStatus;
  observations: string;
  cancelReason: string;
  createdAt: string;
}

export interface SessionUser {
  id: number;
  role: 'guest' | 'admin';
  guestId?: number | null;
  name: string;
  email?: string;
  username?: string;
}

export interface AdminMetrics {
  activeReservations: number;
  availableRooms: number;
  totalGuests: number;
  confirmedRevenue: number;
}

export interface HealthPayload {
  ok: boolean;
  storage: 'postgres' | 'local-dev' | string;
  dbConfigured: boolean;
  missingEnvVars: string[];
}

export interface ApiResult<T> {
  status: number;
  headers: Record<string, string>;
  setCookieHeaders: string[];
  body: T | null;
  rawText: string;
}

async function parseResult<T>(resp: APIResponse): Promise<ApiResult<T>> {
  const rawText = await resp.text();
  let body: T | null = null;
  try {
    body = rawText ? (JSON.parse(rawText) as T) : null;
  } catch {
    body = null;
  }
  const setCookieHeaders = resp
    .headersArray()
    .filter((h) => h.name.toLowerCase() === 'set-cookie')
    .map((h) => h.value);

  return {
    status: resp.status(),
    headers: resp.headers(),
    setCookieHeaders,
    body,
    rawText,
  };
}

export class ActorApiClient {
  constructor(private readonly ctx: APIRequestContext) {}

  static async create(apiURL: string, extraHTTPHeaders?: Record<string, string>): Promise<ActorApiClient> {
    const ctx = await request.newContext({
      baseURL: apiURL,
      extraHTTPHeaders,
    });
    return new ActorApiClient(ctx);
  }

  async dispose(): Promise<void> {
    await this.ctx.dispose();
  }

  async rawGet(path: string, headers?: Record<string, string>): Promise<ApiResult<unknown>> {
    const resp = await this.ctx.get(path, { headers });
    return parseResult(resp);
  }

  async rawPost(
    path: string,
    options: { data?: unknown; rawBody?: string; headers?: Record<string, string> } = {},
  ): Promise<ApiResult<unknown>> {
    const resp = await this.ctx.post(path, {
      data: options.rawBody !== undefined ? Buffer.from(options.rawBody, 'utf8') : options.data,
      headers: options.headers,
    });
    return parseResult(resp);
  }

  async rawPut(path: string, data?: unknown): Promise<ApiResult<unknown>> {
    const resp = await this.ctx.put(path, { data });
    return parseResult(resp);
  }

  async rawPatch(path: string, data?: unknown): Promise<ApiResult<unknown>> {
    const resp = await this.ctx.patch(path, { data });
    return parseResult(resp);
  }

  async rawDelete(path: string): Promise<ApiResult<unknown>> {
    const resp = await this.ctx.delete(path);
    return parseResult(resp);
  }

  async health(): Promise<ApiResult<HealthPayload>> {
    return parseResult(await this.ctx.get('/api/health'));
  }

  async getRooms(query?: { entry?: string; exit?: string }): Promise<ApiResult<{ rooms: PublicRoom[] }>> {
    const params = new URLSearchParams();
    if (query?.entry) params.set('entry', query.entry);
    if (query?.exit) params.set('exit', query.exit);
    const qs = params.toString();
    return parseResult(await this.ctx.get(qs ? `/api/rooms?${qs}` : '/api/rooms'));
  }

  async register(payload: Record<string, unknown>): Promise<ApiResult<{ user: SessionUser; error?: string }>> {
    return parseResult(await this.ctx.post('/api/auth/register', { data: payload }));
  }

  async login(
    identifier: string,
    password: string,
  ): Promise<ApiResult<{ user: SessionUser; error?: string }>> {
    return parseResult(
      await this.ctx.post('/api/auth/login', { data: { identifier, password } }),
    );
  }

  async loginAsAdmin(): Promise<ApiResult<{ user: SessionUser; error?: string }>> {
    const creds = requireAdminCredentials();
    const res = await this.login(creds.identifier, creds.password);
    if (res.status !== 200 || res.body?.user?.role !== 'admin') {
      throw new Error(
        `Admin login failed (${res.status}): ${res.rawText}. Check E2E_ADMIN_USERNAME / E2E_ADMIN_PASSWORD.`,
      );
    }
    return res;
  }

  async logout(): Promise<ApiResult<{ ok: boolean }>> {
    return parseResult(await this.ctx.post('/api/auth/logout'));
  }

  async me(): Promise<ApiResult<{ authenticated: boolean; user: SessionUser | null }>> {
    return parseResult(await this.ctx.get('/api/auth/me'));
  }

  async getMyReservations(): Promise<ApiResult<{ reservations: Reservation[] }>> {
    return parseResult(await this.ctx.get('/api/my/reservations'));
  }

  async createMyReservation(
    payload: Record<string, unknown>,
  ): Promise<ApiResult<{ reservation: Reservation; error?: string }>> {
    return parseResult(await this.ctx.post('/api/my/reservations', { data: payload }));
  }

  async cancelMyReservation(
    id: number,
    cancelReason?: string,
  ): Promise<ApiResult<{ reservation: Reservation; error?: string }>> {
    return parseResult(
      await this.ctx.patch(`/api/my/reservations/${id}/cancel`, {
        data: cancelReason ? { cancelReason } : {},
      }),
    );
  }

  async adminMetrics(): Promise<ApiResult<AdminMetrics>> {
    return parseResult(await this.ctx.get('/api/admin/metrics'));
  }

  async adminListRooms(): Promise<ApiResult<{ rooms: Room[] }>> {
    return parseResult(await this.ctx.get('/api/admin/rooms'));
  }

  async adminCreateRoom(
    payload: Record<string, unknown>,
  ): Promise<ApiResult<{ room: Room; error?: string }>> {
    return parseResult(await this.ctx.post('/api/admin/rooms', { data: payload }));
  }

  async adminUpdateRoom(
    id: number,
    payload: Record<string, unknown>,
  ): Promise<ApiResult<{ room: Room; error?: string }>> {
    return parseResult(await this.ctx.put(`/api/admin/rooms/${id}`, { data: payload }));
  }

  async adminDeleteRoom(id: number): Promise<ApiResult<{ ok?: boolean; error?: string }>> {
    return parseResult(await this.ctx.delete(`/api/admin/rooms/${id}`));
  }

  async adminListGuests(): Promise<ApiResult<{ guests: Guest[] }>> {
    return parseResult(await this.ctx.get('/api/admin/guests'));
  }

  async adminCreateGuest(
    payload: Record<string, unknown>,
  ): Promise<ApiResult<{ guest: Guest; error?: string }>> {
    return parseResult(await this.ctx.post('/api/admin/guests', { data: payload }));
  }

  async adminUpdateGuest(
    id: number,
    payload: Record<string, unknown>,
  ): Promise<ApiResult<{ guest: Guest; error?: string }>> {
    return parseResult(await this.ctx.put(`/api/admin/guests/${id}`, { data: payload }));
  }

  async adminDeleteGuest(id: number): Promise<ApiResult<{ ok?: boolean; error?: string }>> {
    return parseResult(await this.ctx.delete(`/api/admin/guests/${id}`));
  }

  async adminListReservations(): Promise<ApiResult<{ reservations: Reservation[] }>> {
    return parseResult(await this.ctx.get('/api/admin/reservations'));
  }

  async adminCreateReservation(
    payload: Record<string, unknown>,
  ): Promise<ApiResult<{ reservation: Reservation; error?: string }>> {
    return parseResult(await this.ctx.post('/api/admin/reservations', { data: payload }));
  }

  async adminUpdateReservation(
    id: number,
    payload: Record<string, unknown>,
  ): Promise<ApiResult<{ reservation: Reservation; error?: string }>> {
    return parseResult(await this.ctx.put(`/api/admin/reservations/${id}`, { data: payload }));
  }

  async adminDeleteReservation(id: number): Promise<ApiResult<{ ok?: boolean; error?: string }>> {
    return parseResult(await this.ctx.delete(`/api/admin/reservations/${id}`));
  }
}
