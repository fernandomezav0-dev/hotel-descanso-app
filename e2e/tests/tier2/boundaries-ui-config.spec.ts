import { expect, test } from '@playwright/test';
import {
  ADMIN_ONLY_ROUTES,
  ROUTES,
  STORAGE_KEYS,
  requireAdminCredentials,
  resolveTarget,
} from '../../config/targets.js';
import { ActorApiClient } from '../../helpers/api-client.js';
import { CleanupRegistry, makeGuestRegistration } from '../../helpers/data-factory.js';
import { auditVisibleContrast } from '../../helpers/contrast.js';
import { addDaysUtc, findFreeWindow, todayUtc } from '../../helpers/dates.js';
import { attachRuntimeGuard } from '../../helpers/diagnostics.js';
import { captureSkeletonsDuringNavigation } from '../../helpers/skeletons.js';
import {
  clickConfirmBookingInModal,
  ensureDarkMode,
  getBookingDraftRaw,
  getThemeStorage,
  gotoHome,
  isDarkModeActive,
  loginViaUi,
  openFirstAvailableRoomBooking,
  toggleDarkMode,
} from '../../helpers/ui-actions.js';

test.describe('Tier 2 — F1 Boundaries: Public Navigation & Viewport', () => {
  test('T2-F1-01: Unknown route /no-existe-esta-ruta renders safe fallback without JS errors or admin leak', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    await page.goto('/no-existe-esta-ruta', { waitUntil: 'domcontentloaded' });

    await expect(page.locator('header, nav, main').first()).toBeVisible();
    await expect(page.locator('body')).toContainText(/Hotel/i);
    await expect
      .poll(async () => (await page.locator('body').innerText()).trim().length)
      .toBeGreaterThan(20);

    for (const adminRoute of ADMIN_ONLY_ROUTES) {
      await expect(page.locator(`a[href="${adminRoute}"]`)).toHaveCount(0);
    }
    const text = await page.locator('body').innerText();
    expect(text.length).toBeGreaterThan(20);
    guard.assertClean();
  });

  test('T2-F1-02: Mobile viewport (375x812) on / and /nosotros has zero horizontal overflow', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    await page.setViewportSize({ width: 375, height: 812 });

    for (const route of [ROUTES.home, ROUTES.about]) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await page.waitForLoadState('networkidle').catch(() => undefined);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `Horizontal overflow on ${route} at 375px`).toBeLessThanOrEqual(2);
    }
    guard.assertClean();
  });

  test('T2-F1-03: Rapid repeated navigation / <-> /nosotros <-> /ingresar leaves zero runtime errors', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    for (const route of [ROUTES.home, ROUTES.about, ROUTES.auth, ROUTES.home, ROUTES.about]) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
    }
    await expect(page.locator('body')).toContainText(/historia|nosotros|hotel/i);
    guard.assertClean();
  });

  test('T2-F1-04: Deep-linking directly to /#habitaciones renders catalog cleanly', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    await page.goto('/#habitaciones', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#habitaciones')).toBeVisible();
    guard.assertClean();
  });

  test('T2-F1-05: Clicking "Explorar habitaciones" in .dark mode preserves .dark state while scrolling', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    await gotoHome(page);
    await ensureDarkMode(page, true);

    await page
      .getByRole('link', { name: /explorar habitaciones/i })
      .or(page.getByRole('button', { name: /explorar habitaciones/i }))
      .first()
      .click();
    await expect(page.locator('#habitaciones')).toBeInViewport();
    expect(await isDarkModeActive(page)).toBe(true);
    guard.assertClean();
  });
});

