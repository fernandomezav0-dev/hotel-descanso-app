import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideArrowLeft, LucideKeyRound, LucideLogIn } from '@lucide/angular';
import { HotelStore } from '../../services/hotel-store.service';

@Component({
  imports: [ReactiveFormsModule, RouterLink, LucideArrowLeft, LucideKeyRound, LucideLogIn],
  selector: 'app-login',
  styleUrl: './login.css',
  templateUrl: './login.html',
})
export class Login {
  private readonly store = inject(HotelStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly error = signal('');
  readonly loading = signal(false);
  readonly form = inject(FormBuilder).nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  async submit() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const { username, password } = this.form.getRawValue();
      const ok = await this.store.login(username.trim(), password);
      if (!ok) {
        this.error.set('Usuario o contraseña incorrectos.');
        return;
      }
      const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') || '/habitaciones-admin';
      this.router.navigateByUrl(returnUrl.startsWith('/') ? returnUrl : '/habitaciones-admin', { replaceUrl: true });
    } finally {
      this.loading.set(false);
    }
  }
}
