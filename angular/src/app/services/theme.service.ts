import { computed, Injectable, signal } from '@angular/core';
import {
  applyThemeToDocument,
  resolveInitialTheme,
  THEME_KEY,
  ThemeMode,
} from '../utils/booking-helpers';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly theme = signal<ThemeMode>(resolveInitialTheme());
  readonly isDark = computed(() => this.theme() === 'dark');

  constructor() {
    applyThemeToDocument(this.theme());
  }

  setTheme(mode: ThemeMode): void {
    this.theme.set(mode);
    applyThemeToDocument(mode);
    try {
      localStorage.setItem(THEME_KEY, mode);
    } catch {
      /* ignore */
    }
  }

  toggle(): ThemeMode {
    const next: ThemeMode = this.theme() === 'dark' ? 'light' : 'dark';
    this.setTheme(next);
    return next;
  }
}