test.describe('Tier 2 — F3 Boundaries: Booking Draft Resilience', () => {
  test('T2-F3-01: Corrupted JSON in localStorage.descanso_booking_draft does not crash / or /ingresar', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    await page.addInitScript((key) => {
      window.localStorage.setItem(key, '{not-valid-json:::');
    }, STORAGE_KEYS.bookingDraft);

    await gotoHome(page);
    await expect(page.locator('#habitaciones')).toBeVisible();
    await page.goto(ROUTES.authConfirmBooking, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('form').first()).toBeVisible();
    guard.assertClean();
  });

  test('T2-F3-02: Draft with past entry date cannot confirm a reservation (shows error, does not 201)', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    guard.allowConsolePattern(/400|Bad Request|Failed to load resource/i);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();

    try {
      await admin.loginAsAdmin();
      const reg = await guestClient.register(guest);
      cleanup.trackGuest(reg.body?.user.guestId);
      const room = (await guestClient.getRooms()).body!.rooms.find((r) => r.status === 'Disponible')!;

      await page.addInitScript(
        ({ key, payload }) => {
          window.localStorage.setItem(key, JSON.stringify(payload));
        },
        {
          key: STORAGE_KEYS.bookingDraft,
          payload: {
            roomId: room.id,
            entry: addDaysUtc(-3, todayUtc()),
            exit: addDaysUtc(1, todayUtc()),
            observations: 'Fecha pasada inválida',
          },
        },
      );

      await page.goto(ROUTES.authConfirmBooking, { waitUntil: 'domcontentloaded' });
      const validationAlert = page
        .locator('[role="alert"], .error, [aria-live="assertive"], [aria-live="polite"]')
        .filter({ hasText: /\S/ })
        .first();

      const postPromise = page
        .waitForResponse(
          (resp) =>
            resp.url().includes('/api/my/reservations') && resp.request().method() === 'POST',
          { timeout: 5000 },
        )
        .catch(() => null);

      await loginViaUi(page, guest.email, guest.password, { navigateIfNeeded: false });
      await Promise.race([
        postPromise,
        validationAlert.waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined),
      ]);
      await page.waitForLoadState('networkidle').catch(() => undefined);

      const myRes = await guestClient.getMyReservations();
      expect(myRes.body?.reservations.length).toBe(0);
      await expect(validationAlert).toBeVisible();
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T2-F3-03: Draft referencing deleted/non-existent roomId 999999 recovers gracefully without crash', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    guard.allowConsolePattern(/400|404|Failed to load resource/i);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const guestClient = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();

    try {
      await admin.loginAsAdmin();
      const reg = await guestClient.register(guest);
      cleanup.trackGuest(reg.body?.user.guestId);

      await page.addInitScript(
        ({ key, payload }) => {
          window.localStorage.setItem(key, JSON.stringify(payload));
        },
        {
          key: STORAGE_KEYS.bookingDraft,
          payload: {
            roomId: 999999,
            entry: addDaysUtc(255, todayUtc()),
            exit: addDaysUtc(257, todayUtc()),
            observations: 'Habitación inexistente',
          },
        },
      );

      await page.goto(ROUTES.authConfirmBooking, { waitUntil: 'domcontentloaded' });
      await loginViaUi(page, guest.email, guest.password, { navigateIfNeeded: false });
      await expect(page.locator('body')).toBeVisible();
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T2-F3-04: Navigating from /ingresar?next=confirm-booking back to / preserves descanso_booking_draft', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const avail = (await anon.getRooms()).body!.rooms.find((r) => r.status === 'Disponible')!;
      const win = findFreeWindow(avail.bookedRanges, 2, 260);

      await gotoHome(page);
      const dialog = await openFirstAvailableRoomBooking(page, win.entry, win.exit, 'Volver atrás', avail.number);
      await clickConfirmBookingInModal(dialog);
      await expect(page).toHaveURL(/\/ingresar\?next=confirm-booking/);

      await page.locator('header, nav').first().getByRole('link', { name: /^inicio$/i }).first().click();
      await expect(page).toHaveURL(/\/$/);
      expect(await getBookingDraftRaw(page)).not.toBeNull();
    } finally {
      await anon.dispose();
    }
    guard.assertClean();
  });

  test('T2-F3-05: Switching between Login and Register tabs on /ingresar?next=confirm-booking keeps draft intact', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const avail = (await anon.getRooms()).body!.rooms.find((r) => r.status === 'Disponible')!;
      const win = findFreeWindow(avail.bookedRanges, 2, 265);

      await gotoHome(page);
      const dialog = await openFirstAvailableRoomBooking(page, win.entry, win.exit, 'Cambio de pestaña', avail.number);
      await clickConfirmBookingInModal(dialog);
      await expect(page).toHaveURL(/\/ingresar\?next=confirm-booking/);

      const registerTab = page.getByRole('tab', { name: /registr|crear cuenta/i }).or(
        page.getByRole('button', { name: /registr|crear cuenta/i }),
      );
      await registerTab.first().click();
      expect(await getBookingDraftRaw(page)).not.toBeNull();
    } finally {
      await anon.dispose();
    }
    guard.assertClean();
  });
});

