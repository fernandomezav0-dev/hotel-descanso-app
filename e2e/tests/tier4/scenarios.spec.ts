import { expect, test } from '@playwright/test';
import {
  ADMIN_ONLY_ROUTES,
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
import { captureSkeletonsDuringNavigation } from '../../helpers/skeletons.js';
import {
  clickConfirmBookingInModal,
  ensureDarkMode,
  findEntityContainer,
  gotoHome,
  isDarkModeActive,
  loginViaUi,
  logoutViaUi,
  openFirstAvailableRoomBooking,
  registerGuestViaUi,
} from '../../helpers/ui-actions.js';

test.describe('Tier 4 — Real-World Application Scenarios', () => {
  test('T4-01: First-Time Traveler Books from Scratch (Dark Mode + Pre-Login Draft + Register + Reload Persist)', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();
    const note = `Llegada tarde T4-01 ${Date.now()}`;

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload({ price: 340 }))).body!.room;
      cleanup.trackRoom(room.id);

      await gotoHome(page);
      await page.goto(ROUTES.about, { waitUntil: 'domcontentloaded' });
      await ensureDarkMode(page, true);

      await page.goto('/#habitaciones', { waitUntil: 'domcontentloaded' });
      const win = findFreeWindow([], 3, 340);
      const dialog = await openFirstAvailableRoomBooking(page, win.entry, win.exit, note, room.number);
      await clickConfirmBookingInModal(dialog);

      await expect(page).toHaveURL(/\/ingresar\?next=confirm-booking/);
      await registerGuestViaUi(page, guest, { navigateIfNeeded: false });

      await expect(page).toHaveURL(/\/mis-reservas/);
      await expect(page.locator('body')).toContainText(note);
      await page.reload({ waitUntil: 'domcontentloaded' });

      expect(await isDarkModeActive(page)).toBe(true);
      await expect(page.locator('body')).toContainText(note);

      const created = (await admin.adminListReservations()).body!.reservations.find(
        (r) => r.observations === note,
      );
      expect(created).toBeDefined();
      cleanup.trackReservation(created?.id);
      cleanup.trackGuest(created?.guestId);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T4-02: Returning Guest Books Back-to-Back & Cancels One', async ({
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
      const reg = await guestClient.register(guest);
      cleanup.trackGuest(reg.body?.user.guestId);
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);

      const d60 = addDaysUtc(350, todayUtc());
      const d62 = addDaysUtc(352, todayUtc());
      const d64 = addDaysUtc(354, todayUtc());

      const r1 = await guestClient.createMyReservation({
        roomId: room.id,
        entry: d60,
        exit: d62,
        observations: 'Stay-1',
      });
      const r2 = await guestClient.createMyReservation({
        roomId: room.id,
        entry: d62,
        exit: d64,
        observations: 'Stay-2',
      });
      expect(r1.status).toBe(201);
      expect(r2.status).toBe(201);
      cleanup.trackReservation(r1.body?.reservation.id);
      cleanup.trackReservation(r2.body?.reservation.id);

      await loginViaUi(page, guest.email, guest.password);
      await page.goto(ROUTES.myReservations, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toContainText('Stay-1');
      await expect(page.locator('body')).toContainText('Stay-2');

      const card1 = await findEntityContainer(page, 'Stay-1', {
        buttonName: /anular|cancelar/i,
      });
      await card1.getByRole('button', { name: /anular|cancelar/i }).first().click();
      await expect(page.locator('body')).toContainText(/Anulada/i);

      const freed = (await guestClient.getRooms({ entry: d60, exit: d62 })).body!.rooms.find(
        (r) => r.id === room.id,
      )!;
      expect(freed.availableForRange ?? freed.available).toBe(true);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T4-03: Hotel Receptionist Check-In & Check-Out Shift (En curso -> Ocupada/Hospedado -> Completada)', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload({ price: 380 }))).body!.room;
      cleanup.trackRoom(room.id);
      const guest = (await admin.adminCreateGuest(makeGuestRegistration())).body!.guest;
      cleanup.trackGuest(guest.id);

      const { identifier, password } = requireAdminCredentials();
      await loginViaUi(page, identifier, password, { adminTab: true });
      await page.goto(ROUTES.adminDashboard, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toContainText('Reservas activas');

      const resv = (
        await admin.adminCreateReservation({
          guestId: guest.id,
          roomId: room.id,
          entry: todayUtc(),
          exit: addDaysUtc(2, todayUtc()),
          status: 'En curso',
        })
      ).body!.reservation;
      cleanup.trackReservation(resv.id);

      await page.goto(ROUTES.adminRooms, { waitUntil: 'domcontentloaded' });
      const roomRow = await findEntityContainer(page, room.number, {
        expectedText: /Disponible|Ocupada|Mantenimiento/i,
      });
      await expect(roomRow).toContainText(/Ocupada/i);

      await page.goto(ROUTES.adminGuests, { waitUntil: 'domcontentloaded' });
      const guestRow = await findEntityContainer(page, guest.dni, {
        expectedText: /Activo|Hospedado/i,
      });
      await expect(guestRow).toContainText(/Hospedado/i);

      await admin.adminUpdateReservation(resv.id, { status: 'Completada' });
      await page.goto(ROUTES.adminRooms, { waitUntil: 'domcontentloaded' });
      const updatedRoomRow = await findEntityContainer(page, room.number, {
        expectedText: /Disponible|Ocupada|Mantenimiento/i,
      });
      await expect(updatedRoomRow).toContainText(/Disponible/i);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T4-04: Room Renovation & Catalog Maintenance (create -> Mantenimiento block -> edit price -> restore)', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload({ price: 290 }))).body!.room;
      cleanup.trackRoom(room.id);
      const reg = await guestClient.register(makeGuestRegistration());
      cleanup.trackGuest(reg.body?.user.guestId);

      await gotoHome(page);
      await expect(page.locator('#habitaciones')).toContainText(room.number);

      await admin.adminUpdateRoom(room.id, { status: 'Mantenimiento' });
      const blocked = await guestClient.createMyReservation({
        roomId: room.id,
        entry: addDaysUtc(360, todayUtc()),
        exit: addDaysUtc(362, todayUtc()),
      });
      expect([400, 409]).toContain(blocked.status);

      await admin.adminUpdateRoom(room.id, { status: 'Disponible', price: 425 });
      const booked = await guestClient.createMyReservation({
        roomId: room.id,
        entry: addDaysUtc(360, todayUtc()),
        exit: addDaysUtc(362, todayUtc()),
      });
      expect(booked.status).toBe(201);
      expect(booked.body!.reservation.total).toBe(850);
      cleanup.trackReservation(booked.body?.reservation.id);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T4-05: Double-Booking Prevention Under Competing Guests (409 recovery -> shifted dates succeed)', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    guard.allowConsolePattern(/409|Conflict|Failed to load resource/i);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const guestA = await ActorApiClient.create(target.apiURL);
    const guestB = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const gB = makeGuestRegistration();

    try {
      await admin.loginAsAdmin();
      cleanup.trackGuest((await guestA.register(makeGuestRegistration())).body?.user.guestId);
      cleanup.trackGuest((await guestB.register(gB)).body?.user.guestId);
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);

      const d70 = addDaysUtc(370, todayUtc());
      const d74 = addDaysUtc(374, todayUtc());
      const resA = await guestA.createMyReservation({ roomId: room.id, entry: d70, exit: d74 });
      expect(resA.status).toBe(201);
      cleanup.trackReservation(resA.body?.reservation.id);

      // Guest B attempts overlapping [d72, d75)
      const conflictRes = await guestB.createMyReservation({
        roomId: room.id,
        entry: addDaysUtc(372, todayUtc()),
        exit: addDaysUtc(375, todayUtc()),
      });
      expect(conflictRes.status).toBe(409);

      // Guest B shifts to non-overlapping [d74, d76) via UI
      await gotoHome(page);
      const dialog = await openFirstAvailableRoomBooking(
        page,
        d74,
        addDaysUtc(376, todayUtc()),
        'Turno desplazado T4-05',
        room.number,
      );
      await clickConfirmBookingInModal(dialog);
      await loginViaUi(page, gB.email, gB.password, { navigateIfNeeded: false });
      await expect(page).toHaveURL(/\/mis-reservas/);
      await expect(page.locator('body')).toContainText('Turno desplazado T4-05');

      const createdB = (await admin.adminListReservations()).body!.reservations.find(
        (r) => r.observations === 'Turno desplazado T4-05',
      );
      cleanup.trackReservation(createdB?.id);
    } finally {
      await cleanup.cleanup(admin);
      await guestA.dispose();
      await guestB.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T4-06: Guest Profile Correction Without Breaking Historical/Active Reservation Links', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration({ name: 'TypoNmae' });

    try {
      await admin.loginAsAdmin();
      const reg = await guestClient.register(guest);
      const guestId = reg.body!.user.guestId!;
      cleanup.trackGuest(guestId);
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);

      const resv = (
        await guestClient.createMyReservation({
          roomId: room.id,
          entry: addDaysUtc(380, todayUtc()),
          exit: addDaysUtc(382, todayUtc()),
          observations: 'Perfil corregido T4-06',
        })
      ).body!.reservation;
      cleanup.trackReservation(resv.id);

      await admin.adminUpdateGuest(guestId, { name: 'NombreCorregido', phone: '999888777' });

      await loginViaUi(page, guest.email, guest.password);
      await page.goto(ROUTES.myReservations, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toContainText('Perfil corregido T4-06');

      const adminRes = (await admin.adminListReservations()).body!.reservations.find(
        (r) => r.id === resv.id,
      )!;
      expect(adminRes.guestId).toBe(guestId);
      expect(adminRes.guestName).toContain('NombreCorregido');
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T4-07: Security Audit Simulation (Unauthorized Access Sweep across routes, UI & APIs)', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const guestA = await ActorApiClient.create(target.apiURL);
    const guestB = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const gB = makeGuestRegistration();

    try {
      await admin.loginAsAdmin();
      cleanup.trackGuest((await guestA.register(makeGuestRegistration())).body?.user.guestId);
      cleanup.trackGuest((await guestB.register(gB)).body?.user.guestId);
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);

      const resA = (
        await guestA.createMyReservation({
          roomId: room.id,
          entry: addDaysUtc(385, todayUtc()),
          exit: addDaysUtc(387, todayUtc()),
        })
      ).body!.reservation;
      cleanup.trackReservation(resA.id);

      // Anonymous sweep
      for (const route of ADMIN_ONLY_ROUTES) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await expect
          .poll(() => new URL(page.url()).pathname)
          .not.toMatch(new RegExp(`^${route}(/|$)`));
      }
      await page.goto(ROUTES.auth, { waitUntil: 'domcontentloaded' });
      expect(await page.locator('body').innerText()).not.toMatch(/admin123/i);

      // Logged-in guest B sweep
      await loginViaUi(page, gB.email, gB.password);
      for (const route of ADMIN_ONLY_ROUTES) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await expect
          .poll(() => new URL(page.url()).pathname)
          .not.toMatch(new RegExp(`^${route}(/|$)`));
      }
      expect((await guestB.adminMetrics()).status).toBe(403);
      expect((await guestB.cancelMyReservation(resA.id)).status).toBe(403);
    } finally {
      await cleanup.cleanup(admin);
      await guestA.dispose();
      await guestB.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T4-08: Mobile Responsive Dark-Mode Booking Journey (375x812)', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();
    const note = `MobileDark-${Date.now()}`;

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);

      await page.setViewportSize({ width: 375, height: 812 });
      const skel = await captureSkeletonsDuringNavigation(page, '**/api/rooms**', async () => {
        await page.goto(ROUTES.home, { waitUntil: 'domcontentloaded' });
      });
      expect(skel.sawSkeleton).toBe(true);

      await ensureDarkMode(page, true);
      await assertDarkModeContrast(page);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(2);

      const win = findFreeWindow([], 2, 390);
      const dialog = await openFirstAvailableRoomBooking(page, win.entry, win.exit, note, room.number);
      await clickConfirmBookingInModal(dialog);
      await registerGuestViaUi(page, guest, { navigateIfNeeded: false });

      await expect(page).toHaveURL(/\/mis-reservas/);
      await expect(page.locator('body')).toContainText(note);
      await assertDarkModeContrast(page);

      const card = await findEntityContainer(page, note, {
        buttonName: /anular|cancelar/i,
      });
      await card.getByRole('button', { name: /anular|cancelar/i }).first().click();
      await expect(page.locator('body')).toContainText(/Anulada/i);

      const created = (await admin.adminListReservations()).body!.reservations.find(
        (r) => r.observations === note,
      );
      cleanup.trackReservation(created?.id);
      cleanup.trackGuest(created?.guestId);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T4-09: Referential Integrity Delete-Guard Lifecycle (409 active -> cancel -> 200 delete)', async ({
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
          entry: addDaysUtc(395, todayUtc()),
          exit: addDaysUtc(397, todayUtc()),
          status: 'Confirmada',
        })
      ).body!.reservation;
      cleanup.trackReservation(resv.id);

      expect((await admin.adminDeleteGuest(guest.id)).status).toBe(409);
      expect((await admin.adminDeleteRoom(room.id)).status).toBe(409);

      expect(
        (
          await admin.adminUpdateReservation(resv.id, {
            status: 'Anulada',
            cancelReason: 'Liberar integridad referencial',
          })
        ).status,
      ).toBe(200);

      expect((await admin.adminDeleteRoom(room.id)).status).toBe(200);
      expect((await admin.adminDeleteGuest(guest.id)).status).toBe(200);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });

  test('T4-10: Session Lifecycle & Continuity (register -> book -> logout -> guard redirect -> re-login)', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();
    const note = `SessionLoop-${Date.now()}`;

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(room.id);

      await gotoHome(page);
      await ensureDarkMode(page, true);
      await ensureDarkMode(page, false);

      const win = findFreeWindow([], 2, 405);
      const dialog = await openFirstAvailableRoomBooking(page, win.entry, win.exit, note, room.number);
      await clickConfirmBookingInModal(dialog);
      await registerGuestViaUi(page, guest, { navigateIfNeeded: false });
      await expect(page).toHaveURL(/\/mis-reservas/);
      await expect(page.locator('body')).toContainText(note);

      await logoutViaUi(page);
      await page.goto(ROUTES.myReservations, { waitUntil: 'domcontentloaded' });
      await expect
        .poll(() => new URL(page.url()).pathname)
        .not.toMatch(/^\/mis-reservas(\/|$)/);

      await loginViaUi(page, guest.email, guest.password);
      await page.goto(ROUTES.myReservations, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toContainText(note);

      const created = (await admin.adminListReservations()).body!.reservations.find(
        (r) => r.observations === note,
      );
      cleanup.trackReservation(created?.id);
      cleanup.trackGuest(created?.guestId);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
    guard.assertClean();
  });
});
