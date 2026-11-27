import { expect, test } from '@playwright/test';
import { ROUTES, resolveTarget } from '../../config/targets.js';
import { ActorApiClient } from '../../helpers/api-client.js';
import { CleanupRegistry, makeGuestRegistration } from '../../helpers/data-factory.js';
import { findFreeWindow } from '../../helpers/dates.js';
import { attachRuntimeGuard } from '../../helpers/diagnostics.js';
import {
  clickConfirmBookingInModal,
  findEntityContainer,
  getBookingDraftRaw,
  gotoHome,
  loginViaUi,
  openFirstAvailableRoomBooking,
  registerGuestViaUi,
} from '../../helpers/ui-actions.js';

test.describe('Tier 1 — F3: Pre-Login Booking Draft & Auth Gate', () => {
  test('T1-F3-01: Anonymous visitor picking room + future dates + observations saves descanso_booking_draft', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const roomsRes = await anon.getRooms();
      const avail = roomsRes.body!.rooms.find((r) => r.status === 'Disponible')!;
      const win = findFreeWindow(avail.bookedRanges, 2, 50);

      await gotoHome(page);
      await openFirstAvailableRoomBooking(
        page,
        win.entry,
        win.exit,
        'Almohadas hipoalergénicas',
        avail.number,
      );

      await expect
        .poll(() => getBookingDraftRaw(page))
        .not.toBeNull();
      const parsed = JSON.parse((await getBookingDraftRaw(page))!);
      expect(parsed.entry).toBe(win.entry);
      expect(parsed.exit).toBe(win.exit);
      expect(parsed.observations).toContain('Almohadas hipoalergénicas');
      expect(parsed.roomId ?? parsed.room?.id).toBe(avail.id);
    } finally {
      await anon.dispose();
    }
    guard.assertClean();
  });

  test('T1-F3-02: Reloading / before confirmation preserves descanso_booking_draft', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const roomsRes = await anon.getRooms();
      const avail = roomsRes.body!.rooms.find((r) => r.status === 'Disponible')!;
      const win = findFreeWindow(avail.bookedRanges, 2, 55);

      await gotoHome(page);
      await openFirstAvailableRoomBooking(page, win.entry, win.exit, 'Check-in nocturno', avail.number);
      await expect.poll(() => getBookingDraftRaw(page)).not.toBeNull();

      await page.reload({ waitUntil: 'domcontentloaded' });
      const rawAfter = await getBookingDraftRaw(page);
      expect(rawAfter).not.toBeNull();
      const parsedAfter = JSON.parse(rawAfter!);
      expect(parsedAfter.entry).toBe(win.entry);
      expect(parsedAfter.exit).toBe(win.exit);
      expect(parsedAfter.observations).toContain('Check-in nocturno');
    } finally {
      await anon.dispose();
    }
    guard.assertClean();
  });

  test('T1-F3-03: Confirming while unauthenticated navigates to /ingresar?next=confirm-booking without anonymous POST', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    const reservationPostAttempted: number[] = [];

    page.on('request', (req) => {
      if (req.url().includes('/api/my/reservations') && req.method() === 'POST') {
        reservationPostAttempted.push(1);
      }
    });

    try {
      const roomsRes = await anon.getRooms();
      const avail = roomsRes.body!.rooms.find((r) => r.status === 'Disponible')!;
      const win = findFreeWindow(avail.bookedRanges, 2, 60);

      await gotoHome(page);
      const dialog = await openFirstAvailableRoomBooking(
        page,
        win.entry,
        win.exit,
        'Sin llamar API aún',
        avail.number,
      );
      await clickConfirmBookingInModal(dialog);

      await expect(page).toHaveURL(/\/ingresar\?next=confirm-booking/);
      expect(reservationPostAttempted).toHaveLength(0);
      expect(await getBookingDraftRaw(page)).not.toBeNull();
    } finally {
      await anon.dispose();
    }
    guard.assertClean();
  });

  test('T1-F3-04: Logging in as existing guest at /ingresar?next=confirm-booking resumes draft & creates reservation', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();
    const note = `ResumeLogin-${Date.now()}`;

    try {
      await admin.loginAsAdmin();
      const regRes = await guestClient.register(guest);
      expect(regRes.status).toBe(201);
      cleanup.trackGuest(regRes.body!.user.guestId);

      const roomsRes = await guestClient.getRooms();
      const avail = roomsRes.body!.rooms.find((r) => r.status === 'Disponible')!;
      const win = findFreeWindow(avail.bookedRanges, 2, 65);

      await gotoHome(page);
      const dialog = await openFirstAvailableRoomBooking(page, win.entry, win.exit, note, avail.number);
      await clickConfirmBookingInModal(dialog);
      await expect(page).toHaveURL(/\/ingresar\?next=confirm-booking/);

      await loginViaUi(page, guest.email, guest.password, { navigateIfNeeded: false });

      await expect(page).toHaveURL(/\/mis-reservas/);
      await expect(page.locator('body')).toContainText(avail.number);
      await expect(page.locator('body')).toContainText(note);
      await expect.poll(() => getBookingDraftRaw(page)).toBeNull();

      const allRes = await admin.adminListReservations();
      const match = allRes.body?.reservations.find((r) => r.observations === note);
      expect(match).toBeDefined();
      cleanup.trackReservation(match?.id);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T1-F3-05: Registering a new guest at /ingresar?next=confirm-booking resumes draft & shows reservation in /mis-reservas', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();
    const note = `ResumeReg-${Date.now()}`;

    try {
      await admin.loginAsAdmin();
      const roomsRes = await anon.getRooms();
      const avail = roomsRes.body!.rooms.find((r) => r.status === 'Disponible')!;
      const win = findFreeWindow(avail.bookedRanges, 2, 70);

      await gotoHome(page);
      const dialog = await openFirstAvailableRoomBooking(page, win.entry, win.exit, note, avail.number);
      await clickConfirmBookingInModal(dialog);
      await expect(page).toHaveURL(/\/ingresar\?next=confirm-booking/);

      await registerGuestViaUi(page, guest, { navigateIfNeeded: false });

      await expect(page).toHaveURL(/\/mis-reservas/);
      await expect(page.locator('body')).toContainText(avail.number);
      await expect(page.locator('body')).toContainText(note);

      const allRes = await admin.adminListReservations();
      const match = allRes.body?.reservations.find((r) => r.observations === note);
      expect(match).toBeDefined();
      cleanup.trackReservation(match?.id);
      cleanup.trackGuest(match?.guestId);
    } finally {
      await cleanup.cleanup(admin);
      await anon.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });
});

