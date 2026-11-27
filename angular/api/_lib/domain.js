export const ROOM_STATUSES = ['Disponible', 'Ocupada', 'Mantenimiento']
export const GUEST_STATUSES = ['Activo', 'Hospedado']
export const RESERVATION_STATUSES = ['Pendiente', 'Confirmada', 'En curso', 'Completada', 'Anulada']
export const BLOCKING_STATUSES = new Set(['Pendiente', 'Confirmada', 'En curso'])
export const TERMINAL_STATUSES = new Set(['Completada', 'Anulada'])

export class DomainError extends Error {
  constructor(status, message, details = null) {
    super(message)
    this.name = 'DomainError'
    this.status = status
    this.details = details
  }
}

export function todayUtc(now = new Date()) {
  const dt = now instanceof Date ? now : new Date(now)
  if (Number.isNaN(dt.getTime())) {
    throw new DomainError(400, 'Fecha de referencia inválida.')
  }
  return dt.toISOString().slice(0, 10)
}

export function isValidIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }
  const [year, month, day] = value.split('-').map(Number)
  const dt = new Date(Date.UTC(year, month - 1, day))
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  )
}

export function addDaysUtc(isoDate, days) {
  if (!isValidIsoDate(isoDate)) {
    throw new DomainError(400, 'Fecha ISO inválida.')
  }
  const [year, month, day] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(year, month - 1, day + Number(days)))
  return dt.toISOString().slice(0, 10)
}

export function nightsBetween(entry, exit) {
  if (!isValidIsoDate(entry) || !isValidIsoDate(exit)) {
    return 0
  }
  const [sy, sm, sd] = entry.split('-').map(Number)
  const [ey, em, ed] = exit.split('-').map(Number)
  const startMs = Date.UTC(sy, sm - 1, sd)
  const endMs = Date.UTC(ey, em - 1, ed)
  return Math.round((endMs - startMs) / 86400000)
}

export function parsePositiveInt(value, fieldName = 'id') {
  if (typeof value === 'boolean' || value === null || value === undefined || value === '') {
    throw new DomainError(400, `${fieldName} debe ser un entero positivo.`)
  }
  const num = typeof value === 'number' ? value : Number(String(value).trim())
  if (!Number.isInteger(num) || num <= 0) {
    throw new DomainError(400, `${fieldName} debe ser un entero positivo.`)
  }
  return num
}

export function rangesOverlap(entryA, exitA, entryB, exitB) {
  return entryA < exitB && entryB < exitA
}

function normalizeAmenities(input) {
  if (Array.isArray(input)) {
    return input.map((item) => String(item).trim()).filter(Boolean)
  }
  if (typeof input === 'string') {
    return input
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  }
  return []
}

export function validateRoomInput(payload, { existingReservations = [], existingRoom = null } = {}) {
  const number = String(
    payload?.number === undefined ? (existingRoom?.number ?? '') : (payload.number ?? ''),
  ).trim()
  const type = String(
    payload?.type === undefined ? (existingRoom?.type ?? '') : (payload.type ?? ''),
  ).trim()
  const rawPrice = payload?.price === undefined ? existingRoom?.price : payload.price
  const price =
    typeof rawPrice === 'boolean' || rawPrice === null || rawPrice === ''
      ? NaN
      : Number(rawPrice)
  const rawCapacity =
    payload?.capacity === undefined ? (existingRoom?.capacity ?? 2) : payload.capacity
  const capacity =
    typeof rawCapacity === 'boolean' || rawCapacity === null || rawCapacity === ''
      ? NaN
      : Number(rawCapacity)
  const status = String(
    payload?.status === undefined ? (existingRoom?.status ?? 'Disponible') : (payload.status ?? ''),
  ).trim()
  const description = String(
    payload?.description === undefined
      ? (existingRoom?.description ?? '')
      : (payload.description ?? ''),
  ).trim()
  const amenities =
    payload?.amenities !== undefined
      ? normalizeAmenities(payload.amenities)
      : (existingRoom?.amenities ?? [])
  const image =
    String(
      payload?.image === undefined
        ? (existingRoom?.image ?? '/img/isidro1.jpg')
        : (payload.image ?? ''),
    ).trim() || '/img/isidro1.jpg'

  if (!number || number.length > 16) {
    throw new DomainError(400, 'El número de habitación es obligatorio (máximo 16 caracteres).')
  }
  if (!type || type.length > 40) {
    throw new DomainError(400, 'El tipo de habitación es obligatorio.')
  }
  if (!Number.isFinite(price) || price <= 0) {
    throw new DomainError(400, 'El precio por noche debe ser mayor a 0.')
  }
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 20) {
    throw new DomainError(400, 'La capacidad debe ser un entero entre 1 y 20.')
  }
  if (!ROOM_STATUSES.includes(status)) {
    throw new DomainError(400, 'Estado de habitación inválido.')
  }

  if (status === 'Mantenimiento' && existingRoom) {
    const hasBlocking = existingReservations.some(
      (r) => r.roomId === existingRoom.id && BLOCKING_STATUSES.has(r.status),
    )
    if (hasBlocking) {
      throw new DomainError(
        409,
        'No se puede cambiar la habitación a Mantenimiento mientras tenga reservas activas.',
      )
    }
  }

  return {
    number,
    type,
    price: Math.round(price * 100) / 100,
    capacity,
    status,
    available: status === 'Disponible',
    description,
    amenities,
    image,
  }
}

