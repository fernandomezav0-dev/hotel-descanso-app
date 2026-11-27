import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  LucideAlertTriangle,
  LucideArrowLeft,
  LucideCalendarCheck,
  LucideKeyRound,
  LucideLogIn,
  LucideUserPlus,
} from '@lucide/angular';
import { AuthService, SessionUser } from '../../services/auth.service';
import { BookingDraftService } from '../../services/booking-draft.service';
import { formatMoney, HotelStore } from '../../services/hotel-store.service';
import { NoticeService } from '../../services/notice.service';
import { formatDateDisplay, nightsBetween } from '../../utils/booking-helpers';

@Component({
  imports: [
    ReactiveFormsModule,
    RouterLink,
    LucideAlertTriangle,
    LucideArrowLeft,
    LucideCalendarCheck,
    LucideKeyRound,
    LucideLogIn,
    LucideUserPlus,
  ],
  selector: 'app-auth',
  styleUrl: './auth.css',
  templateUrl: './auth.html',
})
export class Auth implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly store = inject(HotelStore);
  private readonly draftService = inject(BookingDraftService);
  private readonly noticeService = inject(NoticeService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);

  readonly mode = signal<'login' | 'register'>('login');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly bookingConflictError = signal('');
  readonly nextParam = signal('');

  readonly draft = this.draftService.draft;
  readonly isConfirmBookingFlow = computed(
    () => this.nextParam() === 'confirm-booking' && Boolean(this.draft()),
  );
  readonly draftNights = computed(() => {
    const d = this.draft();
    return d ? nightsBetween(d.entry, d.exit) : 0;
  });
  readonly draftTotal = computed(() => {
    const d = this.draft();
    return d ? this.draftNights() * Number(d.price || 0) : 0;
  });

  readonly loginForm = this.fb.nonNullable.group({
    identifier: ['', Validators.required],
    password: ['', Validators.required],
  });

  readonly registerForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    paternal: ['', [Validators.required, Validators.minLength(2)]],
    maternal: ['', [Validators.required, Validators.minLength(2)]],
    dni: ['', [Validators.required, Validators.pattern(/^\d{8}$/)]],
    phone: ['', [Validators.required, Validators.pattern(/^\d{9}$/)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  async ngOnInit(): Promise<void> {
    this.draftService.reload();
    const params = this.route.snapshot.queryParamMap;
    const next = params.get('next') || params.get('returnUrl') || '';
    this.nextParam.set(next);

    const user = await this.auth.ensureHydrated();
    if (user) {
      if (next === 'confirm-booking' && this.draft()) {
        await this.completePendingBooking(user);
        return;
      }
      await this.redirectAfterAuth(user);
    }
  }

  setMode(nextMode: 'login' | 'register'): void {
    this.mode.set(nextMode);
    this.error.set('');
  }

  money(value: number): string {
    return formatMoney(value);
  }

  formatDate(value: string): string {
    return formatDateDisplay(value);
  }

  async submitLogin(): Promise<void> {
    this.loginForm.markAllAsTouched();
    if (this.loginForm.invalid || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    this.bookingConflictError.set('');
    try {
      const { identifier, password } = this.loginForm.getRawValue();
      const user = await this.auth.login(identifier.trim(), password);
      await this.handleAuthenticatedUser(user);
    } catch (err) {
      this.error.set((err as Error).message || 'Credenciales inválidas.');
    } finally {
      this.loading.set(false);
    }
  }

  async submitRegister(): Promise<void> {
    this.registerForm.markAllAsTouched();
    if (this.registerForm.invalid || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    this.bookingConflictError.set('');
    try {
      const raw = this.registerForm.getRawValue();
      const user = await this.auth.register({
        name: raw.name.trim(),
        paternal: raw.paternal.trim(),
        maternal: raw.maternal.trim(),
        dni: raw.dni.trim(),
        phone: raw.phone.trim(),
        email: raw.email.trim(),
        password: raw.password,
      });
      await this.handleAuthenticatedUser(user);
    } catch (err) {
      this.error.set((err as Error).message || 'No se pudo crear la cuenta.');
    } finally {
      this.loading.set(false);
    }
  }

  private async handleAuthenticatedUser(user: SessionUser): Promise<void> {
    if (this.nextParam() === 'confirm-booking' && this.draft()) {
      await this.completePendingBooking(user);
      return;
    }
    await this.redirectAfterAuth(user);
  }

  private async completePendingBooking(user: SessionUser): Promise<void> {
    const pending = this.draft();
    if (!pending) {
      await this.redirectAfterAuth(user);
      return;
    }

    if (user.role === 'admin') {
      this.draftService.clear();
      await this.router.navigate(['/reservas'], {
        queryParams: {
          new: '1',
          roomId: String(pending.roomId),
          entry: pending.entry,
          exit: pending.exit,
          observations: pending.observations || '',
        },
        replaceUrl: true,
      });
      return;
    }

    try {
      const result = await this.store.createMyReservation({
        roomId: pending.roomId,
        entry: pending.entry,
        exit: pending.exit,
        observations: pending.observations,
      });
      this.draftService.clear();
      this.noticeService.set(
        'success',
        `Reserva #${result.reservation.id} confirmada correctamente.`,
      );
      await this.router.navigate(['/mis-reservas'], { replaceUrl: true });
    } catch (err) {
      this.bookingConflictError.set(
        (err as Error).message || 'Las fechas seleccionadas ya no se encuentran disponibles.',
      );
    }
  }

  private async redirectAfterAuth(user: SessionUser): Promise<void> {
    const next = this.nextParam();
    if (next && next.startsWith('/') && !next.startsWith('//') && next !== '/ingresar') {
      if (user.role === 'admin') {
        await this.router.navigateByUrl(next, { replaceUrl: true });
        return;
      }
      if (!['/admin', '/reservas', '/huespedes', '/habitaciones-admin'].includes(next)) {
        await this.router.navigateByUrl(next, { replaceUrl: true });
        return;
      }
    }
    await this.router.navigate([user.role === 'admin' ? '/admin' : '/mis-reservas'], {
      replaceUrl: true,
    });
  }
}