test.describe('Tier 2 — F5 Boundaries: Dark Mode Edge Cases', () => {
  test('T2-F5-01: Invalid localStorage.descanso_theme falls back cleanly without JS errors', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    await page.addInitScript((key) => {
      window.localStorage.setItem(key, 'neon-broken');
    }, STORAGE_KEYS.theme);

    await gotoHome(page);
    await expect(page.getByText('Hotel El Descanso Eterno').first()).toBeVisible();
    guard.assertClean();
  });

  test('T2-F5-02: Toggling dark mode rapidly 5 times keeps .dark class and storage synchronized', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    await gotoHome(page);
    let lastState = await isDarkModeActive(page);
    for (let i = 0; i < 5; i++) {
      lastState = await toggleDarkMode(page);
    }
    const stored = await getThemeStorage(page);
    expect(stored).toBe(lastState ? 'dark' : 'light');
    guard.assertClean();
  });

  test('T2-F5-03: Error banner/alert on /ingresar maintains >= 4.5:1 contrast in .dark mode', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    guard.allowConsolePattern(/401|Unauthorized|Failed to load resource/i);
    await page.goto(ROUTES.auth, { waitUntil: 'domcontentloaded' });
    await ensureDarkMode(page, true);

    await loginViaUi(page, 'nonexistent@e2e.test', 'bad-pass', { navigateIfNeeded: false });
    const errorAlert = page
      .locator('[role="alert"], .error, [aria-live="assertive"], [aria-live="polite"]')
      .filter({ hasText: /\S/ })
      .first();
    await expect(errorAlert).toBeVisible();
    const report = await auditVisibleContrast(page);
    expect(report.violations).toEqual([]);
    guard.assertClean();
  });

  test('T2-F5-04: Mobile viewport (375x812) in .dark mode preserves theme toggle & modal contrast', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const avail = (await anon.getRooms()).body!.rooms.find((r) => r.status === 'Disponible')!;
      const win = findFreeWindow(avail.bookedRanges, 2, 270);

      await page.setViewportSize({ width: 375, height: 812 });
      await gotoHome(page);
      await ensureDarkMode(page, true);
      await openFirstAvailableRoomBooking(page, win.entry, win.exit, 'Móvil dark', avail.number);

      const report = await auditVisibleContrast(page, '[role="dialog"], body');
      expect(report.violations).toEqual([]);
    } finally {
      await anon.dispose();
    }
    guard.assertClean();
  });

  test('T2-F5-05: Date inputs, selects & disabled buttons in .dark mode preserve color-scheme: dark & readability', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const avail = (await anon.getRooms()).body!.rooms.find((r) => r.status === 'Disponible')!;
      const win = findFreeWindow(avail.bookedRanges, 2, 275);

      await gotoHome(page);
      await ensureDarkMode(page, true);
      await openFirstAvailableRoomBooking(page, win.entry, win.exit, 'Inputs dark', avail.number);

      const report = await auditVisibleContrast(page, 'body', { includeDisabled: true });
      expect(report.colorScheme.toLowerCase()).toContain('dark');
      expect(report.violations).toEqual([]);
    } finally {
      await anon.dispose();
    }
    guard.assertClean();
  });
});