test.describe('Tier 1 — F4: Guest Registration, Login & My Reservations', () => {
  test('T1-F4-01: POST /api/auth/register creates guest + HttpOnly cookie and omits password/hash', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();

    try {
      await admin.loginAsAdmin();
      const res = await guestClient.register(guest);
      expect(res.status).toBe(201);
      expect(res.body?.user.role).toBe('guest');
      expect(typeof res.body?.user.guestId).toBe('number');
      expect(res.body?.user.email).toBe(guest.email);
      expect(res.rawText).not.toContain(guest.password);
      expect(res.rawText).not.toContain('passwordHash');
      expect(res.setCookieHeaders.join(';')).toMatch(/HttpOnly/i);
      cleanup.trackGuest(res.body?.user.guestId);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
  });

  test('T1-F4-02: Guest login via /ingresar updates navbar to Mis reservas, user badge & Salir', async ({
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
      expect(reg.status).toBe(201);
      cleanup.trackGuest(reg.body?.user.guestId);

      await loginViaUi(page, guest.email, guest.password);
      const nav = page.locator('header, nav').first();
      await expect(nav.getByRole('link', { name: /mis reservas/i })).toBeVisible();
      await expect(nav.getByRole('button', { name: /salir/i })).toBeVisible();
      await expect(nav).toContainText(guest.name);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T1-F4-03: GET /api/auth/me reflects authenticated session and clears after POST /api/auth/logout', async ({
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

      const meLoggedIn = await guestClient.me();
      expect(meLoggedIn.status).toBe(200);
      expect(meLoggedIn.body?.authenticated).toBe(true);
      expect(meLoggedIn.body?.user?.email).toBe(guest.email);

      const logoutRes = await guestClient.logout();
      expect(logoutRes.status).toBe(200);

      const meLoggedOut = await guestClient.me();
      expect(meLoggedOut.status).toBe(200);
      expect(meLoggedOut.body?.authenticated).toBe(false);
      expect(meLoggedOut.body?.user).toBeNull();
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
  });

  test('T1-F4-04: /mis-reservas renders only authenticated guest reservations with full details', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const guestAClient = await ActorApiClient.create(target.apiURL);
    const guestBClient = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guestA = makeGuestRegistration();
    const guestB = makeGuestRegistration();
    const noteA = `OwnNoteA-${Date.now()}`;
    const noteB = `PrivateNoteB-${Date.now()}`;

    try {
      await admin.loginAsAdmin();
      const regA = await guestAClient.register(guestA);
      const regB = await guestBClient.register(guestB);
      cleanup.trackGuest(regA.body?.user.guestId);
      cleanup.trackGuest(regB.body?.user.guestId);

      const rooms = (await guestAClient.getRooms()).body!.rooms.filter(
        (r) => r.status === 'Disponible',
      );
      const winA = findFreeWindow(rooms[0].bookedRanges, 2, 75);
      const resA = await guestAClient.createMyReservation({
        roomId: rooms[0].id,
        entry: winA.entry,
        exit: winA.exit,
        observations: noteA,
      });
      expect(resA.status).toBe(201);
      cleanup.trackReservation(resA.body?.reservation.id);

      const roomB = rooms[1] ?? rooms[0];
      const winB = findFreeWindow(roomB.bookedRanges, 2, 82);
      const resB = await guestBClient.createMyReservation({
        roomId: roomB.id,
        entry: winB.entry,
        exit: winB.exit,
        observations: noteB,
      });
      expect(resB.status).toBe(201);
      cleanup.trackReservation(resB.body?.reservation.id);

      await loginViaUi(page, guestA.email, guestA.password);
      await page.goto(ROUTES.myReservations, { waitUntil: 'domcontentloaded' });
      const body = page.locator('body');
      await expect(body).toContainText(noteA);
      await expect(body).toContainText(rooms[0].number);
      await expect(body).toContainText(String(resA.body!.reservation.total));
      await expect(body).not.toContainText(noteB);
    } finally {
      await cleanup.cleanup(admin);
      await guestAClient.dispose();
      await guestBClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T1-F4-05: Clicking cancel in /mis-reservas calls PATCH /api/my/reservations/[id]/cancel and updates status to Anulada', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();
    const note = `CancelFlow-${Date.now()}`;

    try {
      await admin.loginAsAdmin();
      const reg = await guestClient.register(guest);
      cleanup.trackGuest(reg.body?.user.guestId);

      const room = (await guestClient.getRooms()).body!.rooms.find(
        (r) => r.status === 'Disponible',
      )!;
      const win = findFreeWindow(room.bookedRanges, 2, 88);
      const resv = await guestClient.createMyReservation({
        roomId: room.id,
        entry: win.entry,
        exit: win.exit,
        observations: note,
      });
      expect(resv.status).toBe(201);
      cleanup.trackReservation(resv.body?.reservation.id);

      await loginViaUi(page, guest.email, guest.password);
      await page.goto(ROUTES.myReservations, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toContainText(note);

      const card = await findEntityContainer(page, note, {
        buttonName: /anular|cancelar/i,
      });
      await card.getByRole('button', { name: /anular|cancelar/i }).first().click();
      const cancelDialog = page.getByRole('alertdialog');
      await expect(cancelDialog).toBeVisible();
      const cancelResponse = page.waitForResponse(
        (resp) =>
          resp.url().includes(`/api/my/reservations/${resv.body!.reservation.id}/cancel`) &&
          resp.request().method() === 'PATCH',
      );
      await cancelDialog
        .getByRole('button', { name: /confirmar anulaci[oó]n|confirmar/i })
        .first()
        .click();
      const resp = await cancelResponse;
      expect(resp.status()).toBe(200);

      await expect(page.locator('body')).toContainText(/Anulada/i);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });
});
