import { expect, test } from '@playwright/test';
import {
  ADMIN_ONLY_ROUTES,
  FORBIDDEN_PUBLIC_COPY,
  KPI_LABELS,
  ROUTES,
  requireAdminCredentials,
  resolveTarget,
} from '../../config/targets.js';
import { ActorApiClient } from '../../helpers/api-client.js';
import {
  CleanupRegistry,
  makeGuestRegistration,
  makeRoomPayload,
} from '../../helpers/data-factory.js';
import { addDaysUtc, todayUtc } from '../../helpers/dates.js';
import { attachRuntimeGuard } from '../../helpers/diagnostics.js';
import { gotoHome, loginViaUi } from '../../helpers/ui-actions.js';

test.describe('Tier 1 — F7: Hidden Admin Mode & RBAC Guard', () => {
  test('T1-F7-01: Public DOM contains zero links or buttons targeting admin routes', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    await gotoHome(page);

    for (const adminRoute of ADMIN_ONLY_ROUTES) {
      await expect(page.locator(`a[href="${adminRoute}"]`)).toHaveCount(0);
    }
    const navText = await page.locator('header, nav').first().innerText();
    expect(navText).not.toMatch(/panel|reservas|hu[eé]spedes|habitaciones/i);
    guard.assertClean();
  });

  test('T1-F7-02: Guest-authenticated DOM hides all admin navigation links and admin KPIs', async ({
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

      await loginViaUi(page, guest.email, guest.password);
      for (const route of [ROUTES.home, ROUTES.about, ROUTES.myReservations]) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        for (const adminRoute of ADMIN_ONLY_ROUTES) {
          await expect(page.locator(`a[href="${adminRoute}"]`)).toHaveCount(0);
        }
        const bodyText = await page.locator('body').innerText();
        for (const forbidden of FORBIDDEN_PUBLIC_COPY) {
          expect(bodyText).not.toContain(forbidden);
        }
      }
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T1-F7-03: /ingresar never prints plaintext admin password or credential hint', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    await page.goto(ROUTES.auth, { waitUntil: 'domcontentloaded' });

    const html = await page.content();
    const text = await page.locator('body').innerText();
    expect(text).not.toMatch(/admin123|contrase[nñ]a:\s*\S+/i);
    expect(html).not.toMatch(/admin123|clave\s*admin/i);

    const passwordInputs = await page.locator('input[type="password"]').all();
    for (const input of passwordInputs) {
      const placeholder = (await input.getAttribute('placeholder')) || '';
      expect(placeholder).not.toMatch(/admin123|hotel/i);
    }
    guard.assertClean();
  });

  test('T1-F7-04: Direct URL visit to admin routes as anonymous redirects away without rendering admin data', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    for (const adminRoute of ADMIN_ONLY_ROUTES) {
      await page.goto(adminRoute, { waitUntil: 'domcontentloaded' });
      await expect
        .poll(() => new URL(page.url()).pathname)
        .not.toMatch(new RegExp(`^${adminRoute}(/|$)`));
      const bodyText = await page.locator('body').innerText();
      for (const kpi of KPI_LABELS) {
        expect(bodyText).not.toContain(kpi);
      }
    }
    guard.assertClean();
  });

  test('T1-F7-05: Admin login grants role admin, reveals admin nav links & unlocks /admin', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    const { identifier, password } = requireAdminCredentials();

    await loginViaUi(page, identifier, password, { adminTab: true });
    const nav = page.locator('header, nav').first();
    await expect(nav.getByRole('link', { name: /panel/i })).toBeVisible();
    await expect(nav.getByRole('link', { name: /reservas/i })).toBeVisible();
    await expect(nav.getByRole('link', { name: /hu[eé]spedes/i })).toBeVisible();
    await expect(nav.getByRole('link', { name: /habitaciones/i })).toBeVisible();
    await expect(nav).toContainText(/admin/i);

    await page.goto(ROUTES.adminDashboard, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/admin/);
    guard.assertClean();
  });
});

