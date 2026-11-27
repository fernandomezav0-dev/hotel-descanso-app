import pg from 'pg'
import {
  assertCanDeleteGuest,
  assertCanDeleteRoom,
  buildPublicRoom,
  buildSeedData,
  computeMetrics,
  DomainError,
  enrichReservation,
  isOccupyingReservation,
  parsePositiveInt,
  todayUtc,
  validateGuestInput,
  validateReservationInput,
  validateRoomInput,
} from './domain.js'

const { Pool } = pg

const poolsByUrl = new Map()
const initializedUrls = new Set()
const initPromises = new Map()

export function resolveSslConfig(connectionString) {
  try {
    const parsed = new URL(connectionString)
    const sslMode = parsed.searchParams.get('sslmode')
    if (sslMode === 'disable') return false
    const isLocalHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
    if (isLocalHost && sslMode !== 'require') return false
    return { rejectUnauthorized: false }
  } catch {
    return connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
      ? false
      : { rejectUnauthorized: false }
  }
}

export function getPool(connectionString) {
  if (!poolsByUrl.has(connectionString)) {
    poolsByUrl.set(
      connectionString,
      new Pool({
        connectionString,
        max: 5,
        idleTimeoutMillis: 10000,
        connectionTimeoutMillis: 8000,
        ssl: resolveSslConfig(connectionString),
      }),
    )
  }
  return poolsByUrl.get(connectionString)
}

function mapRoomRow(row) {
  return {
    id: Number(row.id),
    number: row.number,
    type: row.type,
    price: Number(row.price),
    capacity: Number(row.capacity ?? 2),
    status: row.status,
    available: Boolean(row.available),
    description: row.description || '',
    amenities: Array.isArray(row.amenities) ? row.amenities : [],
    image: row.image || '/img/isidro1.jpg',
  }
}

function mapGuestRow(row) {
  return {
    id: Number(row.id),
    name: row.name,
    paternal: row.paternal,
    maternal: row.maternal,
    dni: String(row.dni).trim(),
    phone: row.phone,
    email: row.email,
    status: row.status,
  }
}

function mapReservationRow(row) {
  return {
    id: Number(row.id),
    guestId: Number(row.guestId ?? row.guest_id),
    roomId: Number(row.roomId ?? row.room_id),
    entry: row.entry,
    exit: row.exit,
    nights: Number(row.nights),
    price: Number(row.price),
    total: Number(row.total),
    status: row.status,
    observations: row.observations || '',
    cancelReason: row.cancelReason ?? row.cancel_reason ?? '',
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt ?? row.created_at ?? new Date().toISOString()),
  }
}

const RESERVATION_SELECT = `
  SELECT
    r.id,
    r.guest_id AS "guestId",
    r.room_id AS "roomId",
    TO_CHAR(r.entry_date, 'YYYY-MM-DD') AS entry,
    TO_CHAR(r.exit_date, 'YYYY-MM-DD') AS exit,
    r.nights,
    r.price,
    r.total,
    r.status,
    r.observations,
    r.cancel_reason AS "cancelReason",
    r.created_at AS "createdAt"
  FROM reservations r
`

async function withTransaction(pool, fn) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    try {
      await client.query('ROLLBACK')
    } catch {
      /* ignore rollback error */
    }
    throw err
  } finally {
    client.release()
  }
}

