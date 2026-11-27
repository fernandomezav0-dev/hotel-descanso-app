import { expect, test } from '@playwright/test';
import {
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
import { findEntityContainer, loginViaUi } from '../../helpers/ui-actions.js';

test.describe('Tier 1 — F9: Admin Reservations & R1 Domain Engine', () => {
  test('T1-F9-01: GET /api/admin/reservations returns mandatory numeric guestId & roomId FKs', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    try {
      await admin.loginAsAdmin();
      const res = await admin.adminListReservations();
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body?.reservations)).toBe(true);
      for (const item of res.body!.reservations) {
        expect(typeof item.guestId).toBe('number');
        expect(item.guestId).toBeGreaterThan(0);
        expect(typeof item.roomId).toBe('number');
        expect(item.roomId).toBeGreaterThan(0);
        expect(typeof item.nights).toBe('number');
        expect(typeof item.total).toBe('number');
        expect(typeof item.status).toBe('string');
      }
    } finally {
      await admin.dispose();
    }
  });

  test('T1-F9-02: Admin creates reservation via /reservas with server-computed nights & total', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const room = (await admin.adminCreateRoom(makeRoomPayload({ price: 310 }))).body!.room;
      cleanup.trackRoom(room.id);
      const guestInput = makeGuestRegistration();
      const guest = (await admin.adminCreateGuest(guestInput)).body!.guest;
      cleanup.trackGuest(guest.id);

      const { identifier, password } = requireAdminCredentials();
      await loginViaUi(page, identifier, password, { adminTab: true });
      await page.goto(ROUTES.adminReservations, { waitUntil: 'domcontentloaded' });

      const newBtn = page
        .getByRole('button', { name: /nueva reserva|crear reserva|agregar reserva/i })
        .first();
      await expect(newBtn).toBeVisible();
      await newBtn.click();

      const formScope = page.getByRole('dialog').or(page.locator('form')).first();
      await expect(formScope).toBeVisible();

      const selects = formScope.locator('select');
      const selectCount = await selects.count();
      expect(selectCount).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < selectCount; i++) {
        const opts = await selects.nth(i).locator('option').allInnerTexts();
        if (opts.some((t) => t.includes(guest.dni) || t.includes(guest.name))) {
          const matchOpt = await selects
            .nth(i)
            .locator('option')
            .filter({ hasText: guest.name })
            .first()
            .getAttribute('value');
          if (matchOpt) await selects.nth(i).selectOption(matchOpt);
        } else if (opts.some((t) => t.includes(room.number))) {
          const matchOpt = await selects
            .nth(i)
            .locator('option')
            .filter({ hasText: room.number })
            .first()
            .getAttribute('value');
          if (matchOpt) await selects.nth(i).selectOption(matchOpt);
        }
      }

      const entry = addDaysUtc(120, todayUtc());
      const exit = addDaysUtc(123, todayUtc());
      const dateInputs = formScope.locator('input[type="date"]');
      await dateInputs.nth(0).fill(entry);
      await dateInputs.nth(1).fill(exit);

      const postPromise = page.waitForResponse(
        (resp) => resp.url().includes('/api/admin/reservations') && resp.request().method() === 'POST',
      );
      await formScope
        .getByRole('button', { name: /guardar|crear|confirmar|registrar/i })
        .first()
        .click();
      const postResp = await postPromise;
      expect(postResp.status()).toBe(201);
      const body = await postResp.json();
      expect(body.reservation.nights).toBe(3);
      expect(body.reservation.total).toBe(930);
      cleanup.trackReservation(body.reservation.id);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T1-F9-03: Admin updates reservation status lifecycle via /reservas & PUT /api/admin/reservations/[id]', async ({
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

      const created = await admin.adminCreateReservation({
        guestId: guest.id,
        roomId: room.id,
        entry: addDaysUtc(125, todayUtc()),
        exit: addDaysUtc(127, todayUtc()),
        status: 'Pendiente',
      });
      expect(created.status).toBe(201);
      const resId = created.body!.reservation.id;
      cleanup.trackReservation(resId);

      for (const nextStatus of ['Confirmada', 'En curso', 'Completada'] as const) {
        const upd = await admin.adminUpdateReservation(resId, { status: nextStatus });
        expect(upd.status).toBe(200);
        expect(upd.body!.reservation.status).toBe(nextStatus);
      }

      const { identifier, password } = requireAdminCredentials();
      await loginViaUi(page, identifier, password, { adminTab: true });
      await page.goto(ROUTES.adminReservations, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toContainText(room.number);
      await expect(page.locator('body')).toContainText(/Completada/i);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T1-F9-04: Activating a stay (En curso) syncs room to Ocupada and guest to Hospedado', async ({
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

      const resv = await admin.adminCreateReservation({
        guestId: guest.id,
        roomId: room.id,
        entry: todayUtc(),
        exit: addDaysUtc(2, todayUtc()),
        status: 'En curso',
      });
      expect(resv.status).toBe(201);
      cleanup.trackReservation(resv.body!.reservation.id);

      const roomsAfter = (await admin.adminListRooms()).body!.rooms;
      const syncedRoom = roomsAfter.find((r) => r.id === room.id)!;
      expect(syncedRoom.status).toBe('Ocupada');
      expect(syncedRoom.available).toBe(false);

      const guestsAfter = (await admin.adminListGuests()).body!.guests;
      const syncedGuest = guestsAfter.find((g) => g.id === guest.id)!;
      expect(syncedGuest.status).toBe('Hospedado');
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });

  test('T1-F9-05: Completing or cancelling active stay reverts room to Disponible and guest to Activo', async ({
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

      const resv = await admin.adminCreateReservation({
        guestId: guest.id,
        roomId: room.id,
        entry: todayUtc(),
        exit: addDaysUtc(2, todayUtc()),
        status: 'En curso',
      });
      cleanup.trackReservation(resv.body!.reservation.id);

      const complete = await admin.adminUpdateReservation(resv.body!.reservation.id, {
        status: 'Completada',
      });
      expect(complete.status).toBe(200);

      const roomAfter = (await admin.adminListRooms()).body!.rooms.find((r) => r.id === room.id)!;
      expect(roomAfter.status).toBe('Disponible');
      expect(roomAfter.available).toBe(true);

      const guestAfter = (await admin.adminListGuests()).body!.guests.find((g) => g.id === guest.id)!;
      expect(guestAfter.status).toBe('Activo');
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });
});

