import { expect, test } from '@playwright/test';
import {
  FORBIDDEN_PUBLIC_COPY,
  ROUTES,
  resolveTarget,
} from '../../config/targets.js';
import { ActorApiClient } from '../../helpers/api-client.js';
import { CleanupRegistry, makeGuestRegistration, makeRoomPayload } from '../../helpers/data-factory.js';
import { addDaysUtc, findFreeWindow, todayUtc } from '../../helpers/dates.js';
import { attachRuntimeGuard } from '../../helpers/diagnostics.js';
import { gotoHome, openFirstAvailableRoomBooking } from '../../helpers/ui-actions.js';

test.describe('Tier 1 — F1: Public Landing & Hero', () => {
  test('T1-F1-01: Home renders brand, hero, gallery/carousel, services bento, and testimonials', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    await gotoHome(page);

    await expect(page.getByText('Hotel El Descanso Eterno').first()).toBeVisible();
    await expect(page.locator('main, section').first()).toBeVisible();
    await expect(page.locator('#habitaciones')).toBeVisible();

    const bodyText = await page.locator('body').innerText();
    expect(bodyText.length).toBeGreaterThan(200);
    expect(bodyText).toMatch(/servicios|amenidades|experiencias/i);
    expect(bodyText).toMatch(/testimonios|hu[eé]spedes|opiniones|rese[nñ]as/i);
    expect(await page.locator('img').count()).toBeGreaterThan(0);

    guard.assertClean();
  });

  test('T1-F1-02: Hero on / exposes ONLY public CTAs and hides admin actions', async ({ page }) => {
    const guard = attachRuntimeGuard(page);
    await gotoHome(page);

    await expect(
      page.getByRole('link', { name: /explorar habitaciones/i }).or(
        page.getByRole('button', { name: /explorar habitaciones/i }),
      ).first(),
    ).toBeVisible();

    await expect(
      page.getByRole('link', { name: /sobre nosotros/i }).or(
        page.getByRole('button', { name: /sobre nosotros/i }),
      ).first(),
    ).toBeVisible();

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('Nueva Reserva');
    expect(bodyText).not.toContain('Ver Reservas');
    await expect(page.locator('a[href="/admin"], a[href="/reservas"], a[href="/huespedes"], a[href="/habitaciones-admin"]')).toHaveCount(0);

    guard.assertClean();
  });

  test('T1-F1-03: Public / hides all 4 admin KPI cards', async ({ page }) => {
    const guard = attachRuntimeGuard(page);
    await gotoHome(page);

    const bodyText = await page.locator('body').innerText();
    for (const forbidden of FORBIDDEN_PUBLIC_COPY) {
      expect(bodyText, `Public / must not render '${forbidden}'`).not.toContain(forbidden);
    }

    guard.assertClean();
  });

  test('T1-F1-04: Clicking "Explorar habitaciones" scrolls #habitaciones into viewport', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    await gotoHome(page);

    const cta = page
      .getByRole('link', { name: /explorar habitaciones/i })
      .or(page.getByRole('button', { name: /explorar habitaciones/i }))
      .first();
    await cta.click();

    await expect(page.locator('#habitaciones')).toBeInViewport();
    guard.assertClean();
  });

  test('T1-F1-05: Navigating to /nosotros renders hotel story & values with zero admin links', async ({
    page,
  }) => {
    const guard = attachRuntimeGuard(page);
    await gotoHome(page);

    const navAbout = page
      .locator('header, nav')
      .first()
      .getByRole('link', { name: /^nosotros$/i })
      .first();
    await navAbout.click();
    await expect(page).toHaveURL(/\/nosotros$/);

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).toMatch(/historia|nosotros|misi[oó]n|valores|hotel el descanso eterno/i);
    await expect(
      page.locator('a[href="/admin"], a[href="/reservas"], a[href="/huespedes"], a[href="/habitaciones-admin"]'),
    ).toHaveCount(0);

    guard.assertClean();
  });
});