export function validateGuestInput(payload, { existingGuest = null } = {}) {
  const name = String(
    payload?.name === undefined ? (existingGuest?.name ?? '') : (payload.name ?? ''),
  ).trim()
  const paternal = String(
    payload?.paternal === undefined ? (existingGuest?.paternal ?? '') : (payload.paternal ?? ''),
  ).trim()
  const maternal = String(
    payload?.maternal === undefined ? (existingGuest?.maternal ?? '') : (payload.maternal ?? ''),
  ).trim()
  const dni = String(
    payload?.dni === undefined ? (existingGuest?.dni ?? '') : (payload.dni ?? ''),
  ).trim()
  const phone = String(
    payload?.phone === undefined ? (existingGuest?.phone ?? '') : (payload.phone ?? ''),
  ).trim()
  const email = String(
    payload?.email === undefined ? (existingGuest?.email ?? '') : (payload.email ?? ''),
  )
    .trim()
    .toLowerCase()
  const status = String(
    payload?.status === undefined ? (existingGuest?.status ?? 'Activo') : (payload.status ?? ''),
  ).trim()

  if (name.length < 3 || paternal.length < 3 || maternal.length < 3) {
    throw new DomainError(400, 'Nombre y apellidos deben tener al menos 3 caracteres.')
  }
  if (!/^\d{8}$/.test(dni)) {
    throw new DomainError(400, 'El DNI debe contener exactamente 8 dígitos.')
  }
  if (!/^\d{9}$/.test(phone)) {
    throw new DomainError(400, 'El teléfono debe contener exactamente 9 dígitos.')
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new DomainError(400, 'El correo electrónico no es válido.')
  }
  if (!GUEST_STATUSES.includes(status)) {
    throw new DomainError(400, 'Estado de huésped inválido.')
  }

  return {
    name,
    paternal,
    maternal,
    dni,
    phone,
    email,
    status,
  }
}

export function validateReservationInput(
  payload,
  { rooms = [], guests = [], reservations = [], today = todayUtc(), existing = null, excludeId = null } = {},
) {
  const guestId = parsePositiveInt(
    payload?.guestId === undefined && existing ? existing.guestId : payload?.guestId,
    'guestId',
  )
  const roomId = parsePositiveInt(
    payload?.roomId === undefined && existing ? existing.roomId : payload?.roomId,
    'roomId',
  )
  const entry = String(
    payload?.entry === undefined ? (existing?.entry ?? '') : (payload.entry ?? ''),
  ).trim()
  const exit = String(
    payload?.exit === undefined ? (existing?.exit ?? '') : (payload.exit ?? ''),
  ).trim()
  const status = String(
    payload?.status === undefined ? (existing?.status ?? 'Confirmada') : (payload.status ?? ''),
  ).trim()
  const observations = String(
    payload?.observations === undefined ? (existing?.observations ?? '') : (payload.observations ?? ''),
  )
    .trim()
    .slice(0, 1000)
  const cancelReason =
    status === 'Anulada'
      ? String(
          payload?.cancelReason === undefined
            ? (existing?.cancelReason ?? '')
            : (payload.cancelReason ?? ''),
        )
          .trim()
          .slice(0, 240)
      : ''

  if (!RESERVATION_STATUSES.includes(status)) {
    throw new DomainError(400, 'Estado de reserva inválido.')
  }

  const guest = guests.find((g) => g.id === guestId)
  if (!guest) {
    throw new DomainError(404, 'Huésped no encontrado.')
  }

  const room = rooms.find((r) => r.id === roomId)
  if (!room) {
    throw new DomainError(404, 'Habitación no encontrada.')
  }

  if (!isValidIsoDate(entry) || !isValidIsoDate(exit)) {
    throw new DomainError(400, 'Las fechas deben tener formato YYYY-MM-DD válido.')
  }

  const isAllowedPastExisting =
    Boolean(existing) &&
    entry === existing.entry &&
    (status === 'Completada' ||
      status === 'Anulada' ||
      (existing.status === 'En curso' && status === 'En curso'))

  if (!isAllowedPastExisting && entry < today) {
    throw new DomainError(400, 'La fecha de entrada no puede estar en el pasado.')
  }

  const nights = nightsBetween(entry, exit)
  if (nights < 1) {
    throw new DomainError(400, 'La fecha de salida debe ser posterior a la fecha de entrada.')
  }

  if (!TERMINAL_STATUSES.has(status)) {
    if (room.status === 'Mantenimiento') {
      throw new DomainError(409, 'La habitación seleccionada se encuentra en mantenimiento.')
    }
    const conflict = reservations.find(
      (r) =>
        r.id !== excludeId &&
        r.roomId === roomId &&
        !TERMINAL_STATUSES.has(r.status) &&
        rangesOverlap(entry, exit, r.entry, r.exit),
    )
    if (conflict) {
      throw new DomainError(409, 'La habitación ya está reservada en el rango de fechas seleccionado.')
    }
  }

  const price = Math.round(Number(room.price) * 100) / 100
  const total = Math.round(nights * price * 100) / 100

  return {
    guestId,
    roomId,
    entry,
    exit,
    nights,
    price,
    total,
    status,
    observations,
    cancelReason,
  }
}

