import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  assertCanDeleteGuest,
  assertCanDeleteRoom,
  buildPublicRoom,
  buildSeedData,
  computeMetrics,
  computeSyncedStatuses,
  DomainError,
  enrichReservation,
  parsePositiveInt,
  TERMINAL_STATUSES,
  todayUtc,
  validateGuestInput,
  validateReservationInput,
  validateRoomInput,
} from './domain.js'

const mutexByFile = new Map()

function defaultLocalDbFile() {
  if (process.env.LOCAL_DB_FILE?.trim()) {
    return path.resolve(process.env.LOCAL_DB_FILE.trim())
  }
  const workspaceHash = crypto.createHash('sha1').update(process.cwd()).digest('hex').slice(0, 12)
  return path.join(os.tmpdir(), `hotel-descanso-local-${workspaceHash}.json`)
}

function nextId(items) {
  return items.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1
}

function withFileLock(filePath, fn) {
  const prev = mutexByFile.get(filePath) || Promise.resolve()
  const next = prev.then(fn, fn)
  const tail = next.catch(() => {})
  mutexByFile.set(filePath, tail)
  return next
}

async function readOrSeedState(filePath, today) {
  try {
    const raw = await fs.readFile(filePath, 'utf8')
    const parsed = JSON.parse(raw)
    if (
      parsed &&
      Array.isArray(parsed.rooms) &&
      Array.isArray(parsed.guests) &&
      Array.isArray(parsed.reservations) &&
      Array.isArray(parsed.users)
    ) {
      return parsed
    }
  } catch {
    /* file does not exist yet or is unreadable */
  }
  const seed = buildSeedData(today)
  await writeState(filePath, seed)
  return seed
}

async function writeState(filePath, state) {
  await fs.mkdir(path.dirname(filePath), { recursive: true })
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  await fs.writeFile(tempPath, JSON.stringify(state, null, 2), 'utf8')
  await fs.rename(tempPath, filePath)
}

function hydrateAllReservations(state, list) {
  const roomsById = new Map(state.rooms.map((r) => [r.id, r]))
  const guestsById = new Map(state.guests.map((g) => [g.id, g]))
  return list.map((r) => enrichReservation(r, roomsById, guestsById))
}

