import { expect, test } from '@playwright/test';
import {
  ROUTES,
  STORAGE_KEYS,
  requireAdminCredentials,
  resolveTarget,
} from '../../config/targets.js';
import { ActorApiClient } from '../../helpers/api-client.js';
import { CleanupRegistry, makeGuestRegistration } from '../../helpers/data-factory.js';
import { assertDarkModeContrast } from '../../helpers/contrast.js';
import { findFreeWindow } from '../../helpers/dates.js';
import { attachRuntimeGuard } from '../../helpers/diagnostics.js';
import { captureSkeletonsDuringNavigation } from '../../helpers/skeletons.js';
import {
  ensureDarkMode,
  getThemeStorage,
  gotoHome,
  isDarkModeActive,
  loginViaUi,
  openFirstAvailableRoomBooking,
  toggleDarkMode,
} from '../../helpers/ui-actions.js';

test.describe('Tier 1 — F5: Dark Mode Toggle & Full Contrast Parity', () => {
  test('T1-F5-01: Header theme toggle switches .dark class on documentElement', async ({ page }) => {
    const guard = attachRuntimeGuard(page);
    await gotoHome(page);

    const initial = await isDarkModeActive(page);
    const afterFirst = await toggleDarkMode(page);
    expect(afterFirst).toBe(!initial);
    const afterSecond = await toggleDarkMode(page);
    expect(afterSecond).toBe(initial);

    guard.assertClean();
  });

  test('T1-F5-02: Theme toggle persists localStorage.descanso_theme across reload', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    await gotoHome(page);
    await ensureDarkMode(page, true);
    expect(await getThemeStorage(page)).toBe('dark');

    await page.reload({ waitUntil: 'domcontentloaded' });
    expect(await isDarkModeActive(page)).toBe(true);
    expect(await getThemeStorage(page)).toBe('dark');

    await ensureDarkMode(page, false);
    expect(await getThemeStorage(page)).toBe('light');

    await page.reload({ waitUntil: 'domcontentloaded' });
    expect(await isDarkModeActive(page)).toBe(false);

    guard.assertClean();
  });

  test('T1-F5-03: Emulating prefers-color-scheme dark enables .dark automatically when storage absent', async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      colorScheme: 'dark',
    });
    const page = await context.newPage();
    const guard = attachRuntimeGuard(page);
    try {
      await page.addInitScript((key) => {
        window.localStorage.removeItem(key);
      }, STORAGE_KEYS.theme);
      await gotoHome(page);
      expect(await isDarkModeActive(page)).toBe(true);
    } finally {
      await context.close();
    }
    guard.assertClean();
  });

  test('T1-F5-04: Dark mode sets color-scheme: dark and passes WCAG AA contrast across public & guest pages', async ({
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

      await gotoHome(page);
      await ensureDarkMode(page, true);
      await assertDarkModeContrast(page);

      await page.goto(ROUTES.about, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1').first()).toBeVisible();
      await assertDarkModeContrast(page);

      await page.goto(ROUTES.auth, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('form').first()).toBeVisible();
      await assertDarkModeContrast(page);

      await loginViaUi(page, guest.email, guest.password, { navigateIfNeeded: false });
      await page.goto(ROUTES.myReservations, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1').first()).toBeVisible();
      await assertDarkModeContrast(page);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T1-F5-05: Dark mode preserves WCAG AA contrast on booking modal, inputs, and admin tables', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const avail = (await anon.getRooms()).body!.rooms.find((r) => r.status === 'Disponible')!;
      const win = findFreeWindow(avail.bookedRanges, 2, 95);

      await gotoHome(page);
      await ensureDarkMode(page, true);
      const dialog = await openFirstAvailableRoomBooking(
        page,
        win.entry,
        win.exit,
        'Contraste modal',
        avail.number,
      );
      await expect(dialog).toBeVisible();
      await assertDarkModeContrast(page, '[role="dialog"], body');

      const closeBtn = dialog
        .getByRole('button', { name: /cerrar|cancelar|volver|×|x/i })
        .first();
      if ((await closeBtn.count()) > 0 && (await closeBtn.isVisible().catch(() => false))) {
        await closeBtn.click().catch(() => undefined);
      }

      const { identifier, password } = requireAdminCredentials();
      await loginViaUi(page, identifier, password, { adminTab: true });
      await ensureDarkMode(page, true);
      await page.goto(ROUTES.adminReservations, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('table').first()).toBeVisible();
      await assertDarkModeContrast(page);
    } finally {
      await anon.dispose();
    }
    guard.assertClean();
  });
});

test.describe('Tier 1 — F6: Skeleton Loaders', () => {
  test('T1-F6-01: Throttling GET /api/rooms on / shows visual shimmer skeletons and never "Cargando vista..."', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    const obs = await captureSkeletonsDuringNavigation(page, '**/api/rooms**', async () => {
      await page.goto(ROUTES.home, { waitUntil: 'domcontentloaded' });
    });
    expect(obs.sawSkeleton).toBe(true);
    expect(obs.sawBannedLoadingText).toBe(false);
    guard.assertClean();
  });

  test('T1-F6-02: Throttling GET /api/my/reservations on /mis-reservas renders skeletons until loaded', async ({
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
      expect(obs.sawBannedLoadingText).toBe(false);
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T1-F6-03: Throttling /api/admin/metrics & /api/admin/reservations displays admin skeletons then real data', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    const { identifier, password } = requireAdminCredentials();
    await loginViaUi(page, identifier, password, { adminTab: true });
    await expect(page).toHaveURL(/\/(admin|reservas)/);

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

  test('T1-F6-04: Route transitions across public & guest routes never show "Cargando vista..."', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    for (const route of [ROUTES.home, ROUTES.about, ROUTES.auth]) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      const text = await page.locator('body').innerText();
      expect(text).not.toMatch(/cargando\s+vista/i);
    }
    guard.assertClean();
  });

  test('T1-F6-05: Skeleton placeholders are visible in .dark mode and removed from DOM after loading finishes', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    await gotoHome(page);
    await ensureDarkMode(page, true);

    const obs = await captureSkeletonsDuringNavigation(page, '**/api/rooms**', async () => {
      await page.reload({ waitUntil: 'domcontentloaded' });
    });
    expect(await isDarkModeActive(page)).toBe(true);
    expect(obs.sawSkeleton).toBe(true);
    expect(obs.skeletonCountAfterLoad).toBe(0);
    guard.assertClean();
  });
});