test.describe('Tier 1 — F8: Admin Dashboard / KPIs', () => {
  test('T1-F8-01: GET /api/admin/metrics returns 200 with numeric KPI fields', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    try {
      await admin.loginAsAdmin();
      const res = await admin.adminMetrics();
      expect(res.status).toBe(200);
      expect(typeof res.body?.activeReservations).toBe('number');
      expect(typeof res.body?.availableRooms).toBe('number');
      expect(typeof res.body?.totalGuests).toBe('number');
      expect(typeof res.body?.confirmedRevenue).toBe('number');
    } finally {
      await admin.dispose();
    }
  });

  test('T1-F8-02: /admin renders all 4 KPI cards matching /api/admin/metrics', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    try {
      await admin.loginAsAdmin();
      const metrics = (await admin.adminMetrics()).body!;

      const { identifier, password } = requireAdminCredentials();
      await loginViaUi(page, identifier, password, { adminTab: true });
      await page.goto(ROUTES.adminDashboard, { waitUntil: 'domcontentloaded' });

      const body = page.locator('body');
      for (const label of KPI_LABELS) {
        await expect(body).toContainText(label);
      }
      await expect(body).toContainText(String(metrics.activeReservations));
      await expect(body).toContainText(String(metrics.availableRooms));
      await expect(body).toContainText(String(metrics.totalGuests));
    } finally {
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T1-F8-03: Creating a Confirmada reservation increments activeReservations & confirmedRevenue', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const roomRes = await admin.adminCreateRoom(makeRoomPayload({ price: 320 }));
      expect(roomRes.status).toBe(201);
      cleanup.trackRoom(roomRes.body!.room.id);

      const guestData = makeGuestRegistration();
      const guestRes = await admin.adminCreateGuest(guestData);
      expect(guestRes.status).toBe(201);
      cleanup.trackGuest(guestRes.body!.guest.id);

      const before = (await admin.adminMetrics()).body!;
      const resv = await admin.adminCreateReservation({
        guestId: guestRes.body!.guest.id,
        roomId: roomRes.body!.room.id,
        entry: addDaysUtc(105, todayUtc()),
        exit: addDaysUtc(107, todayUtc()),
        status: 'Confirmada',
        observations: 'KPI add test',
      });
      expect(resv.status).toBe(201);
      cleanup.trackReservation(resv.body!.reservation.id);

      const after = (await admin.adminMetrics()).body!;
      expect(after.activeReservations).toBe(before.activeReservations + 1);
      expect(after.confirmedRevenue).toBe(before.confirmedRevenue + 640);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });

  test('T1-F8-04: Cancelling a Confirmada reservation decrements activeReservations & confirmedRevenue', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload({ price: 250 }))).body!.room;
      cleanup.trackRoom(room.id);
      const guest = (await admin.adminCreateGuest(makeGuestRegistration())).body!.guest;
      cleanup.trackGuest(guest.id);

      const resv = (
        await admin.adminCreateReservation({
          guestId: guest.id,
          roomId: room.id,
          entry: addDaysUtc(112, todayUtc()),
          exit: addDaysUtc(114, todayUtc()),
          status: 'Confirmada',
        })
      ).body!.reservation;
      cleanup.trackReservation(resv.id);

      const activeMetrics = (await admin.adminMetrics()).body!;
      const cancelled = await admin.adminUpdateReservation(resv.id, {
        status: 'Anulada',
        cancelReason: 'Prueba cancelación KPI',
      });
      expect(cancelled.status).toBe(200);

      const afterCancel = (await admin.adminMetrics()).body!;
      expect(afterCancel.activeReservations).toBe(activeMetrics.activeReservations - 1);
      expect(afterCancel.confirmedRevenue).toBe(activeMetrics.confirmedRevenue - resv.total);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });

  test('T1-F8-05: Setting a Disponible room to Mantenimiento decrements availableRooms by 1', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload({ status: 'Disponible' }))).body!.room;
      cleanup.trackRoom(room.id);

      const before = (await admin.adminMetrics()).body!;
      const upd = await admin.adminUpdateRoom(room.id, { status: 'Mantenimiento' });
      expect(upd.status).toBe(200);

      const after = (await admin.adminMetrics()).body!;
      expect(after.availableRooms).toBe(before.availableRooms - 1);

      const { identifier, password } = requireAdminCredentials();
      await loginViaUi(page, identifier, password, { adminTab: true });
      await page.goto(ROUTES.adminDashboard, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toContainText(String(after.availableRooms));
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
    guard.assertClean();
  });
});