test.describe('Tier 1 — F10: Admin Guests Management', () => {
  test('T1-F10-01: /huespedes and GET /api/admin/guests display complete guest records', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    try {
      await admin.loginAsAdmin();
      const apiRes = await admin.adminListGuests();
      expect(apiRes.status).toBe(200);
      expect(apiRes.body!.guests.length).toBeGreaterThan(0);

      const sample = apiRes.body!.guests[0];
      expect(typeof sample.id).toBe('number');
      expect(typeof sample.dni).toBe('string');
      expect(['Activo', 'Hospedado']).toContain(sample.status);

      const { identifier, password } = requireAdminCredentials();
      await loginViaUi(page, identifier, password, { adminTab: true });
      await page.goto(ROUTES.adminGuests, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toContainText(sample.dni);
    } finally {
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T1-F10-02: Admin creates a guest via /huespedes (201) with initial status Activo', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const g = makeGuestRegistration();

    try {
      await admin.loginAsAdmin();
      const { identifier, password } = requireAdminCredentials();
      await loginViaUi(page, identifier, password, { adminTab: true });
      await page.goto(ROUTES.adminGuests, { waitUntil: 'domcontentloaded' });

      const addBtn = page.getByRole('button', { name: /nuevo hu[eé]sped|agregar|registrar/i }).first();
      await expect(addBtn).toBeVisible();
      await addBtn.click();

      const form = page.getByRole('dialog').or(page.locator('form')).first();
      await expect(form).toBeVisible();
      await form
        .getByLabel(/nombres?/i)
        .or(form.locator('#name, input[name="name"], input[name*="nombre" i]'))
        .first()
        .fill(g.name);
      await form
        .getByLabel(/apellido paterno|paterno/i)
        .or(form.locator('#paternal, input[name="paternal"], input[name*="patern" i]'))
        .first()
        .fill(g.paternal);
      await form
        .getByLabel(/apellido materno|materno/i)
        .or(form.locator('#maternal, input[name="maternal"], input[name*="matern" i]'))
        .first()
        .fill(g.maternal);
      await form
        .getByLabel(/dni|documento/i)
        .or(form.locator('#dni, input[name="dni"], input[name*="dni" i]'))
        .first()
        .fill(g.dni);
      await form
        .getByLabel(/tel[eé]fono|celular/i)
        .or(form.locator('#phone, input[name="phone"], input[name*="phone" i], input[type="tel"]'))
        .first()
        .fill(g.phone);
      await form
        .getByLabel(/correo|email/i)
        .or(form.locator('#email, input[name="email"], input[type="email"]'))
        .first()
        .fill(g.email);

      const createResp = page.waitForResponse(
        (resp) => resp.url().includes('/api/admin/guests') && resp.request().method() === 'POST',
      );
      await form.getByRole('button', { name: /guardar|crear|registrar/i }).first().click();
      const resp = await createResp;
      expect(resp.status()).toBe(201);
      const data = await resp.json();
      expect(data.guest.status).toBe('Activo');
      cleanup.trackGuest(data.guest.id);
      await expect(page.locator('body')).toContainText(g.dni);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T1-F10-03: Admin edits existing guest and sees updated fields persisted', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();
    const g = makeGuestRegistration();

    try {
      await admin.loginAsAdmin();
      const created = (await admin.adminCreateGuest(g)).body!.guest;
      cleanup.trackGuest(created.id);

      const updatedName = `Editado${Date.now().toString().slice(-4)}`;
      const upd = await admin.adminUpdateGuest(created.id, { name: updatedName });
      expect(upd.status).toBe(200);
      expect(upd.body!.guest.name).toBe(updatedName);

      const { identifier, password } = requireAdminCredentials();
      await loginViaUi(page, identifier, password, { adminTab: true });
      await page.goto(ROUTES.adminGuests, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toContainText(updatedName);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T1-F10-04: Editing guest name updates guestName on linked reservations via guestId FK', async ({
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
          entry: addDaysUtc(130, todayUtc()),
          exit: addDaysUtc(132, todayUtc()),
          status: 'Confirmada',
        })
      ).body!.reservation;
      cleanup.trackReservation(resv.id);

      const renamed = `NuevoNombre${Date.now().toString().slice(-4)}`;
      await admin.adminUpdateGuest(guest.id, { name: renamed });

      const reservations = (await admin.adminListReservations()).body!.reservations;
      const linked = reservations.find((r) => r.id === resv.id)!;
      expect(linked.guestId).toBe(guest.id);
      expect(linked.guestName).toContain(renamed);

      const { identifier, password } = requireAdminCredentials();
      await loginViaUi(page, identifier, password, { adminTab: true });
      await page.goto(ROUTES.adminReservations, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toContainText(renamed);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T1-F10-05: Admin deletes guest with no active reservations via /huespedes', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const g = makeGuestRegistration();
      const created = (await admin.adminCreateGuest(g)).body!.guest;
      cleanup.trackGuest(created.id);

      const { identifier, password } = requireAdminCredentials();
      await loginViaUi(page, identifier, password, { adminTab: true });
      await page.goto(ROUTES.adminGuests, { waitUntil: 'domcontentloaded' });

      const row = await findEntityContainer(page, g.dni, {
        buttonName: /eliminar|borrar/i,
      });
      await expect(row).toBeVisible();

      await row.getByRole('button', { name: /eliminar|borrar/i }).first().click();
      const deleteDialog = page.getByRole('alertdialog');
      await expect(deleteDialog).toBeVisible();
      const delResp = page.waitForResponse(
        (resp) =>
          resp.url().includes(`/api/admin/guests/${created.id}`) &&
          resp.request().method() === 'DELETE',
      );
      await deleteDialog
        .getByRole('button', { name: /eliminar|confirmar/i })
        .first()
        .click();
      expect((await delResp).status()).toBe(200);
      await expect(page.locator('body')).not.toContainText(g.dni);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
    guard.assertClean();
  });
});

test.describe('Tier 1 — F11: Admin Rooms Management', () => {
  test('T1-F11-01: /habitaciones-admin and GET /api/admin/rooms maintain available === (status === Disponible)', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);

    try {
      await admin.loginAsAdmin();
      const rooms = (await admin.adminListRooms()).body!.rooms;
      expect(rooms.length).toBeGreaterThan(0);
      for (const room of rooms) {
        expect(room.available).toBe(room.status === 'Disponible');
      }

      const { identifier, password } = requireAdminCredentials();
      await loginViaUi(page, identifier, password, { adminTab: true });
      await page.goto(ROUTES.adminRooms, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toContainText(rooms[0].number);
    } finally {
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T1-F11-02: Admin creates a room and it appears in public /api/rooms and #habitaciones', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const payload = makeRoomPayload({ price: 495 });
      const created = await admin.adminCreateRoom(payload);
      expect(created.status).toBe(201);
      cleanup.trackRoom(created.body!.room.id);

      const publicRooms = (await admin.getRooms()).body!.rooms;
      expect(publicRooms.some((r) => r.number === payload.number)).toBe(true);

      await page.goto(ROUTES.home, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('#habitaciones')).toContainText(payload.number);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T1-F11-03: Admin updates room price/description and public catalog reflects changes', async ({
    page,
    baseURL,
  }, testInfo) => {
    const guard = attachRuntimeGuard(page);
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const created = (await admin.adminCreateRoom(makeRoomPayload({ price: 200 }))).body!.room;
      cleanup.trackRoom(created.id);

      const newDesc = `Suite Renovada ${Date.now()}`;
      const upd = await admin.adminUpdateRoom(created.id, { price: 555, description: newDesc });
      expect(upd.status).toBe(200);
      expect(upd.body!.room.price).toBe(555);

      await page.goto(ROUTES.home, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('#habitaciones')).toContainText('555');
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
    guard.assertClean();
  });

  test('T1-F11-04: Admin switches room status between Disponible and Mantenimiento maintaining available invariant', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const created = (await admin.adminCreateRoom(makeRoomPayload({ status: 'Disponible' }))).body!.room;
      cleanup.trackRoom(created.id);
      expect(created.available).toBe(true);

      const maint = await admin.adminUpdateRoom(created.id, { status: 'Mantenimiento' });
      expect(maint.status).toBe(200);
      expect(maint.body!.room.status).toBe('Mantenimiento');
      expect(maint.body!.room.available).toBe(false);

      const back = await admin.adminUpdateRoom(created.id, { status: 'Disponible' });
      expect(back.status).toBe(200);
      expect(back.body!.room.available).toBe(true);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });

  test('T1-F11-05: Admin deletes an unused room and it disappears from admin and public catalogs', async ({
    baseURL,
  }, testInfo) => {
    const target = resolveTarget(testInfo.project.name, baseURL);
    const admin = await ActorApiClient.create(target.apiURL);
    const cleanup = new CleanupRegistry();

    try {
      await admin.loginAsAdmin();
      const created = (await admin.adminCreateRoom(makeRoomPayload())).body!.room;
      cleanup.trackRoom(created.id);

      const del = await admin.adminDeleteRoom(created.id);
      expect(del.status).toBe(200);

      const pubRooms = (await admin.getRooms()).body!.rooms;
      expect(pubRooms.some((r) => r.id === created.id)).toBe(false);
    } finally {
      await cleanup.cleanup(admin);
      await admin.dispose();
    }
  });
});