export async function initSchemaAndSeed(pool, today = todayUtc()) {
  await withTransaction(pool, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(742026)')

    await client.query(`
      CREATE TABLE IF NOT EXISTS rooms (
        id SERIAL PRIMARY KEY,
        number VARCHAR(16) NOT NULL UNIQUE,
        type VARCHAR(40) NOT NULL,
        price NUMERIC(10, 2) NOT NULL CHECK (price > 0),
        capacity INTEGER NOT NULL DEFAULT 2 CHECK (capacity >= 1),
        status VARCHAR(24) NOT NULL DEFAULT 'Disponible'
          CHECK (status IN ('Disponible', 'Ocupada', 'Mantenimiento')),
        available BOOLEAN NOT NULL DEFAULT TRUE,
        description TEXT NOT NULL DEFAULT '',
        amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
        image TEXT NOT NULL DEFAULT '/img/isidro1.jpg',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `)

    await client.query(`
      CREATE TABLE IF NOT EXISTS guests (
        id SERIAL PRIMARY KEY,
        name VARCHAR(80) NOT NULL,
        paternal VARCHAR(80) NOT NULL,
        maternal VARCHAR(80) NOT NULL,
        dni CHAR(8) NOT NULL UNIQUE,
        phone VARCHAR(20) NOT NULL,
        email VARCHAR(160) NOT NULL UNIQUE,
        status VARCHAR(24) NOT NULL DEFAULT 'Activo'
          CHECK (status IN ('Activo', 'Hospedado')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `)

    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(80) NOT NULL UNIQUE,
        email VARCHAR(160) NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role VARCHAR(16) NOT NULL DEFAULT 'guest'
          CHECK (role IN ('guest', 'admin')),
        guest_id INTEGER NULL UNIQUE REFERENCES guests(id) ON DELETE RESTRICT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CHECK ((role = 'admin' AND guest_id IS NULL) OR (role = 'guest' AND guest_id IS NOT NULL))
      );
    `)

    await client.query(`
      CREATE TABLE IF NOT EXISTS reservations (
        id SERIAL PRIMARY KEY,
        guest_id INTEGER NOT NULL REFERENCES guests(id) ON DELETE RESTRICT,
        room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE RESTRICT,
        entry_date DATE NOT NULL,
        exit_date DATE NOT NULL,
        nights INTEGER NOT NULL CHECK (nights >= 1),
        price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
        total NUMERIC(10, 2) NOT NULL CHECK (total >= 0),
        status VARCHAR(24) NOT NULL DEFAULT 'Pendiente'
          CHECK (status IN ('Pendiente', 'Confirmada', 'En curso', 'Completada', 'Anulada')),
        observations TEXT NOT NULL DEFAULT '',
        cancel_reason VARCHAR(240) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CHECK (exit_date > entry_date)
      );
    `)

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_reservations_room_dates
        ON reservations (room_id, entry_date, exit_date);
      CREATE INDEX IF NOT EXISTS idx_reservations_guest_id
        ON reservations (guest_id);
      CREATE INDEX IF NOT EXISTS idx_reservations_status
        ON reservations (status);
    `)

    const countRes = await client.query('SELECT COUNT(*)::int AS count FROM rooms')
    if (Number(countRes.rows[0]?.count ?? 0) === 0) {
      const seed = buildSeedData(today)
      for (const rm of seed.rooms) {
        await client.query(
          `INSERT INTO rooms (id, number, type, price, capacity, status, available, description, amenities, image)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)`,
          [
            rm.id,
            rm.number,
            rm.type,
            rm.price,
            rm.capacity,
            rm.status,
            rm.available,
            rm.description,
            JSON.stringify(rm.amenities),
            rm.image,
          ],
        )
      }
      for (const g of seed.guests) {
        await client.query(
          `INSERT INTO guests (id, name, paternal, maternal, dni, phone, email, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [g.id, g.name, g.paternal, g.maternal, g.dni, g.phone, g.email, g.status],
        )
      }
      for (const r of seed.reservations) {
        await client.query(
          `INSERT INTO reservations (id, guest_id, room_id, entry_date, exit_date, nights, price, total, status, observations, cancel_reason, created_at)
           VALUES ($1, $2, $3, $4::date, $5::date, $6, $7, $8, $9, $10, $11, $12::timestamptz)`,
          [
            r.id,
            r.guestId,
            r.roomId,
            r.entry,
            r.exit,
            r.nights,
            r.price,
            r.total,
            r.status,
            r.observations,
            r.cancelReason,
            r.createdAt,
          ],
        )
      }
      await client.query(`
        SELECT setval(pg_get_serial_sequence('rooms', 'id'), COALESCE((SELECT MAX(id) FROM rooms), 1), true);
        SELECT setval(pg_get_serial_sequence('guests', 'id'), COALESCE((SELECT MAX(id) FROM guests), 1), true);
        SELECT setval(pg_get_serial_sequence('reservations', 'id'), COALESCE((SELECT MAX(id) FROM reservations), 1), true);
      `)
    }
  })
}

async function syncAffectedStatuses(client, roomIds, guestIds, today) {
  const uniqueRoomIds = [...new Set(roomIds.filter(Boolean))]
  const uniqueGuestIds = [...new Set(guestIds.filter(Boolean))]
  if (uniqueRoomIds.length === 0 && uniqueGuestIds.length === 0) return

  const activeRes = await client.query(
    `SELECT
      id,
      guest_id AS "guestId",
      room_id AS "roomId",
      TO_CHAR(entry_date, 'YYYY-MM-DD') AS entry,
      TO_CHAR(exit_date, 'YYYY-MM-DD') AS exit,
      status
     FROM reservations
     WHERE (room_id = ANY($1::int[]) OR guest_id = ANY($2::int[]))
       AND status IN ('En curso', 'Confirmada')`,
    [uniqueRoomIds, uniqueGuestIds],
  )

  const occupying = activeRes.rows
    .map(mapReservationRow)
    .filter((r) => isOccupyingReservation(r, today))

  const occupiedRooms = new Set(occupying.map((r) => r.roomId))
  const occupiedGuests = new Set(occupying.map((r) => r.guestId))

  if (uniqueRoomIds.length > 0) {
    const roomsRes = await client.query(
      'SELECT id, status FROM rooms WHERE id = ANY($1::int[])',
      [uniqueRoomIds],
    )
    for (const room of roomsRes.rows) {
      if (room.status === 'Mantenimiento') continue
      const occ = occupiedRooms.has(Number(room.id))
      await client.query(
        'UPDATE rooms SET status = $2, available = $3 WHERE id = $1',
        [room.id, occ ? 'Ocupada' : 'Disponible', !occ],
      )
    }
  }

  if (uniqueGuestIds.length > 0) {
    for (const gid of uniqueGuestIds) {
      const occ = occupiedGuests.has(gid)
      await client.query(
        'UPDATE guests SET status = $2 WHERE id = $1',
        [gid, occ ? 'Hospedado' : 'Activo'],
      )
    }
  }
}

export function createPostgresRepo(connectionString, { pool: injectedPool = null, skipCache = false } = {}) {
  const pool = injectedPool || getPool(connectionString)

  async function ensureReady() {
    if (!skipCache && initializedUrls.has(connectionString)) return
    if (!skipCache && initPromises.has(connectionString)) {
      await initPromises.get(connectionString)
      return
    }
    const promise = initSchemaAndSeed(pool)
    if (!skipCache) initPromises.set(connectionString, promise)
    try {
      await promise
      if (!skipCache) initializedUrls.add(connectionString)
    } finally {
      if (!skipCache) initPromises.delete(connectionString)
    }
  }

  async function hydrateReservations(clientOrPool, rows) {
    const mapped = rows.map(mapReservationRow)
    if (mapped.length === 0) return []
    const [roomsRes, guestsRes] = await Promise.all([
      clientOrPool.query('SELECT id, number, type FROM rooms'),
      clientOrPool.query('SELECT id, name, paternal FROM guests'),
    ])
    const roomsById = new Map(roomsRes.rows.map((r) => [Number(r.id), r]))
    const guestsById = new Map(guestsRes.rows.map((g) => [Number(g.id), g]))
    return mapped.map((r) => enrichReservation(r, roomsById, guestsById))
  }

  return {
    storage: 'postgres',

    async health() {
      await ensureReady()
      await pool.query('SELECT 1')
      return { ok: true, storage: 'postgres', dbConfigured: true, missingEnvVars: [] }
    },

    async listPublicRooms(queryRange = null) {
      await ensureReady()
      const [roomsRes, resRes] = await Promise.all([
        pool.query('SELECT * FROM rooms ORDER BY id ASC'),
        pool.query(
          `${RESERVATION_SELECT} WHERE r.status NOT IN ('Anulada', 'Completada') ORDER BY r.entry_date ASC`,
        ),
      ])
      const rooms = roomsRes.rows.map(mapRoomRow)
      const reservations = resRes.rows.map(mapReservationRow)
      return rooms.map((room) => buildPublicRoom(room, reservations, queryRange))
    },

    async registerGuest({ name, paternal, maternal, dni, phone, email, passwordHash }) {
      await ensureReady()
      const clean = validateGuestInput({ name, paternal, maternal, dni, phone, email, status: 'Activo' })
      return withTransaction(pool, async (client) => {
        const dup = await client.query(
          'SELECT id FROM guests WHERE email = $1 OR dni = $2 LIMIT 1',
          [clean.email, clean.dni],
        )
        if (dup.rows.length > 0) {
          throw new DomainError(409, 'Ya existe una cuenta o huésped registrado con ese correo o DNI.')
        }
        const guestRes = await client.query(
          `INSERT INTO guests (name, paternal, maternal, dni, phone, email, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'Activo')
           RETURNING *`,
          [clean.name, clean.paternal, clean.maternal, clean.dni, clean.phone, clean.email],
        )
        const guest = mapGuestRow(guestRes.rows[0])
        const userRes = await client.query(
          `INSERT INTO users (username, email, password_hash, role, guest_id)
           VALUES ($1, $2, $3, 'guest', $4)
           RETURNING id, username, email, role, guest_id AS "guestId"`,
          [clean.email, clean.email, passwordHash, guest.id],
        )
        const user = userRes.rows[0]
        return {
          id: Number(user.id),
          role: 'guest',
          guestId: Number(user.guestId),
          username: user.username,
          email: user.email,
          name: `${guest.name} ${guest.paternal}`,
        }
      })
    },

    async findUserByIdentifier(identifier) {
      await ensureReady()
      const clean = String(identifier ?? '').trim().toLowerCase()
      if (!clean) return null
      const res = await pool.query(
        `SELECT u.id, u.username, u.email, u.password_hash AS "passwordHash", u.role, u.guest_id AS "guestId",
                g.name AS "guestFirstName", g.paternal AS "guestPaternal"
         FROM users u
         LEFT JOIN guests g ON g.id = u.guest_id
         WHERE LOWER(u.email) = $1 OR LOWER(u.username) = $1
         LIMIT 1`,
        [clean],
      )
      const row = res.rows[0]
      if (!row) return null
      return {
        id: Number(row.id),
        username: row.username,
        email: row.email,
        passwordHash: row.passwordHash,
        role: row.role,
        guestId: row.guestId ? Number(row.guestId) : null,
        name: row.guestFirstName ? `${row.guestFirstName} ${row.guestPaternal}` : row.username,
      }
    },

    async getMetrics() {
      await ensureReady()
      const [roomsRes, guestsRes, resRes] = await Promise.all([
        pool.query('SELECT id, available FROM rooms'),
        pool.query('SELECT id FROM guests'),
        pool.query('SELECT id, total, status FROM reservations'),
      ])
      return computeMetrics({
        rooms: roomsRes.rows,
        guests: guestsRes.rows,
        reservations: resRes.rows,
      })
    },

    async listRooms() {
      await ensureReady()
      const res = await pool.query('SELECT * FROM rooms ORDER BY id ASC')
      return res.rows.map(mapRoomRow)
    },

    async createRoom(payload) {
      await ensureReady()
      const clean = validateRoomInput(payload)
      const dup = await pool.query('SELECT id FROM rooms WHERE number = $1 LIMIT 1', [clean.number])
      if (dup.rows.length > 0) {
        throw new DomainError(409, 'Ya existe una habitación con ese número.')
      }
      const res = await pool.query(
        `INSERT INTO rooms (number, type, price, capacity, status, available, description, amenities, image)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
         RETURNING *`,
        [
          clean.number,
          clean.type,
          clean.price,
          clean.capacity,
          clean.status,
          clean.available,
          clean.description,
          JSON.stringify(clean.amenities),
          clean.image,
        ],
      )
      return mapRoomRow(res.rows[0])
    },

    async updateRoom(rawId, payload, { today = todayUtc() } = {}) {
      await ensureReady()
      const id = parsePositiveInt(rawId, 'roomId')
      return withTransaction(pool, async (client) => {
        const roomRes = await client.query('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [id])
        if (roomRes.rows.length === 0) {
          throw new DomainError(404, 'Habitación no encontrada.')
        }
        const existingRoom = mapRoomRow(roomRes.rows[0])
        const resRows = await client.query(
          `${RESERVATION_SELECT} WHERE r.room_id = $1 FOR UPDATE`,
          [id],
        )
        const existingReservations = resRows.rows.map(mapReservationRow)
        const clean = validateRoomInput(payload, { existingReservations, existingRoom })

        const dup = await client.query(
          'SELECT id FROM rooms WHERE number = $1 AND id <> $2 LIMIT 1',
          [clean.number, id],
        )
        if (dup.rows.length > 0) {
          throw new DomainError(409, 'Ya existe una habitación con ese número.')
        }

        const updated = await client.query(
          `UPDATE rooms
           SET number = $2, type = $3, price = $4, capacity = $5, status = $6, available = $7,
               description = $8, amenities = $9::jsonb, image = $10
           WHERE id = $1
           RETURNING *`,
          [
            id,
            clean.number,
            clean.type,
            clean.price,
            clean.capacity,
            clean.status,
            clean.available,
            clean.description,
            JSON.stringify(clean.amenities),
            clean.image,
          ],
        )
        if (clean.status !== 'Mantenimiento') {
          await syncAffectedStatuses(client, [id], [], today)
          const syncedRes = await client.query('SELECT * FROM rooms WHERE id = $1', [id])
          return mapRoomRow(syncedRes.rows[0] || updated.rows[0])
        }
        return mapRoomRow(updated.rows[0])
      })
    },

    async deleteRoom(rawId) {
      await ensureReady()
      const id = parsePositiveInt(rawId, 'roomId')
      return withTransaction(pool, async (client) => {
        const roomRes = await client.query('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [id])
        if (roomRes.rows.length === 0) {
          throw new DomainError(404, 'Habitación no encontrada.')
        }
        const resRows = await client.query(
          `${RESERVATION_SELECT} WHERE r.room_id = $1 FOR UPDATE`,
          [id],
        )
        const roomReservations = resRows.rows.map(mapReservationRow)
        assertCanDeleteRoom(id, roomReservations)
        await client.query(
          "DELETE FROM reservations WHERE room_id = $1 AND status IN ('Anulada', 'Completada')",
          [id],
        )
        await client.query('DELETE FROM rooms WHERE id = $1', [id])
        return { ok: true, id }
      })
    },

    async listGuests() {
      await ensureReady()
      const res = await pool.query('SELECT * FROM guests ORDER BY id ASC')
      return res.rows.map(mapGuestRow)
    },

    async getGuest(rawId) {
      await ensureReady()
      const id = parsePositiveInt(rawId, 'guestId')
      const res = await pool.query('SELECT * FROM guests WHERE id = $1', [id])
      if (res.rows.length === 0) {
        throw new DomainError(404, 'Huésped no encontrado.')
      }
      return mapGuestRow(res.rows[0])
    },

    async createGuest(payload) {
      await ensureReady()
      const clean = validateGuestInput(payload)
      const dup = await pool.query(
        'SELECT id FROM guests WHERE dni = $1 OR email = $2 LIMIT 1',
        [clean.dni, clean.email],
      )
      if (dup.rows.length > 0) {
        throw new DomainError(409, 'Ya existe un huésped registrado con ese DNI o correo.')
      }
      const res = await pool.query(
        `INSERT INTO guests (name, paternal, maternal, dni, phone, email, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [clean.name, clean.paternal, clean.maternal, clean.dni, clean.phone, clean.email, clean.status],
      )
      return mapGuestRow(res.rows[0])
    },

    async updateGuest(rawId, payload, { today = todayUtc() } = {}) {
      await ensureReady()
      const id = parsePositiveInt(rawId, 'guestId')
      return withTransaction(pool, async (client) => {
        const cur = await client.query('SELECT * FROM guests WHERE id = $1 FOR UPDATE', [id])
        if (cur.rows.length === 0) {
          throw new DomainError(404, 'Huésped no encontrado.')
        }
        const existingGuest = mapGuestRow(cur.rows[0])
        const clean = validateGuestInput(payload, { existingGuest })
        const dup = await client.query(
          'SELECT id FROM guests WHERE (dni = $1 OR email = $2) AND id <> $3 LIMIT 1',
          [clean.dni, clean.email, id],
        )
        if (dup.rows.length > 0) {
          throw new DomainError(409, 'Ya existe un huésped registrado con ese DNI o correo.')
        }
        const updated = await client.query(
          `UPDATE guests
           SET name = $2, paternal = $3, maternal = $4, dni = $5, phone = $6, email = $7, status = $8
           WHERE id = $1
           RETURNING *`,
          [id, clean.name, clean.paternal, clean.maternal, clean.dni, clean.phone, clean.email, clean.status],
        )
        await client.query(
          'UPDATE users SET email = $2, username = $2 WHERE guest_id = $1',
          [id, clean.email],
        )
        await syncAffectedStatuses(client, [], [id], today)
        const syncedRes = await client.query('SELECT * FROM guests WHERE id = $1', [id])
        return mapGuestRow(syncedRes.rows[0] || updated.rows[0])
      })
    },

    async deleteGuest(rawId) {
      await ensureReady()
      const id = parsePositiveInt(rawId, 'guestId')
      return withTransaction(pool, async (client) => {
        const cur = await client.query('SELECT * FROM guests WHERE id = $1 FOR UPDATE', [id])
        if (cur.rows.length === 0) {
          throw new DomainError(404, 'Huésped no encontrado.')
        }
        const resRows = await client.query(
          `${RESERVATION_SELECT} WHERE r.guest_id = $1 FOR UPDATE`,
          [id],
        )
        const guestReservations = resRows.rows.map(mapReservationRow)
        assertCanDeleteGuest(id, guestReservations)
        await client.query(
          "DELETE FROM reservations WHERE guest_id = $1 AND status IN ('Anulada', 'Completada')",
          [id],
        )
        await client.query('DELETE FROM users WHERE guest_id = $1', [id])
        await client.query('DELETE FROM guests WHERE id = $1', [id])
        return { ok: true, id }
      })
    },

    async listReservations() {
      await ensureReady()
      const res = await pool.query(`${RESERVATION_SELECT} ORDER BY r.id DESC`)
      return hydrateReservations(pool, res.rows)
    },

    async listReservationsByGuest(guestId) {
      await ensureReady()
      const id = parsePositiveInt(guestId, 'guestId')
      const res = await pool.query(
        `${RESERVATION_SELECT} WHERE r.guest_id = $1 ORDER BY r.id DESC`,
        [id],
      )
      return hydrateReservations(pool, res.rows)
    },

    async createReservation(payload, { today = todayUtc() } = {}) {
      await ensureReady()
      const targetRoomId = parsePositiveInt(payload?.roomId, 'roomId')
      const targetGuestId = parsePositiveInt(payload?.guestId, 'guestId')

      return withTransaction(pool, async (client) => {
        const roomRes = await client.query('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [targetRoomId])
        const guestRes = await client.query('SELECT * FROM guests WHERE id = $1 FOR UPDATE', [targetGuestId])
        const activeRes = await client.query(
          `${RESERVATION_SELECT} WHERE r.room_id = $1 AND r.status NOT IN ('Anulada', 'Completada') FOR UPDATE`,
          [targetRoomId],
        )

        const rooms = roomRes.rows.map(mapRoomRow)
        const guests = guestRes.rows.map(mapGuestRow)
        const reservations = activeRes.rows.map(mapReservationRow)

        const clean = validateReservationInput(payload, {
          rooms,
          guests,
          reservations,
          today,
        })

        const inserted = await client.query(
          `INSERT INTO reservations
            (guest_id, room_id, entry_date, exit_date, nights, price, total, status, observations, cancel_reason)
           VALUES ($1, $2, $3::date, $4::date, $5, $6, $7, $8, $9, $10)
           RETURNING
            id,
            guest_id AS "guestId",
            room_id AS "roomId",
            TO_CHAR(entry_date, 'YYYY-MM-DD') AS entry,
            TO_CHAR(exit_date, 'YYYY-MM-DD') AS exit,
            nights,
            price,
            total,
            status,
            observations,
            cancel_reason AS "cancelReason",
            created_at AS "createdAt"`,
          [
            clean.guestId,
            clean.roomId,
            clean.entry,
            clean.exit,
            clean.nights,
            clean.price,
            clean.total,
            clean.status,
            clean.observations,
            clean.cancelReason,
          ],
        )

        await syncAffectedStatuses(client, [clean.roomId], [clean.guestId], today)
        const [hydrated] = await hydrateReservations(client, inserted.rows)
        return hydrated
      })
    },

    async updateReservation(rawId, payload, { today = todayUtc() } = {}) {
      await ensureReady()
      const id = parsePositiveInt(rawId, 'reservationId')

      return withTransaction(pool, async (client) => {
        const curRes = await client.query(
          `${RESERVATION_SELECT} WHERE r.id = $1 FOR UPDATE`,
          [id],
        )
        if (curRes.rows.length === 0) {
          throw new DomainError(404, 'Reserva no encontrada.')
        }
        const existing = mapReservationRow(curRes.rows[0])
        const targetRoomId =
          payload?.roomId === undefined
            ? existing.roomId
            : parsePositiveInt(payload.roomId, 'roomId')
        const targetGuestId =
          payload?.guestId === undefined
            ? existing.guestId
            : parsePositiveInt(payload.guestId, 'guestId')

        const roomIds = [...new Set([existing.roomId, targetRoomId])].sort((a, b) => a - b)
        const guestIds = [...new Set([existing.guestId, targetGuestId])].sort((a, b) => a - b)

        const [roomRes, guestRes, activeRes] = await Promise.all([
          client.query('SELECT * FROM rooms WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE', [roomIds]),
          client.query('SELECT * FROM guests WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE', [guestIds]),
          client.query(
            `${RESERVATION_SELECT} WHERE r.room_id = $1 AND r.status NOT IN ('Anulada', 'Completada') FOR UPDATE`,
            [targetRoomId],
          ),
        ])

        const clean = validateReservationInput(payload, {
          rooms: roomRes.rows.map(mapRoomRow),
          guests: guestRes.rows.map(mapGuestRow),
          reservations: activeRes.rows.map(mapReservationRow),
          today,
          existing,
          excludeId: id,
        })

        const updated = await client.query(
          `UPDATE reservations
           SET guest_id = $2, room_id = $3, entry_date = $4::date, exit_date = $5::date,
               nights = $6, price = $7, total = $8, status = $9, observations = $10, cancel_reason = $11
           WHERE id = $1
           RETURNING
            id,
            guest_id AS "guestId",
            room_id AS "roomId",
            TO_CHAR(entry_date, 'YYYY-MM-DD') AS entry,
            TO_CHAR(exit_date, 'YYYY-MM-DD') AS exit,
            nights,
            price,
            total,
            status,
            observations,
            cancel_reason AS "cancelReason",
            created_at AS "createdAt"`,
          [
            id,
            clean.guestId,
            clean.roomId,
            clean.entry,
            clean.exit,
            clean.nights,
            clean.price,
            clean.total,
            clean.status,
            clean.observations,
            clean.cancelReason,
          ],
        )

        await syncAffectedStatuses(client, roomIds, guestIds, today)
        const [hydrated] = await hydrateReservations(client, updated.rows)
        return hydrated
      })
    },

    async cancelReservation(rawId, reason = '', actor = null, { today = todayUtc() } = {}) {
      await ensureReady()
      const id = parsePositiveInt(rawId, 'reservationId')

      return withTransaction(pool, async (client) => {
        const curRes = await client.query(
          `${RESERVATION_SELECT} WHERE r.id = $1 FOR UPDATE`,
          [id],
        )
        if (curRes.rows.length === 0) {
          throw new DomainError(404, 'Reserva no encontrada.')
        }
        const existing = mapReservationRow(curRes.rows[0])

        if (actor && actor.role !== 'admin' && existing.guestId !== actor.guestId) {
          throw new DomainError(403, 'No tienes permiso para anular la reserva de otro huésped.')
        }
        if (existing.status === 'Completada') {
          throw new DomainError(409, 'No se puede anular una reserva ya completada.')
        }

        const cleanReason = String(reason ?? '').trim().slice(0, 240)
        const updated = await client.query(
          `UPDATE reservations
           SET status = 'Anulada', cancel_reason = $2
           WHERE id = $1
           RETURNING
            id,
            guest_id AS "guestId",
            room_id AS "roomId",
            TO_CHAR(entry_date, 'YYYY-MM-DD') AS entry,
            TO_CHAR(exit_date, 'YYYY-MM-DD') AS exit,
            nights,
            price,
            total,
            status,
            observations,
            cancel_reason AS "cancelReason",
            created_at AS "createdAt"`,
          [id, cleanReason],
        )

        await syncAffectedStatuses(client, [existing.roomId], [existing.guestId], today)
        const [hydrated] = await hydrateReservations(client, updated.rows)
        return hydrated
      })
    },

    async deleteReservation(rawId, { today = todayUtc() } = {}) {
      await ensureReady()
      const id = parsePositiveInt(rawId, 'reservationId')

      return withTransaction(pool, async (client) => {
        const curRes = await client.query(
          `${RESERVATION_SELECT} WHERE r.id = $1 FOR UPDATE`,
          [id],
        )
        if (curRes.rows.length === 0) {
          throw new DomainError(404, 'Reserva no encontrada.')
        }
        const existing = mapReservationRow(curRes.rows[0])
        await client.query('DELETE FROM reservations WHERE id = $1', [id])
        await syncAffectedStatuses(client, [existing.roomId], [existing.guestId], today)
        return { ok: true, id }
      })
    },
  }
}
