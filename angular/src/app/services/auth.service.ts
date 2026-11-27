import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface SessionUser {
  id: number | string;
  role: 'guest' | 'admin';
  guestId: number | null;
  username?: string;
  email?: string;
  name: string;
}

export interface RegisterPayload {
  name: string;
  paternal: string;
  maternal: string;
  dni: string;
  phone: string;
  email: string;
  password: string;
}

export function extractApiError(err: unknown, fallback: string): string {
  if (err instanceof HttpErrorResponse) {
    const body = err.error;
    if (body && typeof body === 'object') {
      if (typeof body.error === 'string' && body.error.trim()) return body.error;
      if (typeof body.message === 'string' && body.message.trim()) return body.message;
    }
    if (typeof body === 'string' && body.trim()) return body;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private hydrationPromise: Promise<SessionUser | null> | null = null;

  readonly user = signal<SessionUser | null>(null);
  readonly authLoading = signal(true);
  readonly layoutMounted = signal(false);
  readonly authenticated = computed(() => Boolean(this.user()));
  readonly isAdmin = computed(() => this.user()?.role === 'admin');
  readonly isGuest = computed(() => this.user()?.role === 'guest');

  setLayoutMounted(mounted: boolean): void {
    this.layoutMounted.set(mounted);
  }

  ensureHydrated(): Promise<SessionUser | null> {
    if (!this.authLoading()) {
      return Promise.resolve(this.user());
    }
    if (!this.hydrationPromise) {
      this.hydrationPromise = this.refreshMe().finally(() => {
        this.authLoading.set(false);
        this.hydrationPromise = null;
      });
    }
    return this.hydrationPromise;
  }

  async refreshMe(): Promise<SessionUser | null> {
    try {
      const res = await firstValueFrom(
        this.http.get<{ authenticated: boolean; user: SessionUser | null }>('/api/auth/me', {
          withCredentials: true,
        }),
      );
      const sessionUser = res?.authenticated && res.user ? res.user : null;
      this.user.set(sessionUser);
      return sessionUser;
    } catch {
      this.user.set(null);
      return null;
    }
  }

  async login(identifier: string, password: string): Promise<SessionUser> {
    try {
      const res = await firstValueFrom(
        this.http.post<{ user: SessionUser }>(
          '/api/auth/login',
          { identifier, password },
          { withCredentials: true },
        ),
      );
      this.user.set(res.user);
      this.authLoading.set(false);
      return res.user;
    } catch (err) {
      throw new Error(extractApiError(err, 'No se pudo iniciar sesión.'));
    }
  }

  async register(payload: RegisterPayload): Promise<SessionUser> {
    try {
      const res = await firstValueFrom(
        this.http.post<{ user: SessionUser }>('/api/auth/register', payload, {
          withCredentials: true,
        }),
      );
      this.user.set(res.user);
      this.authLoading.set(false);
      return res.user;
    } catch (err) {
      throw new Error(extractApiError(err, 'No se pudo completar el registro.'));
    }
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post<{ ok: boolean }>('/api/auth/logout', {}, { withCredentials: true }),
      );
    } catch {
      /* Always clear local session even if the logout request fails */
    } finally {
      this.user.set(null);
      this.authLoading.set(false);
    }
  }
}
