import { expect, test } from '@playwright/test';
import { resolveTarget } from '../../config/targets.js';
import { ActorApiClient } from '../../helpers/api-client.js';
import {
  CleanupRegistry,
  makeGuestRegistration,
  makeRoomPayload,
  uniqueDni,
  uniqueEmail,
} from '../../helpers/data-factory.js';
import { addDaysUtc, todayUtc } from '../../helpers/dates.js';

test.describe('Tier 2 — F4 Boundaries: Registration Validation & Ownership', () => {
  test('T2-F4-01: Duplicate email on POST /api/auth/register returns 409', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const client1 = await ActorApiClient.create(target.apiURL);
    const client2 = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const g1 = makeGuestRegistration();

    try {
      await admin.loginAsAdmin();
      const r1 = await client1.register(g1);
      expect(r1.status).toBe(201);
      cleanup.trackGuest(r1.body?.user.guestId);

      const g2 = makeGuestRegistration({ email: g1.email, dni: uniqueDni() });
      const r2 = await client2.register(g2);
      expect(r2.status).toBe(409);
    } finally {
      await cleanup.cleanup(admin);
      await client1.dispose();
      await client2.dispose();
      await admin.dispose();
    }
  });

  test('T2-F4-02: Duplicate DNI on POST /api/auth/register returns 409 without creating partial user', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const client1 = await ActorApiClient.create(target.apiURL);
    const client2 = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const g1 = makeGuestRegistration();

    try {
      await admin.loginAsAdmin();
      const r1 = await client1.register(g1);
      expect(r1.status).toBe(201);
      cleanup.trackGuest(r1.body?.user.guestId);

      const g2 = makeGuestRegistration({ dni: g1.dni, email: uniqueEmail('dup-dni') });
      const r2 = await client2.register(g2);
      expect(r2.status).toBe(409);

      const guests = (await admin.adminListGuests()).body!.guests;
      expect(guests.some((x) => x.email === g2.email)).toBe(false);
    } finally {
      await cleanup.cleanup(admin);
      await client1.dispose();
      await client2.dispose();
      await admin.dispose();
    }
  });

  test('T2-F4-03: Invalid DNI, invalid email, invalid phone, or missing fields return 400 on register', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      for (const badDni of ['1234567', '123456789', '1234ABCD']) {
        const res = await anon.register(makeGuestRegistration({ dni: badDni }));
        expect(res.status, `DNI '${badDni}' must return 400`).toBe(400);
      }

      expect(
        (await anon.register(makeGuestRegistration({ email: 'not-an-email' }))).status,
      ).toBe(400);
      expect(
        (await anon.register(makeGuestRegistration({ phone: '12' }))).status,
      ).toBe(400);
      expect(
        (await anon.register({ email: uniqueEmail(), password: 'abc' })).status,
      ).toBe(400);
    } finally {
      await anon.dispose();
    }
  });

  test('T2-F4-04: Spoofed role: "admin" in register body is ignored and session gets 403 on /api/admin/metrics', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const client = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const payload = { ...makeGuestRegistration(), role: 'admin' };
      const reg = await client.register(payload);
      expect(reg.status).toBe(201);
      expect(reg.body?.user.role).toBe('guest');
      cleanup.trackGuest(reg.body?.user.guestId);

      const metrics = await client.adminMetrics();
      expect(metrics.status).toBe(403);
    } finally {
      await cleanup.cleanup(admin);
      await client.dispose();
      await admin.dispose();
    }
  });

  test('T2-F4-05: Spoofed guestId in POST /api/my/reservations is ignored; cross-guest cancel returns 403', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const guestA = await ActorApiClient.create(target.apiURL);
    const guestB = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const regA = await guestA.register(makeGuestRegistration());
      const regB = await guestB.register(makeGuestRegistration());
      cleanup.trackGuest(regA.body?.user.guestId);
      cleanup.trackGuest(regB.body?.user.guestId);

      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);

      const created = await guestA.createMyReservation({
        roomId: room.id,
        guestId: regB.body!.user.guestId, // spoofed
        entry: addDaysUtc(210, todayUtc()),
        exit: addDaysUtc(212, todayUtc()),
      });
      expect(created.status).toBe(201);
      expect(created.body!.reservation.guestId).toBe(regA.body!.user.guestId);
      cleanup.trackReservation(created.body!.reservation.id);

      const crossCancel = await guestB.cancelMyReservation(created.body!.reservation.id);
      expect(crossCancel.status).toBe(403);
    } finally {
      await cleanup.cleanup(admin);
      await guestA.dispose();
      await guestB.dispose();
      await admin.dispose();
    }
  });
});

