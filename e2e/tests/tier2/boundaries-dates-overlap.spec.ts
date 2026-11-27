import { expect, test } from '@playwright/test';
import { ROUTES, resolveTarget } from '../../config/targets.js';
import { ActorApiClient } from '../../helpers/api-client.js';
import {
  CleanupRegistry,
  makeGuestRegistration,
  makeRoomPayload,
} from '../../helpers/data-factory.js';
import { addDaysUtc, todayUtc } from '../../helpers/dates.js';
import { attachRuntimeGuard } from '../../helpers/diagnostics.js';
import { findEntityContainer, gotoHome, loginViaUi } from '../../helpers/ui-actions.js';

test.describe('Tier 2 — F2 Boundaries: Catalog & Availability Edge Cases', () => {
  test('T2-F2-01: XSS payload in reservation observations renders as escaped text in /mis-reservas', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();
    const xssPayload = '<script>window.__xss=1</script><img src=x onerror="window.__xss=2">';

    try {
      await admin.loginAsAdmin();
      const reg = await guestClient.register(guest);
      cleanup.trackGuest(reg.body?.user.guestId);
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);

      const resv = await guestClient.createMyReservation({
        roomId: room.id,
        entry: addDaysUtc(150, todayUtc()),
        exit: addDaysUtc(152, todayUtc()),
        observations: xssPayload,
      });
      expect(resv.status).toBe(201);
      cleanup.trackReservation(resv.body?.reservation.id);

      await loginViaUi(page, guest.email, guest.password);
      await page.goto(ROUTES.myReservations, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toContainText('<script>window.__xss=1</script>');
      const xssTriggered = await page.evaluate(
        () => (window as unknown as { __xss?: number }).__xss,
      );
      expect(xssTriggered).toBeUndefined();
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T2-F2-02: GET /api/rooms excludes Anulada and Completada reservations from bookedRanges', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const anon = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);
      const guest = (await admin.adminCreateGuest(makeGuestRegistration())).body!.guest;
      cleanup.trackGuest(guest.id);

      const e1 = addDaysUtc(155, todayUtc());
      const x1 = addDaysUtc(157, todayUtc());
      const r1 = (
        await admin.adminCreateReservation({
          guestId: guest.id,
          roomId: room.id,
          entry: e1,
          exit: x1,
          status: 'Confirmada',
        })
      ).body!.reservation;
      cleanup.trackReservation(r1.id);
      await admin.adminUpdateReservation(r1.id, { status: 'Anulada', cancelReason: 'Test' });

      const e2 = addDaysUtc(160, todayUtc());
      const x2 = addDaysUtc(162, todayUtc());
      const r2 = (
        await admin.adminCreateReservation({
          guestId: guest.id,
          roomId: room.id,
          entry: e2,
          exit: x2,
          status: 'Confirmada',
        })
      ).body!.reservation;
      cleanup.trackReservation(r2.id);
      await admin.adminUpdateReservation(r2.id, { status: 'Completada' });

      const pubRoom = (await anon.getRooms()).body!.rooms.find((r) => r.id === room.id)!;
      expect(pubRoom.bookedRanges).toEqual([]);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
      await anon.dispose();
    }
  });

  test('T2-F2-03: GET /api/rooms?entry=X&exit=Y treats overlapping as unavailable and back-to-back as available', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const anon = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);
      const guest = (await admin.adminCreateGuest(makeGuestRegistration())).body!.guest;
      cleanup.trackGuest(guest.id);

      const d10 = addDaysUtc(165, todayUtc());
      const d13 = addDaysUtc(168, todayUtc());
      const resv = (
        await admin.adminCreateReservation({
          guestId: guest.id,
          roomId: room.id,
          entry: d10,
          exit: d13,
          status: 'Confirmada',
        })
      ).body!.reservation;
      cleanup.trackReservation(resv.id);

      const overlap = (
        await anon.getRooms({ entry: addDaysUtc(166, todayUtc()), exit: addDaysUtc(169, todayUtc()) })
      ).body!.rooms.find((r) => r.id === room.id)!;
      expect(overlap.availableForRange ?? overlap.available).toBe(false);

      const backToBackAfter = (
        await anon.getRooms({ entry: d13, exit: addDaysUtc(170, todayUtc()) })
      ).body!.rooms.find((r) => r.id === room.id)!;
      expect(backToBackAfter.availableForRange ?? backToBackAfter.available).toBe(true);

      const backToBackBefore = (
        await anon.getRooms({ entry: addDaysUtc(163, todayUtc()), exit: d10 })
      ).body!.rooms.find((r) => r.id === room.id)!;
      expect(backToBackBefore.availableForRange ?? backToBackBefore.available).toBe(true);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
      await anon.dispose();
    }
  });

  test('T2-F2-04: Mantenimiento room prevents booking submission in public UI', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (
        await admin.adminCreateRoom(makeRoomPayload({ status: 'Mantenimiento' }))
      ).body!.room;
      cleanup.trackRoom(room.id);

      await gotoHome(page);
      const catalog = page.locator('#habitaciones');
      const card = await findEntityContainer(catalog, room.number, {
        buttonName: /reservar|seleccionar|no disponible|mantenimiento|ver|detalles/i,
        expectedText: /Mantenimiento/i,
        allowNoButtonFallback: true,
      });
      await expect(card).toBeVisible();
      await expect(card).toContainText(/Mantenimiento/i);

      const actionBtn = card.getByRole('button', {
        name: /reservar|seleccionar|no disponible|mantenimiento/i,
      });
      if ((await actionBtn.count()) > 0) {
        if (await actionBtn.first().isEnabled()) {
          await actionBtn.first().click();
          const dialog = page.getByRole('dialog').first();
          if ((await dialog.count()) > 0 && (await dialog.isVisible().catch(() => false))) {
            const confirmBtn = dialog.getByRole('button', { name: /confirmar reserva/i }).first();
            const isBlocked = (await confirmBtn.count()) === 0 || (await confirmBtn.isDisabled());
            expect(isBlocked || /mantenimiento|no disponible/i.test(await dialog.innerText())).toBe(true);
          } else {
            await expect(page).not.toHaveURL(/\/ingresar\?next=confirm-booking/);
            await expect(card).toContainText(/Mantenimiento|No disponible/i);
          }
        } else {
          await expect(actionBtn.first()).toBeDisabled();
        }
      } else {
        await expect(card).toContainText(/Mantenimiento|No disponible/i);
        await expect(
          card.locator('button:not([disabled])').filter({ hasText: /reservar|seleccionar/i }),
        ).toHaveCount(0);
      }
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T2-F2-05: GET /api/rooms with past or inverted dates never returns 500', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const res = await anon.getRooms({ entry: '2020-01-01', exit: '2019-12-31' });
      expect(res.status).toBeLessThan(500);
      expect(res.headers['content-type'] || '').toContain('application/json');
    } finally {
      await anon.dispose();
    }
  });
});

