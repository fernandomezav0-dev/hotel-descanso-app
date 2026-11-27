import { expect, test } from '@playwright/test';
import { resolveTarget } from '../../config/targets.js';
import { ActorApiClient } from '../../helpers/api-client.js';
import { CleanupRegistry, makeGuestRegistration } from '../../helpers/data-factory.js';

test.describe('Tier 1 — F12: Managed Online DB & Vercel /api/*', () => {
  test('T1-F12-01: GET /api/health returns 200 JSON with storage, dbConfigured & missingEnvVars', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const res = await anon.health();
      expect(res.status).toBe(200);
      expect(res.headers['content-type'] || '').toContain('application/json');
      expect(res.body?.ok).toBe(true);
      expect(['postgres', 'local-dev']).toContain(res.body?.storage);
      expect(typeof res.body?.dbConfigured).toBe('boolean');
      expect(Array.isArray(res.body?.missingEnvVars)).toBe(true);
    } finally {
      await anon.dispose();
    }
  });

  test('T1-F12-02: Protected and unknown /api/* endpoints always return application/json, never text/html', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      for (const path of ['/api/admin/metrics', '/api/my/reservations', '/api/not-found-e2e']) {
        const res = await anon.rawGet(path);
        expect(res.headers['content-type'] || '').toContain('application/json');
        expect(res.rawText.trim().startsWith('<!doctype html')).toBe(false);
      }
    } finally {
      await anon.dispose();
    }
  });

  test('T1-F12-03: Auth responses set HttpOnly, SameSite=Lax, Path=/ cookies', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();

    try {
      await admin.loginAsAdmin();
      const reg = await guestClient.register(guest);
      expect(reg.status).toBe(201);
      cleanup.trackGuest(reg.body?.user.guestId);

      const cookieStr = reg.setCookieHeaders.join('; ');
      expect(cookieStr).toMatch(/HttpOnly/i);
      expect(cookieStr).toMatch(/SameSite=Lax/i);
      expect(cookieStr).toMatch(/Path=\//i);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
  });

  test('T1-F12-04: Seeded database satisfies R1 invariants (non-null FKs, available invariant, synced statuses)', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    try {
      await admin.loginAsAdmin();
      const rooms = (await admin.adminListRooms()).body!.rooms;
      const guests = (await admin.adminListGuests()).body!.guests;
      const reservations = (await admin.adminListReservations()).body!.reservations;

      const roomIds = new Set(rooms.map((r) => r.id));
      const guestIds = new Set(guests.map((g) => g.id));

      for (const room of rooms) {
        expect(room.available).toBe(room.status === 'Disponible');
      }
      for (const r of reservations) {
        expect(roomIds.has(r.roomId)).toBe(true);
        expect(guestIds.has(r.guestId)).toBe(true);
      }
    } finally {
      await admin.dispose();
    }
  });

  test('T1-F12-05: Public /api/health and /api/rooms payloads leak zero passwords, hashes, tokens, or PII', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const health = await anon.health();
      const rooms = await anon.getRooms();
      const combined = `${health.rawText}\n${rooms.rawText}`;

      for (const secretPattern of [
        /passwordHash/i,
        /password/i,
        /AUTH_SECRET/i,
        /postgres:\/\//i,
        /"dni"/i,
        /"email"/i,
        /"phone"/i,
      ]) {
        expect(combined).not.toMatch(secretPattern);
      }
    } finally {
      await anon.dispose();
    }
  });
});
