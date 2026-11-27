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

test.describe('Tier 2 — F8 Boundaries: Metrics & Revenue Arithmetic', () => {
  test('T2-F8-01: confirmedRevenue is always a finite non-negative number (never NaN or null)', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    try {
      await admin.loginAsAdmin();
      const metrics = (await admin.adminMetrics()).body!;
      expect(Number.isFinite(metrics.confirmedRevenue)).toBe(true);
      expect(metrics.confirmedRevenue).toBeGreaterThanOrEqual(0);
    } finally {
      await admin.dispose();
    }
  });

  test('T2-F8-02: Pendiente and Anulada reservations do NOT inflate confirmedRevenue', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload({ price: 400 }))).body!.room;
      cleanup.trackRoom(room.id);
      const guest = (await admin.adminCreateGuest(makeGuestRegistration())).body!.guest;
      cleanup.trackGuest(guest.id);

      const baseline = (await admin.adminMetrics()).body!;
      const pend = (
        await admin.adminCreateReservation({
          guestId: guest.id,
          roomId: room.id,
          entry: addDaysUtc(220, todayUtc()),
          exit: addDaysUtc(223, todayUtc()),
          status: 'Pendiente',
        })
      ).body!.reservation;
      cleanup.trackReservation(pend.id);

      const withPending = (await admin.adminMetrics()).body!;
      expect(withPending.confirmedRevenue).toBe(baseline.confirmedRevenue);

      await admin.adminUpdateReservation(pend.id, { status: 'Anulada', cancelReason: 'No paga' });
      const withCancelled = (await admin.adminMetrics()).body!;
      expect(withCancelled.confirmedRevenue).toBe(baseline.confirmedRevenue);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });

  test('T2-F8-03: Guest self-registration increments totalGuests by 1 immediately', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const before = (await admin.adminMetrics()).body!;
      const reg = await guestClient.register(makeGuestRegistration());
      expect(reg.status).toBe(201);
      cleanup.trackGuest(reg.body?.user.guestId);

      const after = (await admin.adminMetrics()).body!;
      expect(after.totalGuests).toBe(before.totalGuests + 1);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
  });

  test('T2-F8-04: Multi-night (3 nights) Confirmada reservation adds exact 3 * price to confirmedRevenue', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload({ price: 275 }))).body!.room;
      cleanup.trackRoom(room.id);
      const guest = (await admin.adminCreateGuest(makeGuestRegistration())).body!.guest;
      cleanup.trackGuest(guest.id);

      const before = (await admin.adminMetrics()).body!;
      const resv = (
        await admin.adminCreateReservation({
          guestId: guest.id,
          roomId: room.id,
          entry: addDaysUtc(225, todayUtc()),
          exit: addDaysUtc(228, todayUtc()),
          status: 'Confirmada',
        })
      ).body!.reservation;
      cleanup.trackReservation(resv.id);
      expect(resv.total).toBe(825);

      const after = (await admin.adminMetrics()).body!;
      expect(after.confirmedRevenue).toBe(before.confirmedRevenue + 825);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });

  test('T2-F8-05: Guest cancelling own active-today stay updates activeReservations and availableRooms immediately', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);
      const reg = await guestClient.register(makeGuestRegistration());
      cleanup.trackGuest(reg.body?.user.guestId);

      const resv = (
        await admin.adminCreateReservation({
          guestId: reg.body!.user.guestId,
          roomId: room.id,
          entry: todayUtc(),
          exit: addDaysUtc(2, todayUtc()),
          status: 'Confirmada',
        })
      ).body!.reservation;
      cleanup.trackReservation(resv.id);

      const during = (await admin.adminMetrics()).body!;
      expect((await guestClient.cancelMyReservation(resv.id)).status).toBe(200);
      const after = (await admin.adminMetrics()).body!;

      expect(after.activeReservations).toBe(during.activeReservations - 1);
      expect(after.availableRooms).toBe(during.availableRooms + 1);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
  });
});

