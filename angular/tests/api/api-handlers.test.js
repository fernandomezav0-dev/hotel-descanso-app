import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { addDaysUtc, todayUtc } from '../../api/_lib/domain.js'
import { dispatchApiRequest } from '../../api/_router.js'

function createMockRes() {
  const headers = new Map()
  return {
    statusCode: 200,
    headersSent: false,
    writableEnded: false,
    bodyText: '',
    setHeader(name, value) {
      headers.set(name.toLowerCase(), value)
    },
    getHeader(name) {
      return headers.get(name.toLowerCase())
    },
    end(chunk = '') {
      this.bodyText += String(chunk)
      this.writableEnded = true
      this.headersSent = true
    },
    getJson() {
      return this.bodyText ? JSON.parse(this.bodyText) : null
    },
    getCookies() {
      const raw = headers.get('set-cookie')
      if (!raw) return []
      return Array.isArray(raw) ? raw : [raw]
    },
  }
}

async function callApi(method, url, { body = undefined, rawStream = undefined, cookie = '' } = {}) {
  const req = rawStream !== undefined ? Readable.from([Buffer.from(rawStream, 'utf8')]) : new EventEmitter()
  req.method = method
  req.url = url
  req.headers = {
    host: '127.0.0.1:4201',
    ...(cookie ? { cookie } : {}),
  }
  if (rawStream === undefined && body !== undefined) {
    req.body = body
  }
  const res = createMockRes()
  await dispatchApiRequest(req, res)
  return {
    status: res.statusCode,
    json: res.getJson(),
    cookies: res.getCookies(),
  }
}

function getCookiePair(cookies) {
  const line = cookies.find((c) => c.startsWith('descanso_session='))
  return line ? line.split(';')[0] : ''
}