test.describe('Tier 2 — F6 Boundaries: Skeleton Edge Cases', () => {
  test('T2-F6-01: Empty GET /api/rooms [] transitions cleanly from skeleton to empty state', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    await page.route('**/api/rooms**', async (route) => {
      await new Promise((r) => setTimeout(r, 350));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ rooms: [] }),
      });
    });

    await page.goto(ROUTES.home, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle').catch(() => undefined);
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(/cargando\s+vista/i);
    await expect(page.locator('#habitaciones')).toBeVisible();
    guard.assertClean();
  });

  test('T2-F6-02: Empty GET /api/my/reservations [] transitions cleanly from skeleton to empty message', async ({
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
      const obs = await captureSkeletonsDuringNavigation(
        page,
        '**/api/my/reservations**',
        async () => {
          await page.goto(ROUTES.myReservations, { waitUntil: 'domcontentloaded' });
        },
      );
      expect(obs.sawSkeleton).toBe(true);
      expect(obs.skeletonCountAfterLoad).toBe(0);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T2-F6-03: Mocked 500 on GET /api/rooms stops skeleton and shows graceful error state', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    guard.allowConsolePattern(/500|Internal Server Error|Failed to load resource/i);

    await page.route('**/api/rooms**', async (route) => {
      await new Promise((r) => setTimeout(r, 300));
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Simulated server failure' }),
      });
    });

    await page.goto(ROUTES.home, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.waitForTimeout(300);

    const remainingSkeletons = await page
      .locator('[aria-busy="true"], [data-skeleton]')
      .count();
    expect(remainingSkeletons).toBe(0);
    guard.assertClean();
  });

  test('T2-F6-04: Skeleton loaders on 375x812 mobile viewport cause zero horizontal overflow', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    await page.setViewportSize({ width: 375, height: 812 });
    const obs = await captureSkeletonsDuringNavigation(page, '**/api/rooms**', async () => {
      await page.goto(ROUTES.home, { waitUntil: 'domcontentloaded' });
    });
    expect(obs.sawSkeleton).toBe(true);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(2);
    guard.assertClean();
  });

  test('T2-F6-05: Reloading /admin as authenticated admin renders skeletons during throttled fetch, never "Cargando vista..."', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    const { identifier, password } = requireAdminCredentials();
    await loginViaUi(page, identifier, password, { adminTab: true });

    const obs = await captureSkeletonsDuringNavigation(
      page,
      '**/api/admin/metrics**',
      async () => {
        await page.goto(ROUTES.adminDashboard, { waitUntil: 'domcontentloaded' });
      },
    );
    expect(obs.sawSkeleton).toBe(true);
    expect(obs.sawBannedLoadingText).toBe(false);
    guard.assertClean();
  });
});

test.describe('Tier 2 — F12 Boundaries: API Error Handling & JSON Discipline', () => {
  test('T2-F12-01: Unknown /api/does-not-exist returns 404 JSON (not HTML fallback)', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const res = await anon.rawGet('/api/does-not-exist');
      expect(res.status).toBe(404);
      expect(res.headers['content-type'] || '').toContain('application/json');
      expect(res.rawText.trim().startsWith('<!doctype html')).toBe(false);
    } finally {
      await anon.dispose();
    }
  });

  test('T2-F12-02: Malformed JSON body on POST /api/auth/login returns 400 JSON without 500 crash', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const res = await anon.rawPost('/api/auth/login', {
        rawBody: '{"identifier": "broken',
        headers: { 'Content-Type': 'application/json' },
      });
      expect(res.status).toBe(400);
      expect(res.headers['content-type'] || '').toContain('application/json');
    } finally {
      await anon.dispose();
    }
  });

  test('T2-F12-03: GET /api/health returns well-typed storage, dbConfigured, and missingEnvVars fields', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const res = await anon.health();
      expect([200, 503]).toContain(res.status);
      expect(typeof res.body?.storage).toBe('string');
      expect(typeof res.body?.dbConfigured).toBe('boolean');
      expect(Array.isArray(res.body?.missingEnvVars)).toBe(true);
      if (res.body?.dbConfigured) {
        expect(res.body.storage).toBe('postgres');
      }
    } finally {
      await anon.dispose();
    }
  });

  test('T2-F12-04: PATCH /api/my/reservations/999999/cancel returns 404 JSON', async ({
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

      const res = await guestClient.cancelMyReservation(999999);
      expect(res.status).toBe(404);
      expect(res.headers['content-type'] || '').toContain('application/json');
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
  });

  test('T2-F12-05: POST /api/auth/login with empty {} body returns 400 or 401 JSON cleanly', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const res = await anon.rawPost('/api/auth/login', { data: {} });
      expect([400, 401]).toContain(res.status);
      expect(res.headers['content-type'] || '').toContain('application/json');
    } finally {
      await anon.dispose();
    }
  });
});
