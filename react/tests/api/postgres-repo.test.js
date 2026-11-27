import { describe, expect, it } from 'vitest'
import { addDaysUtc, buildSeedData, todayUtc } from '../../api/_lib/domain.js'
import { createPostgresRepo, resolveSslConfig } from '../../api/_lib/postgres-repo.js'

function createMockPool() {
  const queries = []
  const today = todayUtc()
  let rolledBack = false
  let committed = false

  const mockClient = {
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim()
      queries.push({ sql: normalized, params })

      if (normalized === 'ROLLBACK') rolledBack = true
      if (normalized === 'COMMIT') committed = true

      if (normalized.startsWith('SELECT COUNT(*)::int AS count FROM rooms')) {
        return { rows: [{ count: 0 }] }
      }
      if (normalized.startsWith('SELECT * FROM rooms WHERE id = $1 FOR UPDATE')) {
        return {
          rows: [
            {
              id: Number(params[0]),
              number: '101',
              type: 'Simple',
              price: '120.00',
              capacity: 1,
              status: 'Disponible',
              available: true,
              description: 'Desc',
              amenities: ['WiFi'],
              image: '/img/isidro1.jpg',
            },
          ],
        }
      }
      if (normalized.startsWith('SELECT * FROM guests WHERE id = $1 FOR UPDATE')) {
        return {
          rows: [
            {
              id: Number(params[0]),
              name: 'María',
              paternal: 'Gutiérrez',
              maternal: 'López',
              dni: '72451238',
              phone: '987654321',
              email: 'maria@correo.com',
              status: 'Activo',
            },
          ],
        }
      }
      if (normalized.includes('FROM reservations r WHERE r.room_id = $1 AND r.status NOT IN')) {
        return {
          rows: [
            {
              id: 1,
              guestId: 1,
              roomId: Number(params[0]),
              entry: addDaysUtc(today, 3),
              exit: addDaysUtc(today, 6),
              nights: 3,
              price: '120.00',
              total: '360.00',
              status: 'Confirmada',
              observations: '',
              cancelReason: '',
              createdAt: `${today}T12:00:00.000Z`,
            },
          ],
        }
      }
      if (normalized.startsWith('INSERT INTO reservations')) {
        return {
          rows: [
            {
              id: 4,
              guestId: params[0],
              roomId: params[1],
              entry: params[2],
              exit: params[3],
              nights: params[4],
              price: String(params[5]),
              total: String(params[6]),
              status: params[7],
              observations: params[8],
              cancelReason: params[9],
              createdAt: `${today}T12:00:00.000Z`,
            },
          ],
        }
      }
      if (normalized.startsWith('SELECT id, number, type FROM rooms')) {
        return { rows: [{ id: 1, number: '101', type: 'Simple' }] }
      }
      if (normalized.startsWith('SELECT id, name, paternal FROM guests')) {
        return { rows: [{ id: 1, name: 'María', paternal: 'Gutiérrez' }] }
      }
      if (normalized.startsWith('SELECT id, status FROM rooms WHERE id = ANY')) {
        return { rows: [{ id: 1, status: 'Disponible' }] }
      }
      if (normalized.includes('FROM reservations r WHERE r.guest_id = $1 FOR UPDATE')) {
        return {
          rows: [
            {
              id: 3,
              guestId: Number(params[0]),
              roomId: 3,
              entry: addDaysUtc(today, 8),
              exit: addDaysUtc(today, 12),
              nights: 4,
              price: '230.00',
              total: '920.00',
              status: 'Anulada',
              observations: '',
              cancelReason: 'Solicitud',
              createdAt: `${today}T12:00:00.000Z`,
            },
          ],
        }
      }
      return { rows: [] }
    },
    release() {},
  }

  return {
    queries,
    getState: () => ({ rolledBack, committed }),
    resetFlags: () => {
      rolledBack = false
      committed = false
    },
    async connect() {
      return mockClient
    },
    async query(sql, params = []) {
      return mockClient.query(sql, params)
    },
  }
}