test.describe('Tier 2 — F10 Boundaries: Guest CRUD & Delete Guards', () => {
  test('T2-F10-01: DELETE /api/admin/guests/[id] with Pendiente/Confirmada/En curso reservation returns 409', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);
      const guest = (await admin.adminCreateGuest(makeGuestRegistration())).body!.guest;
      cleanup.trackGuest(guest.id);

      const resv = (
        await admin.adminCreateReservation({
          guestId: guest.id,
          roomId: room.id,
          entry: addDaysUtc(230, todayUtc()),
          exit: addDaysUtc(232, todayUtc()),
          status: 'Pendiente',
        })
      ).body!.reservation;
      cleanup.trackReservation(resv.id);

      expect((await admin.adminDeleteGuest(guest.id)).status).toBe(409);

      await admin.adminUpdateReservation(resv.id, { status: 'Confirmada' });
      expect((await admin.adminDeleteGuest(guest.id)).status).toBe(409);

      await admin.adminUpdateReservation(resv.id, { status: 'En curso' });
      expect((await admin.adminDeleteGuest(guest.id)).status).toBe(409);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });

  test('T2-F10-02: DELETE /api/admin/guests/[id] with ONLY Anulada or Completada reservations succeeds (200)', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);
      const guest = (await admin.adminCreateGuest(makeGuestRegistration())).body!.guest;
      cleanup.trackGuest(guest.id);

      const resv = (
        await admin.adminCreateReservation({
          guestId: guest.id,
          roomId: room.id,
          entry: addDaysUtc(235, todayUtc()),
          exit: addDaysUtc(237, todayUtc()),
          status: 'Confirmada',
        })
      ).body!.reservation;
      cleanup.trackReservation(resv.id);

      await admin.adminUpdateReservation(resv.id, { status: 'Anulada', cancelReason: 'Libre' });
      expect((await admin.adminDeleteGuest(guest.id)).status).toBe(200);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });

  test('T2-F10-03: POST/PUT /api/admin/guests reject duplicate DNI/email (409) and invalid DNI (400)', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const g1 = makeGuestRegistration();
      const created1 = (await admin.adminCreateGuest(g1)).body!.guest;
      cleanup.trackGuest(created1.id);

      const g2 = makeGuestRegistration();
      const created2 = (await admin.adminCreateGuest(g2)).body!.guest;
      cleanup.trackGuest(created2.id);

      expect(
        (await admin.adminCreateGuest(makeGuestRegistration({ dni: g1.dni, email: uniqueEmail() })))
          .status,
      ).toBe(409);
      expect(
        (await admin.adminCreateGuest(makeGuestRegistration({ dni: uniqueDni(), email: g1.email })))
          .status,
      ).toBe(409);
      expect(
        (await admin.adminCreateGuest(makeGuestRegistration({ dni: '12345' }))).status,
      ).toBe(400);
      expect((await admin.adminUpdateGuest(created2.id, { dni: g1.dni })).status).toBe(409);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });

  test('T2-F10-04: PUT /api/admin/guests/[id] preserves guest.id and reservation guestId FK', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);
      const guest = (await admin.adminCreateGuest(makeGuestRegistration())).body!.guest;
      cleanup.trackGuest(guest.id);

      const resv = (
        await admin.adminCreateReservation({
          guestId: guest.id,
          roomId: room.id,
          entry: addDaysUtc(240, todayUtc()),
          exit: addDaysUtc(242, todayUtc()),
          status: 'Confirmada',
        })
      ).body!.reservation;
      cleanup.trackReservation(resv.id);

      const upd = await admin.adminUpdateGuest(guest.id, {
        name: 'Corregido',
        phone: '987654321',
      });
      expect(upd.status).toBe(200);
      expect(upd.body!.guest.id).toBe(guest.id);

      const after = (await admin.adminListReservations()).body!.reservations.find(
        (r) => r.id === resv.id,
      )!;
      expect(after.guestId).toBe(guest.id);
      expect(after.guestName).toContain('Corregido');
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });

  test('T2-F10-05: GET/PUT/DELETE /api/admin/guests/999999 returns 404 JSON', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    try {
      await admin.loginAsAdmin();
      for (const res of [
        await admin.rawGet('/api/admin/guests/999999'),
        await admin.adminUpdateGuest(999999, { name: 'None' }),
        await admin.adminDeleteGuest(999999),
      ]) {
        expect(res.status).toBe(404);
        expect(res.headers['content-type'] || '').toContain('application/json');
      }
    } finally {
      await admin.dispose();
    }
  });
});

test.describe('Tier 2 — F11 Boundaries: Room CRUD & Delete Guards', () => {
  test('T2-F11-01: DELETE /api/admin/rooms/[id] with active reservation returns 409', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);
      const guest = (await admin.adminCreateGuest(makeGuestRegistration())).body!.guest;
      cleanup.trackGuest(guest.id);

      const resv = (
        await admin.adminCreateReservation({
          guestId: guest.id,
          roomId: room.id,
          entry: addDaysUtc(245, todayUtc()),
          exit: addDaysUtc(247, todayUtc()),
          status: 'Confirmada',
        })
      ).body!.reservation;
      cleanup.trackReservation(resv.id);

      expect((await admin.adminDeleteRoom(room.id)).status).toBe(409);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });

  test('T2-F11-02: DELETE /api/admin/rooms/[id] with ONLY Anulada/Completada reservations returns 200', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);
      const guest = (await admin.adminCreateGuest(makeGuestRegistration())).body!.guest;
      cleanup.trackGuest(guest.id);

      const resv = (
        await admin.adminCreateReservation({
          guestId: guest.id,
          roomId: room.id,
          entry: addDaysUtc(250, todayUtc()),
          exit: addDaysUtc(252, todayUtc()),
          status: 'Confirmada',
        })
      ).body!.reservation;
      cleanup.trackReservation(resv.id);

      await admin.adminUpdateReservation(resv.id, { status: 'Completada' });
      expect((await admin.adminDeleteRoom(room.id)).status).toBe(200);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });

  test('T2-F11-03: POST /api/admin/rooms ignores spoofed available: true on Mantenimiento and rejects invalid price/capacity', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const maint = await admin.adminCreateRoom({
        ...makeRoomPayload({ status: 'Mantenimiento' }),
        available: true,
      });
      expect(maint.status).toBe(201);
      expect(maint.body!.room.available).toBe(false);
      cleanup.trackRoom(maint.body!.room.id);

      expect((await admin.adminCreateRoom(makeRoomPayload({ price: 0 }))).status).toBe(400);
      expect((await admin.adminCreateRoom(makeRoomPayload({ capacity: 0 }))).status).toBe(400);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });

  test('T2-F11-04: POST /api/admin/rooms rejects duplicate room number with 409', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const p = makeRoomPayload();
      const first = await admin.adminCreateRoom(p);
      expect(first.status).toBe(201);
      cleanup.trackRoom(first.body!.room.id);

      const dup = await admin.adminCreateRoom(makeRoomPayload({ number: p.number }));
      expect(dup.status).toBe(409);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });

  test('T2-F11-05: PUT/DELETE /api/admin/rooms/999999 returns 404 JSON', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    try {
      await admin.loginAsAdmin();
      for (const res of [
        await admin.adminUpdateRoom(999999, { price: 150 }),
        await admin.adminDeleteRoom(999999),
      ]) {
        expect(res.status).toBe(404);
        expect(res.headers['content-type'] || '').toContain('application/json');
      }
    } finally {
      await admin.dispose();
    }
  });
});