export function isOccupyingReservation(reservation, today = todayUtc()) {
  if (!reservation) return false
  if (reservation.status === 'En curso') return true
  if (reservation.status === 'Confirmada') {
    return reservation.entry <= today && reservation.exit > today
  }
  return false
}

export function computeSyncedStatuses(rooms, guests, reservations, today = todayUtc()) {
  const occupiedRoomIds = new Set()
  const occupiedGuestIds = new Set()

  for (const reservation of reservations) {
    if (isOccupyingReservation(reservation, today)) {
      occupiedRoomIds.add(reservation.roomId)
      occupiedGuestIds.add(reservation.guestId)
    }
  }

  const syncedRooms = rooms.map((room) => {
    if (room.status === 'Mantenimiento') {
      return { ...room, status: 'Mantenimiento', available: false }
    }
    const occupied = occupiedRoomIds.has(room.id)
    return {
      ...room,
      status: occupied ? 'Ocupada' : 'Disponible',
      available: !occupied,
    }
  })

  const syncedGuests = guests.map((guest) => ({
    ...guest,
    status: occupiedGuestIds.has(guest.id) ? 'Hospedado' : 'Activo',
  }))

  return { rooms: syncedRooms, guests: syncedGuests }
}

export function assertCanDeleteRoom(roomId, reservations) {
  const hasBlocking = reservations.some(
    (r) => r.roomId === roomId && BLOCKING_STATUSES.has(r.status),
  )
  if (hasBlocking) {
    throw new DomainError(409, 'No se puede eliminar: la habitación tiene reservas activas.')
  }
}

export function assertCanDeleteGuest(guestId, reservations) {
  const hasBlocking = reservations.some(
    (r) => r.guestId === guestId && BLOCKING_STATUSES.has(r.status),
  )
  if (hasBlocking) {
    throw new DomainError(409, 'No se puede eliminar: el huésped tiene reservas activas.')
  }
}

export function buildPublicRoom(room, reservations, queryRange = null) {
  const bookedRanges = reservations
    .filter((r) => r.roomId === room.id && !TERMINAL_STATUSES.has(r.status))
    .map((r) => ({ entry: r.entry, exit: r.exit }))
    .sort((a, b) => a.entry.localeCompare(b.entry))

  const base = {
    id: room.id,
    number: room.number,
    type: room.type,
    price: Number(room.price),
    capacity: Number(room.capacity ?? 2),
    status: room.status,
    available: Boolean(room.available),
    description: room.description,
    amenities: Array.isArray(room.amenities) ? room.amenities : [],
    image: room.image || '/img/isidro1.jpg',
    bookedRanges,
  }

  if (queryRange?.entry && queryRange?.exit) {
    const hasConflict = bookedRanges.some((range) =>
      rangesOverlap(queryRange.entry, queryRange.exit, range.entry, range.exit),
    )
    base.availableForRange = room.status !== 'Mantenimiento' && !hasConflict
  }

  return base
}