test.describe('Tier 2 — F7 Boundaries: Auth & RBAC Matrix', () => {
  test('T2-F7-01: Unauthenticated requests to /api/my/reservations/* return 401', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      expect((await anon.getMyReservations()).status).toBe(401);
      expect(
        (
          await anon.createMyReservation({
            roomId: 1,
            entry: addDaysUtc(215, todayUtc()),
            exit: addDaysUtc(217, todayUtc()),
          })
        ).status,
      ).toBe(401);
      expect((await anon.cancelMyReservation(1)).status).toBe(401);
    } finally {
      await anon.dispose();
    }
  });

  test('T2-F7-02: Unauthenticated requests to ALL /api/admin/* endpoints return 401', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      expect((await anon.adminMetrics()).status).toBe(401);
      expect((await anon.adminListRooms()).status).toBe(401);
      expect((await anon.adminCreateRoom(makeRoomPayload())).status).toBe(401);
      expect((await anon.adminUpdateRoom(1, { price: 999 })).status).toBe(401);
      expect((await anon.adminDeleteRoom(1)).status).toBe(401);
      expect((await anon.adminListGuests()).status).toBe(401);
      expect((await anon.adminCreateGuest(makeGuestRegistration())).status).toBe(401);
      expect((await anon.adminUpdateGuest(1, { name: 'Hack' })).status).toBe(401);
      expect((await anon.adminDeleteGuest(1)).status).toBe(401);
      expect((await anon.adminListReservations()).status).toBe(401);
      expect((await anon.adminCreateReservation({ roomId: 1, guestId: 1 })).status).toBe(401);
      expect((await anon.adminUpdateReservation(1, { status: 'Anulada' })).status).toBe(401);
      expect((await anon.adminDeleteReservation(1)).status).toBe(401);
    } finally {
      await anon.dispose();
    }
  });

  test('T2-F7-03: Authenticated guest requests to ALL /api/admin/* endpoints return 403', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const reg = await guestClient.register(makeGuestRegistration());
      cleanup.trackGuest(reg.body?.user.guestId);

      expect((await guestClient.adminMetrics()).status).toBe(403);
      expect((await guestClient.adminListRooms()).status).toBe(403);
      expect((await guestClient.adminCreateRoom(makeRoomPayload())).status).toBe(403);
      expect((await guestClient.adminUpdateRoom(1, { price: 999 })).status).toBe(403);
      expect((await guestClient.adminDeleteRoom(1)).status).toBe(403);
      expect((await guestClient.adminListGuests()).status).toBe(403);
      expect((await guestClient.adminCreateGuest(makeGuestRegistration())).status).toBe(403);
      expect((await guestClient.adminUpdateGuest(1, { name: 'Hack' })).status).toBe(403);
      expect((await guestClient.adminDeleteGuest(1)).status).toBe(403);
      expect((await guestClient.adminListReservations()).status).toBe(403);
      expect((await guestClient.adminCreateReservation({ roomId: 1, guestId: 1 })).status).toBe(403);
      expect((await guestClient.adminUpdateReservation(1, { status: 'Anulada' })).status).toBe(403);
      expect((await guestClient.adminDeleteReservation(1)).status).toBe(403);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
  });

  test('T2-F7-04: Tampered/invalid session cookie returns unauthenticated on /me and 401 on /api/admin/metrics', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const tampered = await ActorApiClient.create(target.apiURL, {
      Cookie: 'descanso_session=tampered.invalid.signature; session=forged',
    });
    try {
      const me = await tampered.me();
      expect(me.status).toBe(200);
      expect(me.body?.authenticated).toBe(false);
      expect(me.body?.user).toBeNull();

      const metrics = await tampered.adminMetrics();
      expect(metrics.status).toBe(401);
    } finally {
      await tampered.dispose();
    }
  });

  test('T2-F7-05: Wrong password or unknown username on POST /api/auth/login returns 401 and sets no cookie', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const badPass = await anon.login('admin', 'wrong-password-e2e-999');
      expect(badPass.status).toBe(401);
      expect(badPass.setCookieHeaders.filter((c) => !/Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c))).toEqual([]);

      const unknownUser = await anon.login(`unknown.${Date.now()}@e2e.test`, 'SomePass!123');
      expect(unknownUser.status).toBe(401);
    } finally {
      await anon.dispose();
    }
  });
});
