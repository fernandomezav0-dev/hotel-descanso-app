import type { ActorApiClient } from './api-client.js';

const usedDnis = new Set<string>();
const usedEmails = new Set<string>();
const usedPhones = new Set<string>();
const usedRoomNumbers = new Set<string>();

let seqCounter = Math.floor(Math.random() * 900) + 100;
const seedOffset = Math.floor(Math.random() * 100);
let dniCounter = ((Date.now() % 100_000) * 100 + seedOffset) % 10_000_000;
let phoneCounter = ((Date.now() % 1_000_000) * 100 + seedOffset) % 100_000_000;

function nextSeq(): number {
  seqCounter += 1;
  return seqCounter;
}

export function uniqueDni(): string {
  for (let attempt = 0; attempt < 1000; attempt++) {
    dniCounter = (dniCounter + 1) % 10_000_000;
    const tail = String(dniCounter).padStart(7, '0');
    const candidate = `7${tail}`;
    if (/^\d{8}$/.test(candidate) && !usedDnis.has(candidate)) {
      usedDnis.add(candidate);
      return candidate;
    }
  }
  throw new Error('Failed to generate unique 8-digit DNI');
}

export function uniqueEmail(prefix = 'e2e'): string {
  const cleanPrefix = prefix.replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'e2e';
  const candidate = `${cleanPrefix}.${Date.now()}.${nextSeq()}@e2e.descanso.test`;
  usedEmails.add(candidate);
  return candidate;
}

export function uniquePhone(): string {
  for (let attempt = 0; attempt < 1000; attempt++) {
    phoneCounter = (phoneCounter + 1) % 100_000_000;
    const tail = String(phoneCounter).padStart(8, '0');
    const candidate = `9${tail}`;
    if (/^\d{9}$/.test(candidate) && !usedPhones.has(candidate)) {
      usedPhones.add(candidate);
      return candidate;
    }
  }
  throw new Error('Failed to generate unique phone');
}

export function uniqueRoomNumber(prefix = 'E2E'): string {
  const suffix = String(nextSeq() % 900 + 100);
  const candidate = `${prefix}-${suffix}`;
  if (usedRoomNumbers.has(candidate)) {
    return `${prefix}-${Date.now().toString().slice(-4)}-${nextSeq()}`;
  }
  usedRoomNumbers.add(candidate);
  return candidate;
}

export interface GuestFactoryInput {
  name?: string;
  paternal?: string;
  maternal?: string;
  dni?: string;
  phone?: string;
  email?: string;
  password?: string;
}

export function makeGuestRegistration(overrides: GuestFactoryInput = {}) {
  const seq = nextSeq();
  return {
    name: overrides.name ?? `Viajero${seq}`,
    paternal: overrides.paternal ?? 'Prueba',
    maternal: overrides.maternal ?? 'E2E',
    dni: overrides.dni ?? uniqueDni(),
    phone: overrides.phone ?? uniquePhone(),
    email: overrides.email ?? uniqueEmail('guest'),
    password: overrides.password ?? 'DescansoTest!2026',
  };
}

export interface RoomFactoryInput {
  number?: string;
  type?: string;
  price?: number;
  capacity?: number;
  status?: 'Disponible' | 'Ocupada' | 'Mantenimiento';
  description?: string;
  amenities?: string[];
  image?: string;
}

export function makeRoomPayload(overrides: RoomFactoryInput = {}) {
  const num = overrides.number ?? uniqueRoomNumber();
  return {
    number: num,
    type: overrides.type ?? 'Suite E2E',
    price: overrides.price ?? 280,
    capacity: overrides.capacity ?? 2,
    status: overrides.status ?? ('Disponible' as const),
    description: overrides.description ?? `Habitación de prueba automatizada ${num}`,
    amenities: overrides.amenities ?? ['WiFi', 'Aire acondicionado', 'Vista jardín'],
    image:
      overrides.image ??
      'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=900&q=80',
  };
}

export class CleanupRegistry {
  private readonly reservationIds = new Set<number>();
  private readonly roomIds = new Set<number>();
  private readonly guestIds = new Set<number>();

  trackReservation(id: number | undefined | null): void {
    if (typeof id === 'number' && Number.isFinite(id) && id > 0) {
      this.reservationIds.add(id);
    }
  }

  trackRoom(id: number | undefined | null): void {
    if (typeof id === 'number' && Number.isFinite(id) && id > 0) {
      this.roomIds.add(id);
    }
  }

  trackGuest(id: number | undefined | null): void {
    if (typeof id === 'number' && Number.isFinite(id) && id > 0) {
      this.guestIds.add(id);
    }
  }

  async cleanup(adminClient: ActorApiClient): Promise<void> {
    if (this.reservationIds.size > 0) {
      const listRes = await adminClient.adminListReservations();
      const existingById = new Map(
        (listRes.body?.reservations ?? []).map((r) => [r.id, r]),
      );

      for (const resId of this.reservationIds) {
        const current = existingById.get(resId);
        if (current && current.status !== 'Anulada' && current.status !== 'Completada') {
          await adminClient.adminUpdateReservation(resId, {
            status: 'Anulada',
            cancelReason: 'Limpieza automática E2E',
          });
        }
        await adminClient.adminDeleteReservation(resId).catch(() => undefined);
      }
    }

    for (const roomId of this.roomIds) {
      await adminClient.adminDeleteRoom(roomId).catch(() => undefined);
    }

    for (const guestId of this.guestIds) {
      await adminClient.adminDeleteGuest(guestId).catch(() => undefined);
    }

    this.reservationIds.clear();
    this.roomIds.clear();
    this.guestIds.clear();
  }
}
