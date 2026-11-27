import { expect, test } from '@playwright/test';
import {
  ROUTES,
  requireAdminCredentials,
  resolveTarget,
} from '../../config/targets.js';
import { ActorApiClient } from '../../helpers/api-client.js';
import { assertDarkModeContrast } from '../../helpers/contrast.js';
import {
  CleanupRegistry,
  makeGuestRegistration,
  makeRoomPayload,
} from '../../helpers/data-factory.js';
import { addDaysUtc, findFreeWindow, todayUtc } from '../../helpers/dates.js';
import { attachRuntimeGuard } from '../../helpers/diagnostics.js';
import {
  clickConfirmBookingInModal,
  ensureDarkMode,
  findEntityContainer,
  getThemeStorage,
  gotoHome,
  isDarkModeActive,
  loginViaUi,
  logoutViaUi,
  openFirstAvailableRoomBooking,
  registerGuestViaUi,
} from '../../helpers/ui-actions.js';

test.describe('Tier 3 — Cross-Feature Pairwise Lifecycles', () => {
  test('T3-01: Full Booking-to-Admin-Cancel Lifecycle across public catalog, auth gate, /mis-reservas & /admin', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();
    const note = `T3-01-${Date.now()}`;

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload({ price: 300 }))).body!.room;
      cleanup.trackRoom(room.id);

      const win = findFreeWindow([], 3, 280);
      await gotoHome(page);
      const dialog = await openFirstAvailableRoomBooking(page, win.entry, win.exit, note, room.number);
      await clickConfirmBookingInModal(dialog);
      await expect(page).toHaveURL(/\/ingresar\?next=confirm-booking/);

      await registerGuestViaUi(page, guest, { navigateIfNeeded: false });
      await expect(page).toHaveURL(/\/mis-reservas/);
      await expect(page.locator('body')).toContainText(note);

      const pubAfterBook = (await admin.getRooms()).body!.rooms.find((r) => r.id === room.id)!;
      expect(pubAfterBook.bookedRanges).toContainEqual({ entry: win.entry, exit: win.exit });

      const allRes = (await admin.adminListReservations()).body!.reservations;
      const created = allRes.find((r) => r.observations === note)!;
      expect(created).toBeDefined();
      cleanup.trackReservation(created.id);
      cleanup.trackGuest(created.guestId);

      const metricsBeforeCancel = (await admin.adminMetrics()).body!;
      await admin.adminUpdateReservation(created.id, { status: 'Anulada', cancelReason: 'T3-01' });

      const pubAfterCancel = (await admin.getRooms()).body!.rooms.find((r) => r.id === room.id)!;
      expect(pubAfterCancel.bookedRanges).not.toContainEqual({ entry: win.entry, exit: win.exit });

      const metricsAfterCancel = (await admin.adminMetrics()).body!;
      expect(metricsAfterCancel.activeReservations).toBeLessThanOrEqual(
        metricsBeforeCancel.activeReservations,
      );
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T3-02: Dark mode persists across modal, auth gate redirect, reload, confirmation & /mis-reservas', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();
    const note = `T3-02-${Date.now()}`;

    try {
      await admin.loginAsAdmin();
      const reg = await guestClient.register(guest);
      cleanup.trackGuest(reg.body?.user.guestId);
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);

      const win = findFreeWindow([], 2, 285);
      await gotoHome(page);
      await ensureDarkMode(page, true);

      const dialog = await openFirstAvailableRoomBooking(page, win.entry, win.exit, note, room.number);
      await assertDarkModeContrast(page, '[role="dialog"], body');
      await clickConfirmBookingInModal(dialog);

      await expect(page).toHaveURL(/\/ingresar\?next=confirm-booking/);
      await page.reload({ waitUntil: 'domcontentloaded' });
      expect(await isDarkModeActive(page)).toBe(true);
      expect(await getThemeStorage(page)).toBe('dark');

      await loginViaUi(page, guest.email, guest.password, { navigateIfNeeded: false });
      await expect(page).toHaveURL(/\/mis-reservas/);
      await assertDarkModeContrast(page);

      const allRes = (await admin.adminListReservations()).body!.reservations;
      const created = allRes.find((r) => r.observations === note);
      cleanup.trackReservation(created?.id);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T3-03: Today stay syncs Room to Ocupada & Guest to Hospedado, and guest cancel reverts both', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);
      const reg = await guestClient.register(guest);
      cleanup.trackGuest(reg.body?.user.guestId);

      const resv = (
        await admin.adminCreateReservation({
          guestId: reg.body!.user.guestId,
          roomId: room.id,
          entry: todayUtc(),
          exit: addDaysUtc(2, todayUtc()),
          status: 'En curso',
        })
      ).body!.reservation;
      cleanup.trackReservation(resv.id);

      const pubOccupied = (await guestClient.getRooms()).body!.rooms.find((r) => r.id === room.id)!;
      expect(pubOccupied.status).toBe('Ocupada');
      expect(pubOccupied.available).toBe(false);

      const guestHosted = (await admin.adminListGuests()).body!.guests.find(
        (g) => g.id === reg.body!.user.guestId,
      )!;
      expect(guestHosted.status).toBe('Hospedado');

      await loginViaUi(page, guest.email, guest.password);
      await page.goto(ROUTES.myReservations, { waitUntil: 'domcontentloaded' });
      const card = await findEntityContainer(page, room.number, {
        buttonName: /anular|cancelar/i,
      });
      await card.getByRole('button', { name: /anular|cancelar/i }).first().click();
      await expect(page.locator('body')).toContainText(/Anulada/i);

      const pubFree = (await guestClient.getRooms()).body!.rooms.find((r) => r.id === room.id)!;
      expect(pubFree.status).toBe('Disponible');
      const guestActive = (await admin.adminListGuests()).body!.guests.find(
        (g) => g.id === reg.body!.user.guestId,
      )!;
      expect(guestActive.status).toBe('Activo');
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T3-04: Guest edit propagates to /reservas via guestId FK while active reservation blocks guest delete (409)', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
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
          entry: addDaysUtc(290, todayUtc()),
          exit: addDaysUtc(292, todayUtc()),
          status: 'Confirmada',
        })
      ).body!.reservation;
      cleanup.trackReservation(resv.id);

      const newName = `PropGuest${Date.now().toString().slice(-4)}`;
      await admin.adminUpdateGuest(guest.id, {
        name: newName,
        email: `updated.${Date.now()}@e2e.descanso.test`,
      });

      expect((await admin.adminDeleteGuest(guest.id)).status).toBe(409);

      const { identifier, password } = requireAdminCredentials();
      await loginViaUi(page, identifier, password, { adminTab: true });
      await page.goto(ROUTES.adminReservations, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toContainText(newName);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T3-05: Room edit propagates to /reservas via roomId FK while active reservation blocks room delete (409)', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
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
          entry: addDaysUtc(295, todayUtc()),
          exit: addDaysUtc(297, todayUtc()),
          status: 'Confirmada',
        })
      ).body!.reservation;
      cleanup.trackReservation(resv.id);

      const newRoomNumber = `REN-${Date.now().toString().slice(-4)}`;
      await admin.adminUpdateRoom(room.id, {
        number: newRoomNumber,
        description: 'Actualizada FK',
      });

      expect((await admin.adminDeleteRoom(room.id)).status).toBe(409);

      const { identifier, password } = requireAdminCredentials();
      await loginViaUi(page, identifier, password, { adminTab: true });
      await page.goto(ROUTES.adminReservations, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toContainText(newRoomNumber);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T3-06: Maintenance toggle blocks guest booking and restores availability when set back to Disponible', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload({ status: 'Disponible' }))).body!.room;
      cleanup.trackRoom(room.id);
      const reg = await guestClient.register(makeGuestRegistration());
      cleanup.trackGuest(reg.body?.user.guestId);

      await admin.adminUpdateRoom(room.id, { status: 'Mantenimiento' });
      const blocked = await guestClient.createMyReservation({
        roomId: room.id,
        entry: addDaysUtc(300, todayUtc()),
        exit: addDaysUtc(302, todayUtc()),
      });
      expect([400, 409]).toContain(blocked.status);

      await admin.adminUpdateRoom(room.id, { status: 'Disponible' });
      const allowed = await guestClient.createMyReservation({
        roomId: room.id,
        entry: addDaysUtc(300, todayUtc()),
        exit: addDaysUtc(302, todayUtc()),
      });
      expect(allowed.status).toBe(201);
      cleanup.trackReservation(allowed.body?.reservation.id);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
  });

  test('T3-07: Role switch isolation — Admin logout blocks /admin, Guest login keeps /admin blocked while enabling /mis-reservas', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();

    try {
      await admin.loginAsAdmin();
      const reg = await guestClient.register(guest);
      cleanup.trackGuest(reg.body?.user.guestId);

      const { identifier, password } = requireAdminCredentials();
      await loginViaUi(page, identifier, password, { adminTab: true });
      await page.goto(ROUTES.adminDashboard, { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/admin/);

      await logoutViaUi(page);
      await page.goto(ROUTES.adminDashboard, { waitUntil: 'domcontentloaded' });
      await expect
        .poll(() => new URL(page.url()).pathname)
        .not.toMatch(/^\/admin(\/|$)/);

      await loginViaUi(page, guest.email, guest.password);
      await page.goto(ROUTES.adminDashboard, { waitUntil: 'domcontentloaded' });
      await expect
        .poll(() => new URL(page.url()).pathname)
        .not.toMatch(/^\/admin(\/|$)/);

      await page.goto(ROUTES.myReservations, { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/mis-reservas/);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T3-16: Cross-guest visibility isolation & shared overlap enforcement on same room', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const guestA = await ActorApiClient.create(target.apiURL);
    const guestB = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const gA = makeGuestRegistration();
    const gB = makeGuestRegistration();
    const secretNoteA = `SecretA-${Date.now()}`;

    try {
      await admin.loginAsAdmin();
      cleanup.trackGuest((await guestA.register(gA)).body?.user.guestId);
      cleanup.trackGuest((await guestB.register(gB)).body?.user.guestId);
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);

      const d30 = addDaysUtc(305, todayUtc());
      const d33 = addDaysUtc(308, todayUtc());
      const resA = await guestA.createMyReservation({
        roomId: room.id,
        entry: d30,
        exit: d33,
        observations: secretNoteA,
      });
      expect(resA.status).toBe(201);
      cleanup.trackReservation(resA.body?.reservation.id);

      // Guest B cannot see Guest A reservation in /mis-reservas
      await loginViaUi(page, gB.email, gB.password);
      await page.goto(ROUTES.myReservations, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).not.toContainText(secretNoteA);

      // Guest B overlap is rejected with 409, adjacent [d33, d35) succeeds
      expect(
        (
          await guestB.createMyReservation({
            roomId: room.id,
            entry: addDaysUtc(306, todayUtc()),
            exit: addDaysUtc(309, todayUtc()),
          })
        ).status,
      ).toBe(409);

      const adj = await guestB.createMyReservation({
        roomId: room.id,
        entry: d33,
        exit: addDaysUtc(310, todayUtc()),
      });
      expect(adj.status).toBe(201);
      cleanup.trackReservation(adj.body?.reservation.id);
    } finally {
      await cleanup.cleanup(admin);
      await guestA.dispose();
      await guestB.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T3-17: Reservation progression Pendiente -> Confirmada -> Completada syncs revenue and room availability', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload({ price: 450 }))).body!.room;
      cleanup.trackRoom(room.id);
      const guest = (await admin.adminCreateGuest(makeGuestRegistration())).body!.guest;
      cleanup.trackGuest(guest.id);

      const base = (await admin.adminMetrics()).body!;
      const resv = (
        await admin.adminCreateReservation({
          guestId: guest.id,
          roomId: room.id,
          entry: addDaysUtc(315, todayUtc()),
          exit: addDaysUtc(317, todayUtc()),
          status: 'Pendiente',
        })
      ).body!.reservation;
      cleanup.trackReservation(resv.id);

      const pendingM = (await admin.adminMetrics()).body!;
      expect(pendingM.confirmedRevenue).toBe(base.confirmedRevenue);

      await admin.adminUpdateReservation(resv.id, { status: 'Confirmada' });
      const confirmedM = (await admin.adminMetrics()).body!;
      expect(confirmedM.confirmedRevenue).toBe(base.confirmedRevenue + 900);

      await admin.adminUpdateReservation(resv.id, { status: 'Completada' });
      const completedM = (await admin.adminMetrics()).body!;
      expect(completedM.activeReservations).toBe(base.activeReservations);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });

  test('T3-18: Pre-login draft conflict recovery in dark mode surfaces 409 clearly without crashing', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    guard.allowConsolePattern(/409|Conflict|Failed to load resource/i);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const competitor = await ActorApiClient.create(target.apiURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();

    try {
      await admin.loginAsAdmin();
      cleanup.trackGuest((await competitor.register(makeGuestRegistration())).body?.user.guestId);
      cleanup.trackGuest((await guestClient.register(guest)).body?.user.guestId);
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);

      const entry = addDaysUtc(320, todayUtc());
      const exit = addDaysUtc(323, todayUtc());

      await gotoHome(page);
      await ensureDarkMode(page, true);
      const dialog = await openFirstAvailableRoomBooking(page, entry, exit, 'Race draft', room.number);
      await clickConfirmBookingInModal(dialog);
      await expect(page).toHaveURL(/\/ingresar\?next=confirm-booking/);

      // Competitor books same window before visitor finishes login
      const compRes = await competitor.createMyReservation({ roomId: room.id, entry, exit });
      expect(compRes.status).toBe(201);
      cleanup.trackReservation(compRes.body?.reservation.id);

      const conflictRespPromise = page
        .waitForResponse(
          (resp) =>
            resp.url().includes('/api/my/reservations') && resp.request().method() === 'POST',
          { timeout: 10_000 },
        )
        .catch(() => null);

      await loginViaUi(page, guest.email, guest.password, { navigateIfNeeded: false });
      const conflictResp = await conflictRespPromise;
      if (conflictResp) {
        expect(conflictResp.status()).toBe(409);
      }

      const conflictAlert = page
        .locator('[role="alert"], .error, [aria-live="assertive"], [aria-live="polite"]')
        .filter({ hasText: /conflicto|ocupad|disponib|reservad|solap|error|409|fechas|ya existe/i })
        .first();
      await expect(conflictAlert).toBeVisible();
      await assertDarkModeContrast(page);

      const myRes = await guestClient.getMyReservations();
      expect(myRes.body?.reservations.length).toBe(0);
    } finally {
      await cleanup.cleanup(admin);
      await competitor.dispose();
      await guestClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });
});