describe('HTTP API Handlers Integration', () => {
  let tempDbFile
  let savedEnv

  beforeEach(async () => {
    savedEnv = { ...process.env }
    tempDbFile = path.join(
      os.tmpdir(),
      `hotel-int-test-${Date.now()}-${Math.random().toString(16).slice(2)}.json`,
    )
    process.env.LOCAL_DB_FILE = tempDbFile
    delete process.env.DATABASE_URL
    delete process.env.POSTGRES_URL
    delete process.env.VERCEL
    process.env.NODE_ENV = 'test'
    process.env.AUTH_SECRET = 'integration-test-secret-32-chars-min'
  })

  afterEach(async () => {
    process.env = savedEnv
    await fs.rm(tempDbFile, { force: true })
  })

  it('completes guest registration, pre-login booking confirmation, cancellation & logout', async () => {
    const today = todayUtc()
    const health = await callApi('GET', '/api/health')
    expect(health.status).toBe(200)
    expect(health.json).toEqual({
      ok: true,
      storage: 'local-dev',
      dbConfigured: false,
      missingEnvVars: [],
    })

    const reg = await callApi('POST', '/api/auth/register', {
      body: {
        name: 'Elena',
        paternal: 'Salazar',
        maternal: 'Paredes',
        dni: '74125896',
        phone: '987111222',
        email: 'elena@correo.com',
        password: 'SecretPassword1',
      },
    })
    expect(reg.status).toBe(201)
    const guestCookie = getCookiePair(reg.cookies)

    const me = await callApi('GET', '/api/auth/me', { cookie: guestCookie })
    expect(me.status).toBe(200)
    expect(me.json.authenticated).toBe(true)
    expect(me.json.user.guestId).toBe(4)

    // Create reservation starting today (occupies room 305 immediately!)
    // Spoofed guestId & total must be ignored by server
    const created = await callApi('POST', '/api/my/reservations', {
      cookie: guestCookie,
      body: {
        guestId: 1,
        roomId: 3,
        entry: today,
        exit: addDaysUtc(today, 2),
        total: 1,
        observations: 'Con mascota',
      },
    })
    expect(created.status).toBe(201)
    expect(created.json.reservation.guestId).toBe(4)
    expect(created.json.reservation.total).toBe(460)

    // Concurrent double booking on room 305 rejected 409
    const [r1, r2] = await Promise.all([
      callApi('POST', '/api/my/reservations', {
        cookie: guestCookie,
        body: { roomId: 1, entry: addDaysUtc(today, 10), exit: addDaysUtc(today, 12) },
      }),
      callApi('POST', '/api/my/reservations', {
        cookie: guestCookie,
        body: { roomId: 1, entry: addDaysUtc(today, 11), exit: addDaysUtc(today, 13) },
      }),
    ])
    expect([r1.status, r2.status].sort()).toEqual([201, 409])

    // Guest sees only own reservations
    const myRes = await callApi('GET', '/api/my/reservations', { cookie: guestCookie })
    expect(myRes.status).toBe(200)
    expect(myRes.json.reservations.every((r) => r.guestId === 4)).toBe(true)

    // Room 305 should now be Ocupada in public catalog
    const roomsBeforeCancel = await callApi('GET', '/api/rooms')
    expect(roomsBeforeCancel.json.rooms.find((r) => r.id === 3)?.status).toBe('Ocupada')

    // Cancel own reservation -> Room 305 reverts to Disponible
    const cancelled = await callApi('PATCH', `/api/my/reservations/${created.json.reservation.id}/cancel`, {
      cookie: guestCookie,
      body: { reason: 'Cambio de planes' },
    })
    expect(cancelled.status).toBe(200)
    expect(cancelled.json.reservation.status).toBe('Anulada')

    const roomsAfterCancel = await callApi('GET', '/api/rooms')
    expect(roomsAfterCancel.json.rooms.find((r) => r.id === 3)?.status).toBe('Disponible')

    const logout = await callApi('POST', '/api/auth/logout', { cookie: guestCookie })
    expect(logout.status).toBe(200)
    expect(logout.cookies[0]).toContain('Max-Age=0')
  })

  it('supports full admin CRUD, status sync on room reassignment, and ID delete guards', async () => {
    const today = todayUtc()
    const badLogin = await callApi('POST', '/api/auth/login', {
      body: { identifier: 'admin', password: 'wrong' },
    })
    expect(badLogin.status).toBe(401)

    const login = await callApi('POST', '/api/auth/login', {
      body: { identifier: 'admin', password: process.env.DEV_ADMIN_PASSWORD || 'admin123' },
    })
    expect(login.status).toBe(200)
    expect(login.json.user.role).toBe('admin')
    const adminCookie = getCookiePair(login.cookies)

    const metrics = await callApi('GET', '/api/admin/metrics', { cookie: adminCookie })
    expect(metrics.status).toBe(200)
    expect(metrics.json).toEqual({
      activeReservations: 2,
      availableRooms: 2,
      totalGuests: 3,
      confirmedRevenue: 740,
    })

    // Cannot delete room 1 or guest 2 while active reservations exist
    expect((await callApi('DELETE', '/api/admin/rooms/1', { cookie: adminCookie })).status).toBe(409)
    expect((await callApi('DELETE', '/api/admin/guests/2', { cookie: adminCookie })).status).toBe(409)

    // Reassign reservation #2 from room 2 to room 3 -> room 2 becomes Disponible, room 3 becomes Ocupada
    const moved = await callApi('PUT', '/api/admin/reservations/2', {
      cookie: adminCookie,
      body: {
        guestId: 2,
        roomId: 3,
        entry: today,
        exit: addDaysUtc(today, 2),
        status: 'En curso',
        observations: 'Cambio de habitación',
      },
    })
    expect(moved.status).toBe(200)

    const adminRooms = await callApi('GET', '/api/admin/rooms', { cookie: adminCookie })
    expect(adminRooms.json.rooms.find((r) => r.id === 2)?.status).toBe('Disponible')
    expect(adminRooms.json.rooms.find((r) => r.id === 3)?.status).toBe('Ocupada')

    // Deleting room 2 (which has zero reservations now) succeeds; deleting guest 3 (only Anulada reservation #3) cleans up terminal reservation and succeeds
    expect((await callApi('DELETE', '/api/admin/rooms/2', { cookie: adminCookie })).status).toBe(200)
    expect((await callApi('DELETE', '/api/admin/guests/3', { cookie: adminCookie })).status).toBe(200)

    // Create & update a new guest and room
    const newGuest = await callApi('POST', '/api/admin/guests', {
      cookie: adminCookie,
      body: {
        name: 'Pedro',
        paternal: 'Castillo',
        maternal: 'Flores',
        dni: '11223344',
        phone: '912345678',
        email: 'pedro@correo.com',
      },
    })
    expect(newGuest.status).toBe(201)

    const newRoom = await callApi('POST', '/api/admin/rooms', {
      cookie: adminCookie,
      body: {
        number: '401',
        type: 'Suite',
        price: 320,
        capacity: 4,
        status: 'Mantenimiento',
        description: 'Suite remodelada',
        amenities: ['WiFi', 'Jacuzzi'],
      },
    })
    expect(newRoom.status).toBe(201)
    expect(newRoom.json.room.available).toBe(false)
  })

  it('preserves occupancy sync on admin guest/room edits and allows extending past-entry En curso stays', async () => {
    const today = todayUtc()
    const login = await callApi('POST', '/api/auth/login', {
      body: { identifier: 'admin', password: process.env.DEV_ADMIN_PASSWORD || 'admin123' },
    })
    expect(login.status).toBe(200)
    const adminCookie = getCookiePair(login.cookies)

    // 1. PUT /api/admin/guests/2 without status keeps 'Hospedado' while reservation #2 is 'En curso'
    const guestOmittedStatus = await callApi('PUT', '/api/admin/guests/2', {
      cookie: adminCookie,
      body: {
        name: 'Jorge',
        paternal: 'Ramírez',
        maternal: 'Soto',
        dni: '45127896',
        phone: '999888777',
        email: 'jorge@correo.com',
      },
    })
    expect(guestOmittedStatus.status).toBe(200)
    expect(guestOmittedStatus.json.guest.status).toBe('Hospedado')
    expect(guestOmittedStatus.json.guest.phone).toBe('999888777')

    // 2. PUT /api/admin/guests/2 with explicit status: 'Activo' still syncs back to 'Hospedado'
    const guestForcedActivo = await callApi('PUT', '/api/admin/guests/2', {
      cookie: adminCookie,
      body: {
        name: 'Jorge',
        paternal: 'Ramírez',
        maternal: 'Soto',
        dni: '45127896',
        phone: '956123789',
        email: 'jorge@correo.com',
        status: 'Activo',
      },
    })
    expect(guestForcedActivo.status).toBe(200)
    expect(guestForcedActivo.json.guest.status).toBe('Hospedado')

    // 3. PUT /api/admin/rooms/2 with status: 'Disponible' keeps 'Ocupada' / available: false
    const roomForcedDisponible = await callApi('PUT', '/api/admin/rooms/2', {
      cookie: adminCookie,
      body: {
        number: '202',
        type: 'Doble',
        price: 210,
        capacity: 2,
        status: 'Disponible',
        description: 'Actualizada',
      },
    })
    expect(roomForcedDisponible.status).toBe(200)
    expect(roomForcedDisponible.json.room.status).toBe('Ocupada')
    expect(roomForcedDisponible.json.room.available).toBe(false)
    expect(roomForcedDisponible.json.room.price).toBe(210)

    const pubRooms = await callApi('GET', '/api/rooms')
    expect(pubRooms.json.rooms.find((r) => r.id === 2)?.status).toBe('Ocupada')
    expect(pubRooms.json.rooms.find((r) => r.id === 2)?.available).toBe(false)

    // 4. Simulate post-midnight ongoing 'En curso' reservation whose entry < today
    const pastEntry = addDaysUtc(today, -2)
    const dbState = JSON.parse(await fs.readFile(tempDbFile, 'utf8'))
    dbState.reservations = dbState.reservations.map((r) =>
      r.id === 2 ? { ...r, entry: pastEntry, exit: addDaysUtc(today, 1) } : r,
    )
    await fs.writeFile(tempDbFile, JSON.stringify(dbState, null, 2), 'utf8')

    // Extending exit and editing observations with unchanged past entry succeeds (200)
    const extended = await callApi('PUT', '/api/admin/reservations/2', {
      cookie: adminCookie,
      body: {
        guestId: 2,
        roomId: 2,
        entry: pastEntry,
        exit: addDaysUtc(today, 3),
        status: 'En curso',
        observations: 'Extensión de estadía tras medianoche',
      },
    })
    expect(extended.status).toBe(200)
    expect(extended.json.reservation.nights).toBe(5)
    expect(extended.json.reservation.total).toBe(1050)
    expect(extended.json.reservation.observations).toBe('Extensión de estadía tras medianoche')

    // Changing entry to another past date still fails with 400
    const modifiedPastEntry = await callApi('PUT', '/api/admin/reservations/2', {
      cookie: adminCookie,
      body: {
        guestId: 2,
        roomId: 2,
        entry: addDaysUtc(today, -3),
        exit: addDaysUtc(today, 3),
        status: 'En curso',
      },
    })
    expect(modifiedPastEntry.status).toBe(400)
  })

  it('supports partial PUT updates for rooms, guests, and reservations while rejecting invalid explicit values', async () => {
    const login = await callApi('POST', '/api/auth/login', {
      body: { identifier: 'admin', password: process.env.DEV_ADMIN_PASSWORD || 'admin123' },
    })
    expect(login.status).toBe(200)
    const adminCookie = getCookiePair(login.cookies)

    // Partial room PUT (price + description only)
    const roomPut = await callApi('PUT', '/api/admin/rooms/3', {
      cookie: adminCookie,
      body: { price: 275, description: 'Actualización parcial' },
    })
    expect(roomPut.status).toBe(200)
    expect(roomPut.json.room.number).toBe('305')
    expect(roomPut.json.room.price).toBe(275)
    expect(roomPut.json.room.description).toBe('Actualización parcial')

    // Partial room PUT to Mantenimiento on idle room #3 succeeds
    const roomMaint = await callApi('PUT', '/api/admin/rooms/3', {
      cookie: adminCookie,
      body: { status: 'Mantenimiento' },
    })
    expect(roomMaint.status).toBe(200)
    expect(roomMaint.json.room.status).toBe('Mantenimiento')
    expect(roomMaint.json.room.available).toBe(false)

    // Explicit invalid room field still rejected 400
    const badRoomPut = await callApi('PUT', '/api/admin/rooms/3', {
      cookie: adminCookie,
      body: { price: null },
    })
    expect(badRoomPut.status).toBe(400)

    // Partial guest PUT (name only) preserves DNI/email and updates linked reservation guestName
    const guestPut = await callApi('PUT', '/api/admin/guests/1', {
      cookie: adminCookie,
      body: { name: 'Mariana' },
    })
    expect(guestPut.status).toBe(200)
    expect(guestPut.json.guest.name).toBe('Mariana')
    expect(guestPut.json.guest.dni).toBe('72451238')

    // Explicit empty guest name still rejected 400
    const badGuestPut = await callApi('PUT', '/api/admin/guests/1', {
      cookie: adminCookie,
      body: { name: '' },
    })
    expect(badGuestPut.status).toBe(400)

    // Partial reservation PUT (status: 'Completada' only) completes reservation #2 and syncs room 2 & guest 2
    const resvPut = await callApi('PUT', '/api/admin/reservations/2', {
      cookie: adminCookie,
      body: { status: 'Completada' },
    })
    expect(resvPut.status).toBe(200)
    expect(resvPut.json.reservation.status).toBe('Completada')
    expect(resvPut.json.reservation.roomId).toBe(2)

    const roomsAfter = await callApi('GET', '/api/admin/rooms', { cookie: adminCookie })
    expect(roomsAfter.json.rooms.find((r) => r.id === 2)?.status).toBe('Disponible')
    const guestsAfter = await callApi('GET', '/api/admin/guests', { cookie: adminCookie })
    expect(guestsAfter.json.guests.find((g) => g.id === 2)?.status).toBe('Activo')

    // Explicit null roomId in reservation PUT still rejected 400
    const badResvPut = await callApi('PUT', '/api/admin/reservations/1', {
      cookie: adminCookie,
      body: { roomId: null },
    })
    expect(badResvPut.status).toBe(400)
  })

  it('supports GET /api/admin/guests/:id (200 existing, 404 missing, 400 invalid) and rejects malformed/non-object JSON with 400', async () => {
    const login = await callApi('POST', '/api/auth/login', {
      body: { identifier: 'admin', password: process.env.DEV_ADMIN_PASSWORD || 'admin123' },
    })
    expect(login.status).toBe(200)
    const adminCookie = getCookiePair(login.cookies)

    const existing = await callApi('GET', '/api/admin/guests/1', { cookie: adminCookie })
    expect(existing.status).toBe(200)
    expect(existing.json.guest).toMatchObject({
      id: 1,
      name: 'María',
      dni: '72451238',
    })

    const missing = await callApi('GET', '/api/admin/guests/999999', { cookie: adminCookie })
    expect(missing.status).toBe(404)
    expect(missing.json.error).toMatch(/no encontrado/i)

    const invalidAlpha = await callApi('GET', '/api/admin/guests/abc', { cookie: adminCookie })
    expect(invalidAlpha.status).toBe(400)

    const invalidZero = await callApi('GET', '/api/admin/guests/0', { cookie: adminCookie })
    expect(invalidZero.status).toBe(400)

    // Malformed JSON and non-object JSON payloads return 400 without 500 crash
    const malformedStream = await callApi('POST', '/api/auth/login', {
      rawStream: '{"identifier": "broken',
    })
    expect(malformedStream.status).toBe(400)

    const malformedString = await callApi('POST', '/api/auth/login', {
      body: '{"identifier": "broken',
    })
    expect(malformedString.status).toBe(400)

    const primitiveJson = await callApi('POST', '/api/auth/login', {
      rawStream: '"just-a-string"',
    })
    expect(primitiveJson.status).toBe(400)

    const arrayJson = await callApi('POST', '/api/auth/login', {
      rawStream: '["admin","admin123"]',
    })
    expect(arrayJson.status).toBe(400)
  })
})