export function createLocalRepo(customDbFile = null) {
  const filePath = customDbFile ? path.resolve(customDbFile) : defaultLocalDbFile()

  return {
    storage: 'local-dev',
    filePath,

    async health() {
      await withFileLock(filePath, () => readOrSeedState(filePath, todayUtc()))
      return { ok: true, storage: 'local-dev', dbConfigured: false, missingEnvVars: [] }
    },

    async listPublicRooms(queryRange = null) {
      return withFileLock(filePath, async () => {
        const state = await readOrSeedState(filePath, todayUtc())
        return state.rooms
          .slice()
          .sort((a, b) => a.id - b.id)
          .map((room) => buildPublicRoom(room, state.reservations, queryRange))
      })
    },

    async registerGuest({ name, paternal, maternal, dni, phone, email, passwordHash }) {
      return withFileLock(filePath, async () => {
        const state = await readOrSeedState(filePath, todayUtc())
        const clean = validateGuestInput({ name, paternal, maternal, dni, phone, email, status: 'Activo' })

        if (state.guests.some((g) => g.email === clean.email || g.dni === clean.dni)) {
          throw new DomainError(409, 'Ya existe una cuenta o huésped registrado con ese correo o DNI.')
        }
        if (state.users.some((u) => u.email === clean.email || u.username === clean.email)) {
          throw new DomainError(409, 'Ya existe una cuenta registrada con ese correo.')
        }

        const newGuest = {
          id: nextId(state.guests),
          ...clean,
        }
        const newUser = {
          id: nextId(state.users),
          username: clean.email,
          email: clean.email,
          passwordHash,
          role: 'guest',
          guestId: newGuest.id,
        }
        state.guests.push(newGuest)
        state.users.push(newUser)
        await writeState(filePath, state)

        return {
          id: newUser.id,
          role: 'guest',
          guestId: newGuest.id,
          username: newUser.username,
          email: newUser.email,
          name: `${newGuest.name} ${newGuest.paternal}`,
        }
      })
    },

    async findUserByIdentifier(identifier) {
      return withFileLock(filePath, async () => {
        const state = await readOrSeedState(filePath, todayUtc())
        const clean = String(identifier ?? '').trim().toLowerCase()
        if (!clean) return null
        const user = state.users.find(
          (u) => u.email.toLowerCase() === clean || u.username.toLowerCase() === clean,
        )
        if (!user) return null
        const guest = user.guestId ? state.guests.find((g) => g.id === user.guestId) : null
        return {
          id: user.id,
          username: user.username,
          email: user.email,
          passwordHash: user.passwordHash,
          role: user.role,
          guestId: user.guestId ?? null,
          name: guest ? `${guest.name} ${guest.paternal}` : user.username,
        }
      })
    },

    async getMetrics() {
      return withFileLock(filePath, async () => {
        const state = await readOrSeedState(filePath, todayUtc())
        return computeMetrics(state)
      })
    },

    async listRooms() {
      return withFileLock(filePath, async () => {
        const state = await readOrSeedState(filePath, todayUtc())
        return state.rooms.slice().sort((a, b) => a.id - b.id)
      })
    },

    async createRoom(payload) {
      return withFileLock(filePath, async () => {
        const state = await readOrSeedState(filePath, todayUtc())
        const clean = validateRoomInput(payload)
        if (state.rooms.some((r) => r.number === clean.number)) {
          throw new DomainError(409, 'Ya existe una habitación con ese número.')
        }
        const room = { id: nextId(state.rooms), ...clean }
        state.rooms.push(room)
        await writeState(filePath, state)
        return room
      })
    },

    async updateRoom(rawId, payload, { today = todayUtc() } = {}) {
      return withFileLock(filePath, async () => {
        const id = parsePositiveInt(rawId, 'roomId')
        const state = await readOrSeedState(filePath, today)
        const existingRoom = state.rooms.find((r) => r.id === id)
        if (!existingRoom) {
          throw new DomainError(404, 'Habitación no encontrada.')
        }
        const clean = validateRoomInput(payload, {
          existingReservations: state.reservations,
          existingRoom,
        })
        if (state.rooms.some((r) => r.number === clean.number && r.id !== id)) {
          throw new DomainError(409, 'Ya existe una habitación con ese número.')
        }
        const updated = { id, ...clean }
        state.rooms = state.rooms.map((r) => (r.id === id ? updated : r))
        if (clean.status !== 'Mantenimiento') {
          const synced = computeSyncedStatuses(state.rooms, state.guests, state.reservations, today)
          state.rooms = synced.rooms
          state.guests = synced.guests
        }
        await writeState(filePath, state)
        return state.rooms.find((r) => r.id === id)
      })
    },

    async deleteRoom(rawId) {
      return withFileLock(filePath, async () => {
        const id = parsePositiveInt(rawId, 'roomId')
        const state = await readOrSeedState(filePath, todayUtc())
        const existingRoom = state.rooms.find((r) => r.id === id)
        if (!existingRoom) {
          throw new DomainError(404, 'Habitación no encontrada.')
        }
        assertCanDeleteRoom(id, state.reservations)
        state.reservations = state.reservations.filter(
          (r) => !(r.roomId === id && TERMINAL_STATUSES.has(r.status)),
        )
        state.rooms = state.rooms.filter((r) => r.id !== id)
        await writeState(filePath, state)
        return { ok: true, id }
      })
    },

    async listGuests() {
      return withFileLock(filePath, async () => {
        const state = await readOrSeedState(filePath, todayUtc())
        return state.guests.slice().sort((a, b) => a.id - b.id)
      })
    },

    async getGuest(rawId) {
      return withFileLock(filePath, async () => {
        const id = parsePositiveInt(rawId, 'guestId')
        const state = await readOrSeedState(filePath, todayUtc())
        const guest = state.guests.find((g) => g.id === id)
        if (!guest) {
          throw new DomainError(404, 'Huésped no encontrado.')
        }
        return guest
      })
    },

    async createGuest(payload) {
      return withFileLock(filePath, async () => {
        const state = await readOrSeedState(filePath, todayUtc())
        const clean = validateGuestInput(payload)
        if (state.guests.some((g) => g.dni === clean.dni || g.email === clean.email)) {
          throw new DomainError(409, 'Ya existe un huésped registrado con ese DNI o correo.')
        }
        const guest = { id: nextId(state.guests), ...clean }
        state.guests.push(guest)
        await writeState(filePath, state)
        return guest
      })
    },

    async updateGuest(rawId, payload, { today = todayUtc() } = {}) {
      return withFileLock(filePath, async () => {
        const id = parsePositiveInt(rawId, 'guestId')
        const state = await readOrSeedState(filePath, today)
        const existing = state.guests.find((g) => g.id === id)
        if (!existing) {
          throw new DomainError(404, 'Huésped no encontrado.')
        }
        const clean = validateGuestInput(payload, { existingGuest: existing })
        if (state.guests.some((g) => (g.dni === clean.dni || g.email === clean.email) && g.id !== id)) {
          throw new DomainError(409, 'Ya existe un huésped registrado con ese DNI o correo.')
        }
        const updated = { id, ...clean }
        state.guests = state.guests.map((g) => (g.id === id ? updated : g))
        state.users = state.users.map((u) =>
          u.guestId === id ? { ...u, email: clean.email, username: clean.email } : u,
        )
        const synced = computeSyncedStatuses(state.rooms, state.guests, state.reservations, today)
        state.rooms = synced.rooms
        state.guests = synced.guests
        await writeState(filePath, state)
        return state.guests.find((g) => g.id === id)
      })
    },

    async deleteGuest(rawId) {
      return withFileLock(filePath, async () => {
        const id = parsePositiveInt(rawId, 'guestId')
        const state = await readOrSeedState(filePath, todayUtc())
        const existing = state.guests.find((g) => g.id === id)
        if (!existing) {
          throw new DomainError(404, 'Huésped no encontrado.')
        }
        assertCanDeleteGuest(id, state.reservations)
        state.reservations = state.reservations.filter(
          (r) => !(r.guestId === id && TERMINAL_STATUSES.has(r.status)),
        )
        state.users = state.users.filter((u) => u.guestId !== id)
        state.guests = state.guests.filter((g) => g.id !== id)
        await writeState(filePath, state)
        return { ok: true, id }
      })
    },

    async listReservations() {
      return withFileLock(filePath, async () => {
        const state = await readOrSeedState(filePath, todayUtc())
        const sorted = state.reservations.slice().sort((a, b) => b.id - a.id)
        return hydrateAllReservations(state, sorted)
      })
    },

    async listReservationsByGuest(guestId) {
      return withFileLock(filePath, async () => {
        const id = parsePositiveInt(guestId, 'guestId')
        const state = await readOrSeedState(filePath, todayUtc())
        const filtered = state.reservations
          .filter((r) => r.guestId === id)
          .sort((a, b) => b.id - a.id)
        return hydrateAllReservations(state, filtered)
      })
    },

    async createReservation(payload, { today = todayUtc() } = {}) {
      return withFileLock(filePath, async () => {
        const state = await readOrSeedState(filePath, today)
        const clean = validateReservationInput(payload, {
          rooms: state.rooms,
          guests: state.guests,
          reservations: state.reservations,
          today,
        })
        const created = {
          id: nextId(state.reservations),
          ...clean,
          createdAt: new Date().toISOString(),
        }
        state.reservations.push(created)
        const synced = computeSyncedStatuses(state.rooms, state.guests, state.reservations, today)
        state.rooms = synced.rooms
        state.guests = synced.guests
        await writeState(filePath, state)
        return hydrateAllReservations(state, [created])[0]
      })
    },

    async updateReservation(rawId, payload, { today = todayUtc() } = {}) {
      return withFileLock(filePath, async () => {
        const id = parsePositiveInt(rawId, 'reservationId')
        const state = await readOrSeedState(filePath, today)
        const existing = state.reservations.find((r) => r.id === id)
        if (!existing) {
          throw new DomainError(404, 'Reserva no encontrada.')
        }
        const clean = validateReservationInput(payload, {
          rooms: state.rooms,
          guests: state.guests,
          reservations: state.reservations,
          today,
          existing,
          excludeId: id,
        })
        const updated = {
          ...existing,
          ...clean,
          id,
        }
        state.reservations = state.reservations.map((r) => (r.id === id ? updated : r))
        const synced = computeSyncedStatuses(state.rooms, state.guests, state.reservations, today)
        state.rooms = synced.rooms
        state.guests = synced.guests
        await writeState(filePath, state)
        return hydrateAllReservations(state, [updated])[0]
      })
    },

    async cancelReservation(rawId, reason = '', actor = null, { today = todayUtc() } = {}) {
      return withFileLock(filePath, async () => {
        const id = parsePositiveInt(rawId, 'reservationId')
        const state = await readOrSeedState(filePath, today)
        const existing = state.reservations.find((r) => r.id === id)
        if (!existing) {
          throw new DomainError(404, 'Reserva no encontrada.')
        }
        if (actor && actor.role !== 'admin' && existing.guestId !== actor.guestId) {
          throw new DomainError(403, 'No tienes permiso para anular la reserva de otro huésped.')
        }
        if (existing.status === 'Completada') {
          throw new DomainError(409, 'No se puede anular una reserva ya completada.')
        }
        const updated = {
          ...existing,
          status: 'Anulada',
          cancelReason: String(reason ?? '').trim().slice(0, 240),
        }
        state.reservations = state.reservations.map((r) => (r.id === id ? updated : r))
        const synced = computeSyncedStatuses(state.rooms, state.guests, state.reservations, today)
        state.rooms = synced.rooms
        state.guests = synced.guests
        await writeState(filePath, state)
        return hydrateAllReservations(state, [updated])[0]
      })
    },

    async deleteReservation(rawId, { today = todayUtc() } = {}) {
      return withFileLock(filePath, async () => {
        const id = parsePositiveInt(rawId, 'reservationId')
        const state = await readOrSeedState(filePath, today)
        const existing = state.reservations.find((r) => r.id === id)
        if (!existing) {
          throw new DomainError(404, 'Reserva no encontrada.')
        }
        state.reservations = state.reservations.filter((r) => r.id !== id)
        const synced = computeSyncedStatuses(state.rooms, state.guests, state.reservations, today)
        state.rooms = synced.rooms
        state.guests = synced.guests
        await writeState(filePath, state)
        return { ok: true, id }
      })
    },
  }
}