test.describe('Tier 1 — F2: Public Room Catalog & Availability', () => {
  test('T1-F2-01: GET /api/rooms returns 200 JSON with expected PublicRoom schema', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const res = await anon.getRooms();
      expect(res.status).toBe(200);
      expect(res.headers['content-type'] || '').toContain('application/json');
      expect(Array.isArray(res.body?.rooms)).toBe(true);
      expect(res.body!.rooms.length).toBeGreaterThan(0);

      for (const room of res.body!.rooms) {
        expect(typeof room.id).toBe('number');
        expect(typeof room.number).toBe('string');
        expect(typeof room.type).toBe('string');
        expect(typeof room.price).toBe('number');
        expect(typeof room.capacity).toBe('number');
        expect(['Disponible', 'Ocupada', 'Mantenimiento']).toContain(room.status);
        expect(room.available).toBe(room.status === 'Disponible');
        expect(typeof room.description).toBe('string');
        expect(Array.isArray(room.amenities)).toBe(true);
        expect(typeof room.image).toBe('string');
        expect(Array.isArray(room.bookedRanges)).toBe(true);
      }
    } finally {
      await anon.dispose();
    }
  });

  test('T1-F2-02: GET /api/rooms bookedRanges contain ONLY entry/exit and zero guest PII', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    try {
      let res = await anon.getRooms();
      expect(res.status).toBe(200);
      let totalRangesChecked = res.body!.rooms.reduce(
        (acc, room) => acc + room.bookedRanges.length,
        0,
      );

      if (totalRangesChecked === 0) {
        await admin.loginAsAdmin();
        const room = (await admin.adminCreateRoom(makeRoomPayload({ status: 'Disponible' }))).body!.room;
        cleanup.trackRoom(room.id);
        const guest = (await admin.adminCreateGuest(makeGuestRegistration())).body!.guest;
        cleanup.trackGuest(guest.id);
        const resv = (
          await admin.adminCreateReservation({
            guestId: guest.id,
            roomId: room.id,
            entry: addDaysUtc(85, todayUtc()),
            exit: addDaysUtc(88, todayUtc()),
            status: 'Confirmada',
            observations: 'Secret PII Check',
          })
        ).body!.reservation;
        cleanup.trackReservation(resv.id);

        res = await anon.getRooms();
        expect(res.status).toBe(200);
        totalRangesChecked = res.body!.rooms.reduce(
          (acc, r) => acc + r.bookedRanges.length,
          0,
        );
      }

      expect(totalRangesChecked).toBeGreaterThan(0);
      const raw = res.rawText;
      for (const piiKey of ['"guestId"', '"guestName"', '"dni"', '"email"', '"phone"', '"observations"', '"cancelReason"']) {
        expect(raw, `Public /api/rooms must not expose ${piiKey}`).not.toContain(piiKey);
      }
      for (const room of res.body!.rooms) {
        for (const range of room.bookedRanges) {
          expect(Object.keys(range).sort()).toEqual(['entry', 'exit']);
          expect(range.entry).toMatch(/^\d{4}-\d{2}-\d{2}$/);
          expect(range.exit).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        }
      }
    } finally {
      await cleanup.cleanup(admin).catch(() => undefined);
      await admin.dispose();
      await anon.dispose();
    }
  });

  test('T1-F2-03: Public #habitaciones catalog renders room cards with price, capacity, amenities & status', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const roomsRes = await anon.getRooms();
      expect(roomsRes.status).toBe(200);
      const firstRoom = roomsRes.body!.rooms[0];

      await gotoHome(page);
      const catalog = page.locator('#habitaciones');
      await catalog.scrollIntoViewIfNeeded();
      await expect(catalog).toContainText(firstRoom.number);
      await expect(catalog).toContainText(firstRoom.type);
      await expect(catalog).toContainText(String(firstRoom.price));
      await expect(catalog).toContainText(firstRoom.status);
    } finally {
      await anon.dispose();
    }
    guard.assertClean();
  });

  test('T1-F2-04: Opening room booking UI computes live nights and total = nights * price', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const anon = await ActorApiClient.create(target.apiURL);
    try {
      const roomsRes = await anon.getRooms();
      const avail = roomsRes.body!.rooms.find((r) => r.status === 'Disponible');
      expect(avail).toBeDefined();
      const window3 = findFreeWindow(avail!.bookedRanges, 3, 45);

      await gotoHome(page);
      const dialog = await openFirstAvailableRoomBooking(
        page,
        window3.entry,
        window3.exit,
        'Vista tranquila',
        avail!.number,
      );

      const expectedTotal = 3 * avail!.price;
      const dialogText = await dialog.innerText();
      expect(dialogText).toMatch(/3\s*noches?/i);
      expect(dialogText).toContain(String(expectedTotal));
    } finally {
      await anon.dispose();
    }
    guard.assertClean();
  });

  test('T1-F2-05: GET /api/rooms?entry=A&exit=B marks overlapping or Mantenimiento rooms unavailable', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const anon = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const createdRoom = await admin.adminCreateRoom(makeRoomPayload({ status: 'Disponible' }));
      expect(createdRoom.status).toBe(201);
      const room = createdRoom.body!.room;
      cleanup.trackRoom(room.id);

      const maintRoomRes = await admin.adminCreateRoom(makeRoomPayload({ status: 'Mantenimiento' }));
      expect(maintRoomRes.status).toBe(201);
      const maintRoom = maintRoomRes.body!.room;
      cleanup.trackRoom(maintRoom.id);

      const guestRes = await admin.adminCreateGuest(makeGuestRegistration());
      expect(guestRes.status).toBe(201);
      cleanup.trackGuest(guestRes.body!.guest.id);

      const entryBooked = addDaysUtc(90, todayUtc());
      const exitBooked = addDaysUtc(93, todayUtc());
      const resv = await admin.adminCreateReservation({
        guestId: guestRes.body!.guest.id,
        roomId: room.id,
        entry: entryBooked,
        exit: exitBooked,
        status: 'Confirmada',
        observations: 'F2-05 range test',
      });
      expect(resv.status).toBe(201);
      cleanup.trackReservation(resv.body!.reservation.id);

      const overlapQuery = await anon.getRooms({
        entry: addDaysUtc(91, todayUtc()),
        exit: addDaysUtc(94, todayUtc()),
      });
      expect(overlapQuery.status).toBe(200);
      const matchedOverlap = overlapQuery.body!.rooms.find((r) => r.id === room.id);
      expect(matchedOverlap).toBeDefined();
      expect(matchedOverlap!.availableForRange ?? matchedOverlap!.available).toBe(false);

      const freeQuery = await anon.getRooms({
        entry: addDaysUtc(93, todayUtc()),
        exit: addDaysUtc(95, todayUtc()),
      });
      expect(freeQuery.status).toBe(200);
      const matchedFree = freeQuery.body!.rooms.find((r) => r.id === room.id);
      expect(matchedFree).toBeDefined();
      expect(matchedFree!.availableForRange ?? matchedFree!.available).toBe(true);

      const matchedMaint = freeQuery.body!.rooms.find((r) => r.id === maintRoom.id);
      expect(matchedMaint).toBeDefined();
      expect(matchedMaint!.status).toBe('Mantenimiento');
      expect(matchedMaint!.availableForRange ?? matchedMaint!.available).toBe(false);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
      await anon.dispose();
    }
  });
});