test.describe('Tier 2 — F9 Boundaries: R1 Dates, Overlaps & Status Sync', () => {
  test('T2-F9-01: Past entry date (yesterdayUtc) is rejected with 400 on /api/my/reservations and /api/admin/reservations', async ({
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

      const yesterday = addDaysUtc(-1, todayUtc());
      const tomorrow = addDaysUtc(1, todayUtc());

      const myRes = await guestClient.createMyReservation({
        roomId: room.id,
        entry: yesterday,
        exit: tomorrow,
      });
      expect(myRes.status).toBe(400);

      const adminRes = await admin.adminCreateReservation({
        guestId: reg.body!.user.guestId,
        roomId: room.id,
        entry: yesterday,
        exit: tomorrow,
        status: 'Confirmada',
      });
      expect(adminRes.status).toBe(400);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
  });

  test('T2-F9-02: Zero-night (exit == entry) and negative-night (exit < entry) bookings are rejected with 400', async ({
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

      const d20 = addDaysUtc(175, todayUtc());
      const d18 = addDaysUtc(173, todayUtc());

      expect(
        (await guestClient.createMyReservation({ roomId: room.id, entry: d20, exit: d20 })).status,
      ).toBe(400);
      expect(
        (await guestClient.createMyReservation({ roomId: room.id, entry: d20, exit: d18 })).status,
      ).toBe(400);
      expect(
        (
          await admin.adminCreateReservation({
            guestId: reg.body!.user.guestId,
            roomId: room.id,
            entry: d20,
            exit: d20,
            status: 'Pendiente',
          })
        ).status,
      ).toBe(400);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
  });

  test('T2-F9-03: Back-to-back bookings [D+10, D+12) and [D+12, D+15) on the same room are BOTH allowed (201)', async ({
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

      const r1 = await guestClient.createMyReservation({
        roomId: room.id,
        entry: addDaysUtc(180, todayUtc()),
        exit: addDaysUtc(182, todayUtc()),
      });
      expect(r1.status).toBe(201);
      cleanup.trackReservation(r1.body?.reservation.id);

      const r2 = await guestClient.createMyReservation({
        roomId: room.id,
        entry: addDaysUtc(182, todayUtc()),
        exit: addDaysUtc(185, todayUtc()),
      });
      expect(r2.status).toBe(201);
      cleanup.trackReservation(r2.body?.reservation.id);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
  });

  test('T2-F9-04: Partial, contained, and identical overlaps return 409, while overlapping Anulada succeeds (201)', async ({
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

      const d10 = addDaysUtc(190, todayUtc());
      const d13 = addDaysUtc(193, todayUtc());
      const base = await guestClient.createMyReservation({
        roomId: room.id,
        entry: d10,
        exit: d13,
      });
      expect(base.status).toBe(201);
      cleanup.trackReservation(base.body?.reservation.id);

      // Partial overlap
      expect(
        (
          await guestClient.createMyReservation({
            roomId: room.id,
            entry: addDaysUtc(191, todayUtc()),
            exit: addDaysUtc(194, todayUtc()),
          })
        ).status,
      ).toBe(409);

      // Contained overlap
      expect(
        (
          await guestClient.createMyReservation({
            roomId: room.id,
            entry: addDaysUtc(191, todayUtc()),
            exit: addDaysUtc(192, todayUtc()),
          })
        ).status,
      ).toBe(409);

      // Identical range
      expect(
        (await guestClient.createMyReservation({ roomId: room.id, entry: d10, exit: d13 })).status,
      ).toBe(409);

      // Cancel and retry exact range -> 201
      expect((await guestClient.cancelMyReservation(base.body!.reservation.id)).status).toBe(200);
      const retry = await guestClient.createMyReservation({ roomId: room.id, entry: d10, exit: d13 });
      expect(retry.status).toBe(201);
      cleanup.trackReservation(retry.body?.reservation.id);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
  });

  test('T2-F9-05: Booking Mantenimiento room or missing FK fails, and future vs active-today status sync works', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const maintRoom = (
        await admin.adminCreateRoom(makeRoomPayload({ status: 'Mantenimiento' }))
      ).body!.room;
      cleanup.trackRoom(maintRoom.id);
      const availRoom = (
        await admin.adminCreateRoom(makeRoomPayload({ status: 'Disponible' }))
      ).body!.room;
      cleanup.trackRoom(availRoom.id);
      const reg = await guestClient.register(makeGuestRegistration());
      cleanup.trackGuest(reg.body?.user.guestId);

      // Mantenimiento rejected
      const maintAttempt = await guestClient.createMyReservation({
        roomId: maintRoom.id,
        entry: addDaysUtc(195, todayUtc()),
        exit: addDaysUtc(197, todayUtc()),
      });
      expect([400, 409]).toContain(maintAttempt.status);

      // Non-existent roomId rejected
      const missingRoomAttempt = await guestClient.createMyReservation({
        roomId: 999999,
        entry: addDaysUtc(195, todayUtc()),
        exit: addDaysUtc(197, todayUtc()),
      });
      expect([400, 404]).toContain(missingRoomAttempt.status);

      // Future Confirmada keeps room Disponible
      const futureRes = await admin.adminCreateReservation({
        guestId: reg.body!.user.guestId,
        roomId: availRoom.id,
        entry: addDaysUtc(200, todayUtc()),
        exit: addDaysUtc(202, todayUtc()),
        status: 'Confirmada',
      });
      expect(futureRes.status).toBe(201);
      cleanup.trackReservation(futureRes.body?.reservation.id);

      const roomFuture = (await admin.adminListRooms()).body!.rooms.find((r) => r.id === availRoom.id)!;
      expect(roomFuture.status).toBe('Disponible');

      // Active today Confirmada flips room to Ocupada and guest to Hospedado
      const todayRes = await admin.adminCreateReservation({
        guestId: reg.body!.user.guestId,
        roomId: availRoom.id,
        entry: todayUtc(),
        exit: addDaysUtc(2, todayUtc()),
        status: 'Confirmada',
      });
      expect(todayRes.status).toBe(201);
      cleanup.trackReservation(todayRes.body?.reservation.id);

      const roomToday = (await admin.adminListRooms()).body!.rooms.find((r) => r.id === availRoom.id)!;
      expect(roomToday.status).toBe('Ocupada');
      const guestToday = (await admin.adminListGuests()).body!.guests.find(
        (g) => g.id === reg.body!.user.guestId,
      )!;
      expect(guestToday.status).toBe('Hospedado');
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
  });
});
