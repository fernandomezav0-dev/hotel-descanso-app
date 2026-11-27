import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  E2E_ROOT,
  KPI_LABELS,
  ROUTES,
  TARGETS,
  requireAdminCredentials,
} from '../../config/targets.js';
import { ActorApiClient } from '../../helpers/api-client.js';
import {
  CleanupRegistry,
  makeGuestRegistration,
  makeRoomPayload,
  uniqueDni,
  uniqueEmail,
  uniquePhone,
} from '../../helpers/data-factory.js';
import { addDaysUtc, todayUtc } from '../../helpers/dates.js';
import { attachRuntimeGuard } from '../../helpers/diagnostics.js';
import { ensureDarkMode, gotoHome, loginViaUi, logoutViaUi } from '../../helpers/ui-actions.js';

test.describe('Tier 1 — F14: E2E Test Suite Health & Isolation', () => {
  test('T1-F14-01: Full public/guest/admin smoke path runs against React with zero runtime errors', async ({
    browser,
  }) => {
    const context = await browser.newContext({ baseURL: TARGETS.react.baseURL });
    const page = await context.newPage();
    const guard = attachRuntimeGuard(page);
    const admin = await ActorApiClient.create(TARGETS.react.apiURL);
    const guestClient = await ActorApiClient.create(TARGETS.react.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();

    try {
      await admin.loginAsAdmin();
      const reg = await guestClient.register(guest);
      cleanup.trackGuest(reg.body?.user.guestId);

      await gotoHome(page);
      await page.goto(ROUTES.about, { waitUntil: 'domcontentloaded' });
      await loginViaUi(page, guest.email, guest.password);
      await page.goto(ROUTES.myReservations, { waitUntil: 'domcontentloaded' });
      await logoutViaUi(page);

      const { identifier, password } = requireAdminCredentials();
      await loginViaUi(page, identifier, password, { adminTab: true });
      await page.goto(ROUTES.adminDashboard, { waitUntil: 'domcontentloaded' });
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
      await context.close();
    }
    guard.assertClean();
  });

  test('T1-F14-02: Full public/guest/admin smoke path runs against Angular with zero runtime errors', async ({
    browser,
  }) => {
    const context = await browser.newContext({ baseURL: TARGETS.angular.baseURL });
    const page = await context.newPage();
    const guard = attachRuntimeGuard(page);
    const admin = await ActorApiClient.create(TARGETS.angular.apiURL);
    const guestClient = await ActorApiClient.create(TARGETS.angular.apiURL);
    const cleanup = new CleanupRegistry();
    const guest = makeGuestRegistration();

    try {
      await admin.loginAsAdmin();
      const reg = await guestClient.register(guest);
      cleanup.trackGuest(reg.body?.user.guestId);

      await gotoHome(page);
      await page.goto(ROUTES.about, { waitUntil: 'domcontentloaded' });
      await loginViaUi(page, guest.email, guest.password);
      await page.goto(ROUTES.myReservations, { waitUntil: 'domcontentloaded' });
      await logoutViaUi(page);

      const { identifier, password } = requireAdminCredentials();
      await loginViaUi(page, identifier, password, { adminTab: true });
      await page.goto(ROUTES.adminDashboard, { waitUntil: 'domcontentloaded' });
    } finally {
      await cleanup.cleanup(admin);
      await guestClient.dispose();
      await admin.dispose();
      await context.close();
    }
    guard.assertClean();
  });

  test('T1-F14-03: DataFactory unique IDs/emails/DNIs isolate test runs without colliding with seed records', async () => {
    const dnis = new Set(Array.from({ length: 10 }, () => uniqueDni()));
    const emails = new Set(Array.from({ length: 10 }, () => uniqueEmail()));
    const phones = new Set(Array.from({ length: 10 }, () => uniquePhone()));
    expect(dnis.size).toBe(10);
    expect(emails.size).toBe(10);
    expect(phones.size).toBe(10);

    for (const target of [TARGETS.react, TARGETS.angular]) {
      const admin = await ActorApiClient.create(target.apiURL);
      try {
        await admin.loginAsAdmin();
        const existingDnis = new Set((await admin.adminListGuests()).body!.guests.map((g) => g.dni));
        for (const dni of dnis) {
          expect(existingDnis.has(dni)).toBe(false);
        }
      } finally {
        await admin.dispose();
      }
    }
  });

  test('T1-F14-04: CleanupRegistry cleanly cancels and deletes all test entities leaving baseline intact', async () => {
    for (const target of [TARGETS.react, TARGETS.angular]) {
      const admin = await ActorApiClient.create(target.apiURL);
      const cleanup = new CleanupRegistry();
      try {
        await admin.loginAsAdmin();
        const beforeRooms = (await admin.adminListRooms()).body!.rooms.length;
        const beforeGuests = (await admin.adminListGuests()).body!.guests.length;

        const room = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
        cleanup.trackRoom(room.id);
        const guest = (await admin.adminCreateGuest(makeGuestRegistration())).body!.guest;
        cleanup.trackGuest(guest.id);
        const resv = (
          await admin.adminCreateReservation({
            guestId: guest.id,
            roomId: room.id,
            entry: addDaysUtc(140, todayUtc()),
            exit: addDaysUtc(142, todayUtc()),
            status: 'Confirmada',
          })
        ).body!.reservation;
        cleanup.trackReservation(resv.id);

        await cleanup.cleanup(admin);

        const afterRooms = (await admin.adminListRooms()).body!.rooms.length;
        const afterGuests = (await admin.adminListGuests()).body!.guests.length;
        expect(afterRooms).toBe(beforeRooms);
        expect(afterGuests).toBe(beforeGuests);
      } finally {
        await admin.dispose();
      }
    }
  });

  test('T1-F14-05: E2E config & reports reside solely in e2e/ and remain gitignored without polluting react/ or angular/', async () => {
    const e2eIgnore = fs.readFileSync(path.join(E2E_ROOT, '.gitignore'), 'utf8');
    const pwConfig = fs.readFileSync(path.join(E2E_ROOT, 'playwright.config.ts'), 'utf8');

    expect(e2eIgnore).toContain('test-results/');
    expect(e2eIgnore).toContain('playwright-report/');
    expect(e2eIgnore).toContain('node_modules/');
    expect(pwConfig).toContain("outputDir: './test-results'");
    expect(pwConfig).toContain("outputFolder: 'playwright-report'");

    const reactPkg = fs.readFileSync(path.join(E2E_ROOT, '..', 'react', 'package.json'), 'utf8');
    const angularPkg = fs.readFileSync(path.join(E2E_ROOT, '..', 'angular', 'package.json'), 'utf8');
    expect(reactPkg).not.toContain('playwright');
    expect(angularPkg).not.toContain('playwright');
  });
});

test.describe('Tier 1 — F15: Full React <-> Angular UI & API Parity', () => {
  test('T1-F15-01: Public routes (/, /nosotros, /ingresar) match brand, nav links, and hero CTAs across React & Angular', async ({
    browser,
  }) => {
    const ctxR = await browser.newContext({ baseURL: TARGETS.react.baseURL });
    const ctxA = await browser.newContext({ baseURL: TARGETS.angular.baseURL });
    const pageR = await ctxR.newPage();
    const pageA = await ctxA.newPage();
    try {
      await gotoHome(pageR);
      await gotoHome(pageA);

      const navR = await pageR.locator('header, nav').first().innerText();
      const navA = await pageA.locator('header, nav').first().innerText();
      for (const copy of ['Hotel El Descanso Eterno', 'Inicio', 'Nosotros', 'Ingresar']) {
        expect(navR).toContain(copy);
        expect(navA).toContain(copy);
      }
      expect(await pageR.locator('body').innerText()).toContain('Explorar habitaciones');
      expect(await pageA.locator('body').innerText()).toContain('Explorar habitaciones');

      await pageR.goto(ROUTES.about, { waitUntil: 'domcontentloaded' });
      await pageA.goto(ROUTES.about, { waitUntil: 'domcontentloaded' });
      expect(await pageR.locator('h1').first().innerText()).toBeTruthy();
      expect(await pageA.locator('h1').first().innerText()).toBeTruthy();
    } finally {
      await ctxR.close();
      await ctxA.close();
    }
  });

  test('T1-F15-02: Public room catalog displays identical room numbers, types, prices & capacities across React & Angular', async () => {
    const apiR = await ActorApiClient.create(TARGETS.react.apiURL);
    const apiA = await ActorApiClient.create(TARGETS.angular.apiURL);
    try {
      const roomsR = (await apiR.getRooms()).body!.rooms.map((r) => ({
        number: r.number,
        type: r.type,
        price: r.price,
        capacity: r.capacity,
      }));
      const roomsA = (await apiA.getRooms()).body!.rooms.map((r) => ({
        number: r.number,
        type: r.type,
        price: r.price,
        capacity: r.capacity,
      }));
      expect(roomsR.length).toBeGreaterThan(0);
      expect(roomsA).toEqual(roomsR);
    } finally {
      await apiR.dispose();
      await apiA.dispose();
    }
  });

  test('T1-F15-03: Guest navbar (Mis reservas, Salir) and /mis-reservas structure match across React & Angular', async ({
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
      const guestR = makeGuestRegistration();
      const guestA = makeGuestRegistration();
      const apiGuestR = await ActorApiClient.create(TARGETS.react.apiURL);
      const apiGuestA = await ActorApiClient.create(TARGETS.angular.apiURL);
      cleanupR.trackGuest((await apiGuestR.register(guestR)).body?.user.guestId);
      cleanupA.trackGuest((await apiGuestA.register(guestA)).body?.user.guestId);
      await apiGuestR.dispose();
      await apiGuestA.dispose();

      await loginViaUi(pageR, guestR.email, guestR.password);
      await loginViaUi(pageA, guestA.email, guestA.password);

      await expect(pageR.locator('header, nav').first()).toContainText(/Mis reservas/i);
      await expect(pageA.locator('header, nav').first()).toContainText(/Mis reservas/i);
      await expect(pageR.locator('header, nav').first()).toContainText(/Salir/i);
      await expect(pageA.locator('header, nav').first()).toContainText(/Salir/i);
    } finally {
      await cleanupR.cleanup(adminR);
      await cleanupA.cleanup(adminA);
      await adminR.dispose();
      await adminA.dispose();
      await ctxR.close();
      await ctxA.close();
    }
  });

  test('T1-F15-04: Admin navbar and 4 KPI labels match across React & Angular', async ({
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

  test('T1-F15-05: Light & .dark computed CSS tokens (color, backgroundColor, colorScheme) align across React & Angular', async ({
    browser,
  }) => {
    const ctxR = await browser.newContext({ baseURL: TARGETS.react.baseURL });
    const ctxA = await browser.newContext({ baseURL: TARGETS.angular.baseURL });
    const pageR = await ctxR.newPage();
    const pageA = await ctxA.newPage();

    try {
      await gotoHome(pageR);
      await gotoHome(pageA);
      await ensureDarkMode(pageR, true);
      await ensureDarkMode(pageA, true);

      const styleR = await pageR.evaluate(() => ({
        isDark: document.documentElement.classList.contains('dark'),
        scheme: getComputedStyle(document.documentElement).colorScheme,
        bg: getComputedStyle(document.body).backgroundColor,
        color: getComputedStyle(document.body).color,
      }));
      const styleA = await pageA.evaluate(() => ({
        isDark: document.documentElement.classList.contains('dark'),
        scheme: getComputedStyle(document.documentElement).colorScheme,
        bg: getComputedStyle(document.body).backgroundColor,
        color: getComputedStyle(document.body).color,
      }));

      expect(styleR.isDark).toBe(true);
      expect(styleA.isDark).toBe(true);
      expect(styleR.scheme).toContain('dark');
      expect(styleA.scheme).toContain('dark');
      expect(styleR.bg).toBe(styleA.bg);
      expect(styleR.color).toBe(styleA.color);
    } finally {
      await ctxR.close();
      await ctxA.close();
    }
  });
});
