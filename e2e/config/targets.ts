import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const E2E_ROOT = path.resolve(__dirname, '..');
export const REPO_ROOT = path.resolve(E2E_ROOT, '..');

function loadDotEnvIfPresent(envPath: string): void {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const withoutExport = line.startsWith('export ') ? line.slice(7).trim() : line;
    const eqIdx = withoutExport.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = withoutExport.slice(0, eqIdx).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    if (process.env[key] !== undefined) continue;
    let val = withoutExport.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      val = val.slice(1, -1);
    } else {
      const commentIdx = val.indexOf(' #');
      if (commentIdx !== -1) {
        val = val.slice(0, commentIdx).trim();
      }
    }
    process.env[key] = val;
  }
}

loadDotEnvIfPresent(path.join(E2E_ROOT, '.env'));

export type TargetName = 'react' | 'angular';

export interface AppTarget {
  name: TargetName;
  baseURL: string;
  apiURL: string;
}

const stripTrailingSlash = (url: string): string => url.replace(/\/+$/, '');

export const TARGETS: Record<TargetName, AppTarget> = {
  react: {
    name: 'react',
    baseURL: stripTrailingSlash(process.env.REACT_URL || 'http://localhost:5173'),
    apiURL: stripTrailingSlash(
      process.env.REACT_API_URL || process.env.REACT_URL || 'http://localhost:5173',
    ),
  },
  angular: {
    name: 'angular',
    baseURL: stripTrailingSlash(process.env.ANGULAR_URL || 'http://localhost:4200'),
    apiURL: stripTrailingSlash(
      process.env.ANGULAR_API_URL || process.env.ANGULAR_URL || 'http://localhost:4200',
    ),
  },
};

export function resolveTarget(projectName: string, baseURL?: string): AppTarget {
  const key: TargetName = projectName === 'angular' ? 'angular' : 'react';
  const configured = TARGETS[key];
  if (!baseURL) {
    return configured;
  }
  const normalizedBase = stripTrailingSlash(baseURL);
  const envApiOverride =
    key === 'angular' ? process.env.ANGULAR_API_URL : process.env.REACT_API_URL;
  return {
    name: key,
    baseURL: normalizedBase,
    apiURL: stripTrailingSlash(envApiOverride || normalizedBase),
  };
}

export const ADMIN_CREDENTIALS = {
  identifier: process.env.E2E_ADMIN_USERNAME || process.env.ADMIN_USERNAME || 'admin',
  password: process.env.E2E_ADMIN_PASSWORD || process.env.ADMIN_PASSWORD || '',
};

export function requireAdminCredentials(): { identifier: string; password: string } {
  if (!ADMIN_CREDENTIALS.password) {
    throw new Error(
      'E2E_ADMIN_PASSWORD (or ADMIN_PASSWORD) is not set. Configure e2e/.env or environment variables per e2e/.env.example and TEST_INFRA.md before running authenticated admin E2E tests.',
    );
  }
  return ADMIN_CREDENTIALS;
}

export const ROUTES = {
  home: '/',
  about: '/nosotros',
  auth: '/ingresar',
  authConfirmBooking: '/ingresar?next=confirm-booking',
  myReservations: '/mis-reservas',
  adminDashboard: '/admin',
  adminReservations: '/reservas',
  adminGuests: '/huespedes',
  adminRooms: '/habitaciones-admin',
} as const;

export const STORAGE_KEYS = {
  bookingDraft: 'descanso_booking_draft',
  theme: 'descanso_theme',
} as const;

export const ADMIN_ONLY_ROUTES = [
  ROUTES.adminDashboard,
  ROUTES.adminReservations,
  ROUTES.adminGuests,
  ROUTES.adminRooms,
] as const;

export const FORBIDDEN_PUBLIC_COPY = [
  'Nueva Reserva',
  'Ver Reservas',
  'Reservas activas',
  'Habitaciones libres',
  'Huéspedes registrados',
  'Ingresos confirmados',
] as const;

export const KPI_LABELS = [
  'Reservas activas',
  'Habitaciones libres',
  'Huéspedes registrados',
  'Ingresos confirmados',
] as const;