export function enrichReservation(reservation, roomsById, guestsById) {
  const guest = guestsById.get(reservation.guestId)
  const room = roomsById.get(reservation.roomId)
  const guestName = guest ? `${guest.name} ${guest.paternal}` : ''
  const roomNumber = room ? room.number : ''
  return {
    id: reservation.id,
    guestId: reservation.guestId,
    roomId: reservation.roomId,
    guestName,
    guest: guestName,
    roomNumber,
    room: roomNumber,
    type: room ? room.type : '',
    entry: reservation.entry,
    exit: reservation.exit,
    nights: Number(reservation.nights),
    price: Number(reservation.price),
    total: Number(reservation.total),
    status: reservation.status,
    observations: reservation.observations || '',
    cancelReason: reservation.cancelReason || '',
    createdAt: reservation.createdAt || new Date().toISOString(),
  }
}

export function computeMetrics({ rooms = [], guests = [], reservations = [] }) {
  const activeReservations = reservations.filter((r) => BLOCKING_STATUSES.has(r.status)).length
  const availableRooms = rooms.filter((r) => Boolean(r.available)).length
  const totalGuests = guests.length
  const confirmedRevenue =
    Math.round(
      reservations
        .filter((r) => r.status === 'Confirmada' || r.status === 'En curso' || r.status === 'Completada')
        .reduce((acc, r) => acc + Number(r.total || 0), 0) * 100,
    ) / 100

  return {
    activeReservations,
    availableRooms,
    totalGuests,
    confirmedRevenue,
  }
}

export function buildSeedData(today = todayUtc()) {
  const rawRooms = [
    {
      id: 1,
      number: '101',
      type: 'Simple',
      price: 120,
      capacity: 1,
      status: 'Disponible',
      available: true,
      description: 'Habitación cómoda con cama individual, escritorio de trabajo y baño privado.',
      amenities: ['WiFi', 'Desayuno', 'TV'],
      image: '/img/isidro1.jpg',
    },
    {
      id: 2,
      number: '202',
      type: 'Doble',
      price: 190,
      capacity: 2,
      status: 'Disponible',
      available: true,
      description: 'Amplia habitación con cama doble, vista exterior a San Isidro y minibar.',
      amenities: ['WiFi', 'Desayuno', 'Minibar'],
      image: '/img/isidro2.jpg',
    },
    {
      id: 3,
      number: '305',
      type: 'Pet-friendly',
      price: 230,
      capacity: 3,
      status: 'Disponible',
      available: true,
      description: 'Espacio diseñado para disfrutar la estadía junto a tu mascota con kit de bienvenida.',
      amenities: ['WiFi', 'Desayuno', 'Kit para mascota'],
      image: '/img/isidro3.jpg',
    },
  ]

  const rawGuests = [
    {
      id: 1,
      name: 'María',
      paternal: 'Gutiérrez',
      maternal: 'López',
      dni: '72451238',
      phone: '987654321',
      email: 'maria@correo.com',
      status: 'Activo',
    },
    {
      id: 2,
      name: 'Jorge',
      paternal: 'Ramírez',
      maternal: 'Soto',
      dni: '45127896',
      phone: '956123789',
      email: 'jorge@correo.com',
      status: 'Activo',
    },
    {
      id: 3,
      name: 'Lucía',
      paternal: 'Torres',
      maternal: 'Vega',
      dni: '70894561',
      phone: '965478123',
      email: 'lucia@correo.com',
      status: 'Activo',
    },
  ]

  const createdAt = `${today}T12:00:00.000Z`
  const reservations = [
    {
      id: 1,
      guestId: 1,
      roomId: 1,
      entry: addDaysUtc(today, 3),
      exit: addDaysUtc(today, 6),
      nights: 3,
      price: 120,
      total: 360,
      status: 'Confirmada',
      observations: 'Llegada a las 14:00',
      cancelReason: '',
      createdAt,
    },
    {
      id: 2,
      guestId: 2,
      roomId: 2,
      entry: today,
      exit: addDaysUtc(today, 2),
      nights: 2,
      price: 190,
      total: 380,
      status: 'En curso',
      observations: 'Solicita almohada adicional',
      cancelReason: '',
      createdAt,
    },
    {
      id: 3,
      guestId: 3,
      roomId: 3,
      entry: addDaysUtc(today, 8),
      exit: addDaysUtc(today, 12),
      nights: 4,
      price: 230,
      total: 920,
      status: 'Anulada',
      observations: 'Viaja con mascota pequeña',
      cancelReason: 'Solicitud del huésped',
      createdAt,
    },
  ]

  const synced = computeSyncedStatuses(rawRooms, rawGuests, reservations, today)
  return {
    rooms: synced.rooms,
    guests: synced.guests,
    reservations,
    users: [],
  }
}