describe('PostgreSQL Repository Contract', () => {
  it('resolves SSL settings cleanly for remote, local, and explicit sslmode URLs', () => {
    expect(resolveSslConfig('postgresql://user:pass@ep-cool.neon.tech/neondb?sslmode=require')).toEqual({
      rejectUnauthorized: false,
    })
    expect(resolveSslConfig('postgresql://user:pass@localhost:5432/hotel')).toBe(false)
    expect(resolveSslConfig('postgresql://user:pass@db.example.com:5432/hotel?sslmode=disable')).toBe(false)
  })

  it('initializes schema with advisory lock, NOT NULL FKs, TO_CHAR dates, and FOR UPDATE transactions', async () => {
    const today = todayUtc()
    const pool = createMockPool()
    const repo = createPostgresRepo('postgresql://user:pass@ep-cool.neon.tech/neondb', {
      pool,
      skipCache: true,
    })

    const created = await repo.createReservation(
      {
        guestId: 1,
        roomId: 1,
        entry: addDaysUtc(today, 6),
        exit: addDaysUtc(today, 8),
        status: 'Confirmada',
      },
      { today },
    )

    expect(created.id).toBe(4)
    expect(created.roomNumber).toBe('101')
    expect(created.guestName).toBe('María Gutiérrez')
    expect(pool.getState().committed).toBe(true)

    const sqlText = pool.queries.map((q) => q.sql).join('\n')
    expect(sqlText).toContain('pg_advisory_xact_lock(742026)')
    expect(sqlText).toContain('CREATE TABLE IF NOT EXISTS rooms')
    expect(sqlText).toContain('CREATE TABLE IF NOT EXISTS guests')
    expect(sqlText).toContain('CREATE TABLE IF NOT EXISTS users')
    expect(sqlText).toContain('CREATE TABLE IF NOT EXISTS reservations')
    expect(sqlText).toContain('guest_id INTEGER NOT NULL REFERENCES guests(id) ON DELETE RESTRICT')
    expect(sqlText).toContain('room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE RESTRICT')
    expect(sqlText).toContain("TO_CHAR(r.entry_date, 'YYYY-MM-DD') AS entry")
    expect(sqlText).toContain('SELECT * FROM rooms WHERE id = $1 FOR UPDATE')
    expect(sqlText).toContain("setval(pg_get_serial_sequence('reservations', 'id')")
  })

  it('rolls back on overlap conflict and cleans up terminal reservations on deleteGuest', async () => {
    const today = todayUtc()
    const pool = createMockPool()
    const repo = createPostgresRepo('postgresql://user:pass@ep-cool.neon.tech/neondb', {
      pool,
      skipCache: true,
    })

    await expect(
      repo.createReservation(
        {
          guestId: 1,
          roomId: 1,
          entry: addDaysUtc(today, 4),
          exit: addDaysUtc(today, 5),
        },
        { today },
      ),
    ).rejects.toThrowError(/ya está reservada/)
    expect(pool.getState().rolledBack).toBe(true)

    pool.resetFlags()
    const del = await repo.deleteGuest(3)
    expect(del).toEqual({ ok: true, id: 3 })
    const sqlText = pool.queries.map((q) => q.sql).join('\n')
    expect(sqlText).toContain("DELETE FROM reservations WHERE guest_id = $1 AND status IN ('Anulada', 'Completada')")
    expect(sqlText).toContain('DELETE FROM users WHERE guest_id = $1')
    expect(sqlText).toContain('DELETE FROM guests WHERE id = $1')
  })

  it('syncs guest and room occupancy atomically in updateGuest and updateRoom', async () => {
    const today = todayUtc()
    const seed = buildSeedData(today)
    const state = {
      rooms: seed.rooms.map((r) => ({ ...r })),
      guests: seed.guests.map((g) => ({ ...g })),
      reservations: seed.reservations.map((r) => ({ ...r })),
    }
    const queries = []
    let committedCount = 0

    const mockClient = {
      async query(sql, params = []) {
        const normalized = sql.replace(/\s+/g, ' ').trim()
        queries.push({ sql: normalized, params })
        if (normalized === 'COMMIT') committedCount += 1

        if (normalized.startsWith('SELECT COUNT(*)::int AS count FROM rooms')) {
          return { rows: [{ count: state.rooms.length }] }
        }
        if (normalized.startsWith('SELECT * FROM guests WHERE id = $1 FOR UPDATE') ||
            normalized === 'SELECT * FROM guests WHERE id = $1') {
          const g = state.guests.find((item) => item.id === Number(params[0]))
          return { rows: g ? [{ ...g }] : [] }
        }
        if (normalized.startsWith('SELECT * FROM rooms WHERE id = $1 FOR UPDATE') ||
            normalized === 'SELECT * FROM rooms WHERE id = $1') {
          const r = state.rooms.find((item) => item.id === Number(params[0]))
          return { rows: r ? [{ ...r }] : [] }
        }
        if (normalized.includes('FROM reservations r WHERE r.room_id = $1 FOR UPDATE')) {
          return { rows: state.reservations.filter((r) => r.roomId === Number(params[0])) }
        }
        if (normalized.startsWith('UPDATE guests SET name = $2')) {
          const [id, name, paternal, maternal, dni, phone, email, status] = params
          state.guests = state.guests.map((g) =>
            g.id === Number(id) ? { ...g, name, paternal, maternal, dni, phone, email, status } : g,
          )
          const updated = state.guests.find((g) => g.id === Number(id))
          return { rows: updated ? [{ ...updated }] : [] }
        }
        if (normalized.startsWith('UPDATE rooms SET number = $2')) {
          const [id, number, type, price, capacity, status, available, description, amenitiesJson, image] = params
          state.rooms = state.rooms.map((r) =>
            r.id === Number(id)
              ? { ...r, number, type, price, capacity, status, available, description, amenities: JSON.parse(amenitiesJson), image }
              : r,
          )
          const updated = state.rooms.find((r) => r.id === Number(id))
          return { rows: updated ? [{ ...updated }] : [] }
        }
        if (normalized.includes("WHERE (room_id = ANY($1::int[]) OR guest_id = ANY($2::int[])) AND status IN ('En curso', 'Confirmada')")) {
          const roomIds = params[0] || []
          const guestIds = params[1] || []
          return {
            rows: state.reservations.filter(
              (r) =>
                (roomIds.includes(r.roomId) || guestIds.includes(r.guestId)) &&
                (r.status === 'En curso' || r.status === 'Confirmada'),
            ),
          }
        }
        if (normalized.startsWith('SELECT id, status FROM rooms WHERE id = ANY($1::int[])')) {
          const roomIds = params[0] || []
          return {
            rows: state.rooms.filter((r) => roomIds.includes(r.id)).map((r) => ({ id: r.id, status: r.status })),
          }
        }
        if (normalized === 'UPDATE rooms SET status = $2, available = $3 WHERE id = $1') {
          const [id, status, available] = params
          state.rooms = state.rooms.map((r) => (r.id === Number(id) ? { ...r, status, available } : r))
          return { rows: [] }
        }
        if (normalized === 'UPDATE guests SET status = $2 WHERE id = $1') {
          const [id, status] = params
          state.guests = state.guests.map((g) => (g.id === Number(id) ? { ...g, status } : g))
          return { rows: [] }
        }
        return { rows: [] }
      },
      release() {},
    }

    const pool = {
      async connect() {
        return mockClient
      },
      async query(sql, params = []) {
        return mockClient.query(sql, params)
      },
    }

    const repo = createPostgresRepo('postgresql://user:pass@ep-cool.neon.tech/neondb', {
      pool,
      skipCache: true,
    })

    // 1. updateGuest(2) omitting status preserves 'Hospedado'
    const guestNoStatus = await repo.updateGuest(
      2,
      {
        name: 'Jorge',
        paternal: 'Ramírez',
        maternal: 'Soto',
        dni: '45127896',
        phone: '999111222',
        email: 'jorge@correo.com',
      },
      { today },
    )
    expect(guestNoStatus.status).toBe('Hospedado')
    expect(guestNoStatus.phone).toBe('999111222')

    // 2. updateGuest(2) with explicit status: 'Activo' still syncs back to 'Hospedado'
    const guestForcedActivo = await repo.updateGuest(
      2,
      {
        name: 'Jorge',
        paternal: 'Ramírez',
        maternal: 'Soto',
        dni: '45127896',
        phone: '956123789',
        email: 'jorge@correo.com',
        status: 'Activo',
      },
      { today },
    )
    expect(guestForcedActivo.status).toBe('Hospedado')

    // 3. updateRoom(2) with status: 'Disponible' syncs back to 'Ocupada' / available: false
    const roomForcedDisponible = await repo.updateRoom(
      2,
      {
        number: '202',
        type: 'Doble',
        price: 215,
        capacity: 2,
        status: 'Disponible',
        description: 'Actualizada',
      },
      { today },
    )
    expect(roomForcedDisponible.status).toBe('Ocupada')
    expect(roomForcedDisponible.available).toBe(false)
    expect(roomForcedDisponible.price).toBe(215)
    expect(committedCount).toBeGreaterThanOrEqual(3)
    expect(queries.some((q) => q.sql === 'UPDATE guests SET status = $2 WHERE id = $1')).toBe(true)
    expect(queries.some((q) => q.sql === 'UPDATE rooms SET status = $2, available = $3 WHERE id = $1')).toBe(true)
  })

  it('supports partial PUT updateRoom, updateGuest, and updateReservation in Postgres mode', async () => {
    const today = todayUtc()
    const seed = buildSeedData(today)
    const state = {
      rooms: seed.rooms.map((r) => ({ ...r })),
      guests: seed.guests.map((g) => ({ ...g })),
      reservations: seed.reservations.map((r) => ({ ...r })),
    }
    let rolledBack = false

    const mockClient = {
      async query(sql, params = []) {
        const normalized = sql.replace(/\s+/g, ' ').trim()
        if (normalized === 'ROLLBACK') rolledBack = true
        if (normalized.startsWith('SELECT COUNT(*)::int AS count FROM rooms')) {
          return { rows: [{ count: state.rooms.length }] }
        }
        if (normalized.includes('FROM reservations r WHERE r.id = $1 FOR UPDATE')) {
          const found = state.reservations.find((r) => r.id === Number(params[0]))
          return { rows: found ? [{ ...found }] : [] }
        }
        if (normalized.includes('FROM reservations r WHERE r.room_id = $1 AND r.status NOT IN')) {
          return {
            rows: state.reservations.filter(
              (r) =>
                r.roomId === Number(params[0]) &&
                r.status !== 'Anulada' &&
                r.status !== 'Completada',
            ),
          }
        }
        if (normalized.includes('FROM reservations r WHERE r.room_id = $1 FOR UPDATE')) {
          return { rows: state.reservations.filter((r) => r.roomId === Number(params[0])) }
        }
        if (normalized.startsWith('SELECT * FROM rooms WHERE id = $1')) {
          const r = state.rooms.find((item) => item.id === Number(params[0]))
          return { rows: r ? [{ ...r }] : [] }
        }
        if (normalized.startsWith('SELECT * FROM rooms WHERE id = ANY($1::int[])')) {
          const ids = params[0] || []
          return { rows: state.rooms.filter((r) => ids.includes(r.id)).map((r) => ({ ...r })) }
        }
        if (normalized.startsWith('SELECT * FROM guests WHERE id = $1')) {
          const g = state.guests.find((item) => item.id === Number(params[0]))
          return { rows: g ? [{ ...g }] : [] }
        }
        if (normalized.startsWith('SELECT * FROM guests WHERE id = ANY($1::int[])')) {
          const ids = params[0] || []
          return { rows: state.guests.filter((g) => ids.includes(g.id)).map((g) => ({ ...g })) }
        }
        if (normalized.startsWith('SELECT id, number, type FROM rooms WHERE id = ANY($1::int[])')) {
          const ids = params[0] || []
          return {
            rows: state.rooms
              .filter((r) => ids.includes(r.id))
              .map((r) => ({ id: r.id, number: r.number, type: r.type })),
          }
        }
        if (normalized.startsWith('SELECT id, name, paternal FROM guests WHERE id = ANY($1::int[])')) {
          const ids = params[0] || []
          return {
            rows: state.guests
              .filter((g) => ids.includes(g.id))
              .map((g) => ({ id: g.id, name: g.name, paternal: g.paternal })),
          }
        }
        if (normalized.startsWith('UPDATE rooms SET number = $2')) {
          const [id, number, type, price, capacity, status, available, description, amenitiesJson, image] = params
          state.rooms = state.rooms.map((r) =>
            r.id === Number(id)
              ? { ...r, number, type, price, capacity, status, available, description, amenities: JSON.parse(amenitiesJson), image }
              : r,
          )
          const updated = state.rooms.find((r) => r.id === Number(id))
          return { rows: updated ? [{ ...updated }] : [] }
        }
        if (normalized.startsWith('UPDATE guests SET name = $2')) {
          const [id, name, paternal, maternal, dni, phone, email, status] = params
          state.guests = state.guests.map((g) =>
            g.id === Number(id) ? { ...g, name, paternal, maternal, dni, phone, email, status } : g,
          )
          const updated = state.guests.find((g) => g.id === Number(id))
          return { rows: updated ? [{ ...updated }] : [] }
        }
        if (normalized.startsWith('UPDATE reservations SET guest_id = $2')) {
          const [id, guestId, roomId, entry, exit, nights, price, total, status, observations, cancelReason] = params
          state.reservations = state.reservations.map((r) =>
            r.id === Number(id)
              ? { ...r, guestId, roomId, entry, exit, nights, price, total, status, observations, cancelReason }
              : r,
          )
          const updated = state.reservations.find((r) => r.id === Number(id))
          return { rows: updated ? [{ ...updated }] : [] }
        }
        if (normalized.includes("WHERE (room_id = ANY($1::int[]) OR guest_id = ANY($2::int[])) AND status IN ('En curso', 'Confirmada')")) {
          const roomIds = params[0] || []
          const guestIds = params[1] || []
          return {
            rows: state.reservations.filter(
              (r) =>
                (roomIds.includes(r.roomId) || guestIds.includes(r.guestId)) &&
                (r.status === 'En curso' || r.status === 'Confirmada'),
            ),
          }
        }
        if (normalized.startsWith('SELECT id, status FROM rooms WHERE id = ANY($1::int[])')) {
          const ids = params[0] || []
          return { rows: state.rooms.filter((r) => ids.includes(r.id)).map((r) => ({ id: r.id, status: r.status })) }
        }
        if (normalized === 'UPDATE rooms SET status = $2, available = $3 WHERE id = $1') {
          const [id, status, available] = params
          state.rooms = state.rooms.map((r) => (r.id === Number(id) ? { ...r, status, available } : r))
          return { rows: [] }
        }
        if (normalized === 'UPDATE guests SET status = $2 WHERE id = $1') {
          const [id, status] = params
          state.guests = state.guests.map((g) => (g.id === Number(id) ? { ...g, status } : g))
          return { rows: [] }
        }
        return { rows: [] }
      },
      release() {},
    }

    const pool = {
      async connect() {
        return mockClient
      },
      async query(sql, params = []) {
        return mockClient.query(sql, params)
      },
    }

    const repo = createPostgresRepo('postgresql://user:pass@ep-cool.neon.tech/neondb', {
      pool,
      skipCache: true,
    })

    const partialRoom = await repo.updateRoom(3, { price: 260 }, { today })
    expect(partialRoom.number).toBe('305')
    expect(partialRoom.price).toBe(260)

    const partialGuest = await repo.updateGuest(1, { name: 'Mariana' }, { today })
    expect(partialGuest.name).toBe('Mariana')
    expect(partialGuest.dni).toBe('72451238')

    const partialResv = await repo.updateReservation(2, { status: 'Completada' }, { today })
    expect(partialResv.status).toBe('Completada')
    expect(partialResv.roomId).toBe(2)
    expect(partialResv.guestId).toBe(2)
    expect(state.rooms.find((r) => r.id === 2)?.status).toBe('Disponible')
    expect(state.guests.find((g) => g.id === 2)?.status).toBe('Activo')

    await expect(
      repo.updateReservation(1, { roomId: null }, { today }),
    ).rejects.toThrowError(/entero positivo/)
    expect(rolledBack).toBe(true)
  })

  it('implements getGuest in Postgres mode (existing, 404 missing, 400 invalid)', async () => {
    const pool = {
      async connect() {
        return {
          async query(sql) {
            const normalized = sql.replace(/\s+/g, ' ').trim()
            if (normalized.startsWith('SELECT COUNT(*)::int AS count FROM rooms')) {
              return { rows: [{ count: 3 }] }
            }
            return { rows: [] }
          },
          release() {},
        }
      },
      async query(sql, params = []) {
        const normalized = sql.replace(/\s+/g, ' ').trim()
        if (normalized === 'SELECT * FROM guests WHERE id = $1') {
          if (Number(params[0]) === 1) {
            return {
              rows: [
                {
                  id: 1,
                  name: 'María',
                  paternal: 'Gutiérrez',
                  maternal: 'López',
                  dni: '72451238 ',
                  phone: '987654321',
                  email: 'maria@correo.com',
                  status: 'Activo',
                },
              ],
            }
          }
          return { rows: [] }
        }
        return { rows: [] }
      },
    }

    const repo = createPostgresRepo('postgresql://user:pass@ep-cool.neon.tech/neondb', {
      pool,
      skipCache: true,
    })

    const guest = await repo.getGuest(1)
    expect(guest).toEqual({
      id: 1,
      name: 'María',
      paternal: 'Gutiérrez',
      maternal: 'López',
      dni: '72451238',
      phone: '987654321',
      email: 'maria@correo.com',
      status: 'Activo',
    })

    await expect(repo.getGuest(999999)).rejects.toMatchObject({
      status: 404,
      message: 'Huésped no encontrado.',
    })
    await expect(repo.getGuest('abc')).rejects.toMatchObject({ status: 400 })
    await expect(repo.getGuest(0)).rejects.toMatchObject({ status: 400 })
  })
})
