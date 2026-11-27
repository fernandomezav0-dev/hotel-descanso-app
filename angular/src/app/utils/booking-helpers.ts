export interface BookedRange {
  entry: string;
  exit: string;
}

export interface BookingDraft {
  roomId: number;
  roomNumber: string;
  roomType: string;
  price: number;
  entry: string;
  exit: string;
  observations: string;
  updatedAt: string;
}

export type ThemeMode = 'light' | 'dark';

export const BOOKING_DRAFT_KEY = 'descanso_booking_draft';
export const THEME_KEY = 'descanso_theme';

export function todayUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function addDaysUtc(iso: string, days: number): string {
  const base = isValidIsoDate(iso) ? iso : todayUtc();
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function nightsBetween(entry: string, exit: string): number {
  if (!isValidIsoDate(entry) || !isValidIsoDate(exit)) return 0;
  const [ey, em, ed] = entry.split('-').map(Number);
  const [xy, xm, xd] = exit.split('-').map(Number);
  const diff = (Date.UTC(xy, xm - 1, xd) - Date.UTC(ey, em - 1, ed)) / 86400000;
  return Math.max(0, Math.round(diff));
}

export function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function formatMoney(value: number): string {
  return `S/ ${Number(value || 0).toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateDisplay(value: string): string {
  if (!value) return '';
  const [year, month, day] = value.slice(0, 10).split('-');
  if (!year || !month || !day) return value;
  return `${day}/${month}/${year}`;
}

export function validateBookingSelection(
  room: { status: string; bookedRanges?: BookedRange[] } | null,
  entry: string,
  exit: string,
  today: string = todayUtc(),
): string | null {
  if (!room) return 'Selecciona una habitación.';
  if (room.status === 'Mantenimiento') {
    return 'La habitación se encuentra en mantenimiento.';
  }
  if (!entry || !isValidIsoDate(entry)) {
    return 'Selecciona una fecha de entrada válida.';
  }
  if (entry < today) {
    return 'La fecha de entrada no puede estar en el pasado.';
  }
  if (!exit || !isValidIsoDate(exit)) {
    return 'Selecciona una fecha de salida válida.';
  }
  if (nightsBetween(entry, exit) < 1) {
    return 'La fecha de salida debe ser posterior a la fecha de entrada.';
  }
  const booked = room.bookedRanges ?? [];
  if (booked.some(r => rangesOverlap(entry, exit, r.entry, r.exit))) {
    return 'Las fechas seleccionadas se solapan con una reserva existente.';
  }
  return null;
}

export function readBookingDraft(storage?: Pick<Storage, 'getItem'> | null): BookingDraft | null {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return null;
  try {
    const raw = store.getItem(BOOKING_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BookingDraft>;
    if (!parsed || typeof parsed.roomId !== 'number' || !parsed.entry || !parsed.exit) {
      return null;
    }
    return {
      roomId: parsed.roomId,
      roomNumber: String(parsed.roomNumber ?? ''),
      roomType: String(parsed.roomType ?? ''),
      price: Number(parsed.price ?? 0),
      entry: String(parsed.entry),
      exit: String(parsed.exit),
      observations: String(parsed.observations ?? ''),
      updatedAt: String(parsed.updatedAt ?? new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

export function saveBookingDraft(
  draft: BookingDraft,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return;
  try {
    store.setItem(BOOKING_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    /* ignore storage quota errors */
  }
}

export function clearBookingDraft(storage?: Pick<Storage, 'removeItem'> | null): void {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!store) return;
  try {
    store.removeItem(BOOKING_DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

export function resolveInitialTheme(
  storage?: Pick<Storage, 'getItem'> | null,
  prefersDark?: boolean,
): ThemeMode {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  try {
    const saved = store?.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    /* ignore */
  }
  if (typeof prefersDark === 'boolean') {
    return prefersDark ? 'dark' : 'light';
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function applyThemeToDocument(mode: ThemeMode, rootEl?: Element | null): void {
  const target = rootEl ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (target) {
    target.classList.toggle('dark', mode === 'dark');
  }
}
