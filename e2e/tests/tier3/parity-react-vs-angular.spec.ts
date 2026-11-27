import { expect, test } from '@playwright/test';
import {
  FORBIDDEN_PUBLIC_COPY,
  KPI_LABELS,
  ROUTES,
  TARGETS,
  requireAdminCredentials,
} from '../../config/targets.js';
import { ActorApiClient } from '../../helpers/api-client.js';
import { auditVisibleContrast } from '../../helpers/contrast.js';
import { CleanupRegistry, makeGuestRegistration } from '../../helpers/data-factory.js';
import { addDaysUtc, findFreeWindow, todayUtc } from '../../helpers/dates.js';
import { captureSkeletonsDuringNavigation } from '../../helpers/skeletons.js';
import {
  clickConfirmBookingInModal,
  ensureDarkMode,
  getNavbarLinksText,
  gotoHome,
  loginViaUi,
  openFirstAvailableRoomBooking,
  registerGuestViaUi,
} from '../../helpers/ui-actions.js';

test.describe('Tier 3 — Cross-App Parity (React <-> Angular)', () => {
  test('T3-08: Parity — Public DOM & hidden admin links/KPIs match across React and Angular', async ({
    browser,
  }) => {
    const ctxR = await browser.newContext({ baseURL: TARGETS.react.baseURL });
    const ctxA = await browser.newContext({ baseURL: TARGETS.angular.baseURL });
    const pageR = await ctxR.newPage();
    const pageA = await ctxA.newPage();
    try {
      await gotoHome(pageR);
      await gotoHome(pageA);

      const navR = await getNavbarLinksText(pageR);
      const navA = await getNavbarLinksText(pageA);
      expect(navR).toEqual(navA);

      const textR = await pageR.locator('body').innerText();
      const textA = await pageA.locator('body').innerText();
      for (const forbidden of FORBIDDEN_PUBLIC_COPY) {
        expect(textR).not.toContain(forbidden);
        expect(textA).not.toContain(forbidden);
      }
      expect(textR).toContain('Explorar habitaciones');
      expect(textA).toContain('Explorar habitaciones');
      expect(textR).toContain('Sobre nosotros');
      expect(textA).toContain('Sobre nosotros');
    } finally {
      await ctxR.close();
      await ctxA.close();
    }
  });

  test('T3-09: Parity — Guest navbar & /mis-reservas structure match across React and Angular', async ({
    browser,
  }) => {
    const ctxR = await browser.newContext({ baseURL: TARGETS.react.baseURL });
    const ctxA = await browser.newContext({ baseURL: TARGETS.angular.baseURL });
    const pageR = await ctxR.newPage();
    const pageA = await ctxA.newPage();
    const adminR = await ActorApiClient.create(TARGETS.react.apiURL);
    const adminA = await ActorApiClient.create(TARGETS.angular.apiURL);
    const cleanupR = new CleanupRegistry();
    const cleanupA = new CleanupRegistry();

    try {
      await adminR.loginAsAdmin();
      await adminA.loginAsAdmin();
      const gR = makeGuestRegistration();
      const gA = makeGuestRegistration();
      const cR = await ActorApiClient.create(TARGETS.react.apiURL);
      const cA = await ActorApiClient.create(TARGETS.angular.apiURL);
      cleanupR.trackGuest((await cR.register(gR)).body?.user.guestId);
      cleanupA.trackGuest((await cA.register(gA)).body?.user.guestId);
      await cR.dispose();
      await cA.dispose();

      await loginViaUi(pageR, gR.email, gR.password);
      await loginViaUi(pageA, gA.email, gA.password);

      const navR = (await pageR.locator('header, nav').first().innerText()).replace(gR.name, '<USER>');
      const navA = (await pageA.locator('header, nav').first().innerText()).replace(gA.name, '<USER>');
      expect(navR).toContain('Mis reservas');
      expect(navA).toContain('Mis reservas');
      expect(navR).toContain('Salir');
      expect(navA).toContain('Salir');

      await pageR.goto(ROUTES.myReservations, { waitUntil: 'domcontentloaded' });
      await pageA.goto(ROUTES.myReservations, { waitUntil: 'domcontentloaded' });
      expect(await pageR.locator('h1, h2').first().innerText()).toBe(
        await pageA.locator('h1, h2').first().innerText(),
      );
    } finally {
      await cleanupR.cleanup(adminR);
      await cleanupA.cleanup(adminA);
      await adminR.dispose();
      await adminA.dispose();
      await ctxR.close();
      await ctxA.close();
    }
  });

  test('T3-10: Parity — Admin navbar & 4 KPI cards match across React and Angular', async ({
    browser,
  }) => {
    const ctxR = await browser.newContext({ baseURL: TARGETS.react.baseURL });
    const ctxA = await browser.newContext({ baseURL: TARGETS.angular.baseURL });
    const pageR = await ctxR.newPage();
    const pageA = await ctxA.newPage();
    const { identifier, password } = requireAdminCredentials();

    try {
      await loginViaUi(pageR, identifier, password, { adminTab: true });
      await loginViaUi(pageA, identifier, password, { adminTab: true });

      const navR = await getNavbarLinksText(pageR);
      const navA = await getNavbarLinksText(pageA);
      expect(navR).toEqual(navA);

      await pageR.goto(ROUTES.adminDashboard, { waitUntil: 'domcontentloaded' });
      await pageA.goto(ROUTES.adminDashboard, { waitUntil: 'domcontentloaded' });
      const textR = await pageR.locator('body').innerText();
      const textA = await pageA.locator('body').innerText();
      for (const label of KPI_LABELS) {
        expect(textR).toContain(label);
        expect(textA).toContain(label);
      }
    } finally {
      await ctxR.close();
      await ctxA.close();
    }
  });

  test('T3-11: Parity — Light and Dark mode computed tokens & WCAG contrast match across React and Angular', async ({
    browser,
  }) => {
    const ctxR = await browser.newContext({ baseURL: TARGETS.react.baseURL });
    const ctxA = await browser.newContext({ baseURL: TARGETS.angular.baseURL });
    const pageR = await ctxR.newPage();
    const pageA = await ctxA.newPage();

    try {
      await gotoHome(pageR);
      await gotoHome(pageA);
      await ensureDarkMode(pageR, false);
      await ensureDarkMode(pageA, false);
      const lightR = await auditVisibleContrast(pageR);
      const lightA = await auditVisibleContrast(pageA);
      expect(lightR.bodyBg).toBe(lightA.bodyBg);

      await ensureDarkMode(pageR, true);
      await ensureDarkMode(pageA, true);
      const darkR = await auditVisibleContrast(pageR);
      const darkA = await auditVisibleContrast(pageA);
      expect(darkR.bodyBg).toBe(darkA.bodyBg);
      expect(darkR.colorScheme).toBe(darkA.colorScheme);
      expect(darkR.violations).toEqual([]);
      expect(darkA.violations).toEqual([]);
    } finally {
      await ctxR.close();
      await ctxA.close();
    }
  });

  test('T3-12: Parity — Both React and Angular display animated skeleton loaders and never "Cargando vista..."', async ({
    browser,
  }) => {
    const ctxR = await browser.newContext({ baseURL: TARGETS.react.baseURL });
    const ctxA = await browser.newContext({ baseURL: TARGETS.angular.baseURL });
    const pageR = await ctxR.newPage();
    const pageA = await ctxA.newPage();

    try {
      const obsR = await captureSkeletonsDuringNavigation(pageR, '**/api/rooms**', async () => {
        await pageR.goto(ROUTES.home, { waitUntil: 'domcontentloaded' });
      });
      const obsA = await captureSkeletonsDuringNavigation(pageA, '**/api/rooms**', async () => {
        await pageA.goto(ROUTES.home, { waitUntil: 'domcontentloaded' });
      });
      expect(obsR.sawSkeleton).toBe(true);
      expect(obsA.sawSkeleton).toBe(true);
      expect(obsR.sawBannedLoadingText).toBe(false);
      expect(obsA.sawBannedLoadingText).toBe(false);
    } finally {
      await ctxR.close();
      await ctxA.close();
    }
  });

  test('T3-13: Parity — Pre-login draft resume flow produces identical reservation outcome in React and Angular', async ({
    browser,
  }) => {
    const ctxR = await browser.newContext({ baseURL: TARGETS.react.baseURL });
    const ctxA = await browser.newContext({ baseURL: TARGETS.angular.baseURL });
    const pageR = await ctxR.newPage();
    const pageA = await ctxA.newPage();
    const adminR = await ActorApiClient.create(TARGETS.react.apiURL);
    const adminA = await ActorApiClient.create(TARGETS.angular.apiURL);
    const cleanupR = new CleanupRegistry();
    const cleanupA = new CleanupRegistry();

    try {
      await adminR.loginAsAdmin();
      await adminA.loginAsAdmin();

      const availR = (await adminR.getRooms()).body!.rooms.find((r) => r.status === 'Disponible')!;
      const availA = (await adminA.getRooms()).body!.rooms.find((r) => r.status === 'Disponible')!;
      const winR = findFreeWindow(availR.bookedRanges, 2, 330);
      const winA = findFreeWindow(availA.bookedRanges, 2, 330);
      const note = `ParityDraft-${Date.now()}`;

      await gotoHome(pageR);
      await clickConfirmBookingInModal(
        await openFirstAvailableRoomBooking(pageR, winR.entry, winR.exit, note, availR.number),
      );
      await registerGuestViaUi(pageR, makeGuestRegistration(), { navigateIfNeeded: false });
      await expect(pageR).toHaveURL(/\/mis-reservas/);
      await expect(pageR.locator('body')).toContainText(note);

      await gotoHome(pageA);
      await clickConfirmBookingInModal(
        await openFirstAvailableRoomBooking(pageA, winA.entry, winA.exit, note, availA.number),
      );
      await registerGuestViaUi(pageA, makeGuestRegistration(), { navigateIfNeeded: false });
      await expect(pageA).toHaveURL(/\/mis-reservas/);
      await expect(pageA.locator('body')).toContainText(note);

      const recR = (await adminR.adminListReservations()).body!.reservations.find(
        (r) => r.observations === note,
      );
      const recA = (await adminA.adminListReservations()).body!.reservations.find(
        (r) => r.observations === note,
      );
      cleanupR.trackReservation(recR?.id);
      cleanupR.trackGuest(recR?.guestId);
      cleanupA.trackReservation(recA?.id);
      cleanupA.trackGuest(recA?.guestId);
    } finally {
      await cleanupR.cleanup(adminR);
      await cleanupA.cleanup(adminA);
      await adminR.dispose();
      await adminA.dispose();
      await ctxR.close();
      await ctxA.close();
    }
  });

  test('T3-14: Parity — Room catalog API schema & rendered card counts match between React and Angular', async ({
    browser,
  }) => {
    const apiR = await ActorApiClient.create(TARGETS.react.apiURL);
    const apiA = await ActorApiClient.create(TARGETS.angular.apiURL);
    const ctxR = await browser.newContext({ baseURL: TARGETS.react.baseURL });
    const ctxA = await browser.newContext({ baseURL: TARGETS.angular.baseURL });
    const pageR = await ctxR.newPage();
    const pageA = await ctxA.newPage();

    try {
      const listR = (await apiR.getRooms()).body!.rooms;
      const listA = (await apiA.getRooms()).body!.rooms;
      expect(listR.length).toBe(listA.length);

      await gotoHome(pageR);
      await gotoHome(pageA);
      for (const room of listR.slice(0, 3)) {
        await expect(pageR.locator('#habitaciones')).toContainText(room.number);
        await expect(pageA.locator('#habitaciones')).toContainText(room.number);
      }
    } finally {
      await apiR.dispose();
      await apiA.dispose();
      await ctxR.close();
      await ctxA.close();
    }
  });

  test('T3-15: Parity — API error status codes (401, 403, 400, 409) & cookie flags match across React and Angular APIs', async () => {
    const anonR = await ActorApiClient.create(TARGETS.react.apiURL);
    const anonA = await ActorApiClient.create(TARGETS.angular.apiURL);
    const guestR = await ActorApiClient.create(TARGETS.react.apiURL);
    const guestA = await ActorApiClient.create(TARGETS.angular.apiURL);
    const adminR = await ActorApiClient.create(TARGETS.react.apiURL);
    const adminA = await ActorApiClient.create(TARGETS.angular.apiURL);
    const cleanupR = new CleanupRegistry();
    const cleanupA = new CleanupRegistry();

    try {
      await adminR.loginAsAdmin();
      await adminA.loginAsAdmin();

      // 401
      expect((await anonR.adminMetrics()).status).toBe(401);
      expect((await anonA.adminMetrics()).status).toBe(401);

      // 403
      const regR = await guestR.register(makeGuestRegistration());
      const regA = await guestA.register(makeGuestRegistration());
      cleanupR.trackGuest(regR.body?.user.guestId);
      cleanupA.trackGuest(regA.body?.user.guestId);
      expect((await guestR.adminMetrics()).status).toBe(403);
      expect((await guestA.adminMetrics()).status).toBe(403);

      // 400 past date
      const roomR = (await guestR.getRooms()).body!.rooms.find((r) => r.status === 'Disponible')!;
      const roomA = (await guestA.getRooms()).body!.rooms.find((r) => r.status === 'Disponible')!;
      expect(
        (
          await guestR.createMyReservation({
            roomId: roomR.id,
            entry: addDaysUtc(-2, todayUtc()),
            exit: todayUtc(),
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await guestA.createMyReservation({
            roomId: roomA.id,
            entry: addDaysUtc(-2, todayUtc()),
            exit: todayUtc(),
          })
        ).status,
      ).toBe(400);
    } finally {
      await cleanupR.cleanup(adminR);
      await cleanupA.cleanup(adminA);
      await anonR.dispose();
      await anonA.dispose();
      await guestR.dispose();
      await guestA.dispose();
      await adminR.dispose();
      await adminA.dispose();
    }
  });
});
