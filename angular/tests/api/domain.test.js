import { describe, expect, it } from 'vitest'
import {
  addDaysUtc,
  assertCanDeleteGuest,
  assertCanDeleteRoom,
  buildPublicRoom,
  buildSeedData,
  computeMetrics,
  computeSyncedStatuses,
  DomainError,
  isValidIsoDate,
  nightsBetween,
  todayUtc,
  validateGuestInput,
  validateReservationInput,
  validateRoomInput,
} from '../../api/_lib/domain.js'

describe('R1 Domain Engine', () => {
  it('validates UTC date helpers and rejects invalid calendar dates', () => {
    const fixedToday = todayUtc(new Date('2026-11-27T23:59:00.000Z'))
    expect(fixedToday).toBe('2026-11-27')
    expect(addDaysUtc(fixedToday, 4)).toBe('2026-12-01')
    expect(nightsBetween('2026-11-27', '2026-12-01')).toBe(4)

    expect(isValidIsoDate('2026-11-27')).toBe(true)
    expect(isValidIsoDate('2026-02-30')).toBe(false)
    expect(isValidIsoDate('2026-13-01')).toBe(false)
    expect(isValidIsoDate('2026/11/27')).toBe(false)
  })

  it('rejects past entry dates, invalid exit dates, missing FKs, and maintenance rooms', () => {
    const today = '2026-11-27'
    const seed = buildSeedData(today)
    const rooms = [
      ...seed.rooms,
      {
        id: 4,
        number: '404',
        type: 'Suite',
        price: 300,
        capacity: 2,
        status: 'Mantenimiento',
        available: false,
        description: '',
        amenities: [],
        image: '/img/isidro1.jpg',
      },
    ]

    expect(() =>
      validateReservationInput(
        { guestId: 'abc', roomId: 1, entry: '2026-11-28', exit: '2026-11-30' },
        { rooms, guests: seed.guests, reservations: seed.reservations, today },
      ),
    ).toThrowError(DomainError)

    expect(() =>
      validateReservationInput(
        { guestId: 999, roomId: 1, entry: '2026-11-28', exit: '2026-11-30' },
        { rooms, guests: seed.guests, reservations: seed.reservations, today },
      ),
    ).toThrowError(/Huésped no encontrado/)

    expect(() =>
      validateReservationInput(
        { guestId: 1, roomId: 1, entry: '2026-11-26', exit: '2026-11-28' },
        { rooms, guests: seed.guests, reservations: seed.reservations, today },
      ),
    ).toThrowError(/pasado/)

    expect(() =>
      validateReservationInput(
        { guestId: 1, roomId: 1, entry: '2026-11-28', exit: '2026-11-28' },
        { rooms, guests: seed.guests, reservations: seed.reservations, today },
      ),
    ).toThrowError(/posterior/)

    expect(() =>
      validateReservationInput(
        { guestId: 1, roomId: 4, entry: '2026-11-28', exit: '2026-11-30' },
        { rooms, guests: seed.guests, reservations: seed.reservations, today },
      ),
    ).toThrowError(/mantenimiento/)
  })

  it('enforces half-open [entry, exit) overlap and allows adjacent turnover, terminal, and self-update', () => {
    const today = '2026-11-27'
    const seed = buildSeedData(today)
    // Seed reservation #1 on room 1 is Confirmada: 2026-11-30 .. 2026-12-03

    expect(() =>
      validateReservationInput(
        { guestId: 3, roomId: 1, entry: '2026-12-01', exit: '2026-12-04' },
        { rooms: seed.rooms, guests: seed.guests, reservations: seed.reservations, today },
      ),
    ).toThrowError(/ya está reservada/)

    // Same-day checkout/check-in on 2026-12-03 is allowed
    const adjacent = validateReservationInput(
      { guestId: 3, roomId: 1, entry: '2026-12-03', exit: '2026-12-05', total: 9999, nights: 99 },
      { rooms: seed.rooms, guests: seed.guests, reservations: seed.reservations, today },
    )
    expect(adjacent.nights).toBe(2)
    expect(adjacent.price).toBe(120)
    expect(adjacent.total).toBe(240)

    // Updating existing reservation #1 against itself is allowed
    const selfUpdate = validateReservationInput(
      { guestId: 1, roomId: 1, entry: '2026-11-30', exit: '2026-12-04', status: 'Confirmada' },
      {
        rooms: seed.rooms,
        guests: seed.guests,
        reservations: seed.reservations,
        today,
        existing: seed.reservations[0],
        excludeId: 1,
      },
    )
    expect(selfUpdate.nights).toBe(4)
    expect(selfUpdate.total).toBe(480)

    // Closing an existing past reservation to Completada/Anulada is allowed with unchanged entry
    const pastExisting = {
      ...seed.reservations[0],
      entry: '2026-11-20',
      exit: '2026-11-22',
    }
    const completedPast = validateReservationInput(
      { guestId: 1, roomId: 1, entry: '2026-11-20', exit: '2026-11-22', status: 'Completada' },
      {
        rooms: seed.rooms,
        guests: seed.guests,
        reservations: [pastExisting],
        today,
        existing: pastExisting,
        excludeId: 1,
      },
    )
    expect(completedPast.status).toBe('Completada')

    // Extending exit or editing observations on an ongoing En curso stay started before today is allowed if entry is unchanged
    const ongoingPast = {
      ...seed.reservations[1],
      entry: '2026-11-25',
      exit: '2026-11-28',
      status: 'En curso',
    }
    const extendedOngoing = validateReservationInput(
      {
        guestId: 2,
        roomId: 2,
        entry: '2026-11-25',
        exit: '2026-11-30',
        status: 'En curso',
        observations: 'Extiende estadía',
      },
      {
        rooms: seed.rooms,
        guests: seed.guests,
        reservations: [ongoingPast],
        today,
        existing: ongoingPast,
        excludeId: ongoingPast.id,
      },
    )
    expect(extendedOngoing.nights).toBe(5)
    expect(extendedOngoing.total).toBe(950)
    expect(extendedOngoing.observations).toBe('Extiende estadía')

    // Changing entry of an ongoing En curso stay to another past date is still rejected
    expect(() =>
      validateReservationInput(
        {
          guestId: 2,
          roomId: 2,
          entry: '2026-11-24',
          exit: '2026-11-30',
          status: 'En curso',
        },
        {
          rooms: seed.rooms,
          guests: seed.guests,
          reservations: [ongoingPast],
          today,
          existing: ongoingPast,
          excludeId: ongoingPast.id,
        },
      ),
    ).toThrowError(/pasado/)
  })

  it('synchronizes room and guest statuses atomically and respects Mantenimiento', () => {
    const today = '2026-11-27'
    const seed = buildSeedData(today)

    // Initial seed sync: room 101 Disponible (future stay), room 202 Ocupada (En curso), room 305 Disponible (Anulada)
    expect(seed.rooms.find((r) => r.id === 1)?.status).toBe('Disponible')
    expect(seed.rooms.find((r) => r.id === 1)?.available).toBe(true)
    expect(seed.rooms.find((r) => r.id === 2)?.status).toBe('Ocupada')
    expect(seed.rooms.find((r) => r.id === 2)?.available).toBe(false)
    expect(seed.guests.find((g) => g.id === 2)?.status).toBe('Hospedado')
    expect(seed.guests.find((g) => g.id === 1)?.status).toBe('Activo')

    // Cancelling reservation #2 frees room 202 and guest 2
    const cancelledRes = seed.reservations.map((r) =>
      r.id === 2 ? { ...r, status: 'Anulada', cancelReason: 'Salida anticipada' } : r,
    )
    const roomsWithMaint = seed.rooms.map((r) =>
      r.id === 3 ? { ...r, status: 'Mantenimiento', available: false } : r,
    )
    const afterCancel = computeSyncedStatuses(roomsWithMaint, seed.guests, cancelledRes, today)
    expect(afterCancel.rooms.find((r) => r.id === 2)?.status).toBe('Disponible')
    expect(afterCancel.rooms.find((r) => r.id === 2)?.available).toBe(true)
    expect(afterCancel.guests.find((g) => g.id === 2)?.status).toBe('Activo')
    expect(afterCancel.rooms.find((r) => r.id === 3)?.status).toBe('Mantenimiento')
    expect(afterCancel.rooms.find((r) => r.id === 3)?.available).toBe(false)
  })

  it('validates room/guest inputs, delete guards, public room sanitization, and metrics', () => {
    const today = '2026-11-27'
    const seed = buildSeedData(today)

    expect(() =>
      validateRoomInput(
        { number: '202', type: 'Doble', price: 190, status: 'Mantenimiento' },
        { existingReservations: seed.reservations, existingRoom: seed.rooms[1] },
      ),
    ).toThrowError(/reservas activas/)

    const validGuest = validateGuestInput({
      name: 'Ana',
      paternal: 'Pérez',
      maternal: 'Quispe',
      dni: '12345678',
      phone: '987654321',
      email: 'ANA@Correo.COM',
    })
    expect(validGuest.email).toBe('ana@correo.com')
    expect(validGuest.status).toBe('Activo')

    const preservedHostedGuest = validateGuestInput(
      {
        name: 'Jorge',
        paternal: 'Ramírez',
        maternal: 'Soto',
        dni: '45127896',
        phone: '956123789',
        email: 'jorge@correo.com',
      },
      { existingGuest: { status: 'Hospedado' } },
    )
    expect(preservedHostedGuest.status).toBe('Hospedado')

    expect(() => assertCanDeleteRoom(1, seed.reservations)).toThrowError(/reservas activas/)
    expect(() => assertCanDeleteGuest(2, seed.reservations)).toThrowError(/reservas activas/)
    expect(() => assertCanDeleteRoom(3, seed.reservations)).not.toThrow()
    expect(() => assertCanDeleteGuest(3, seed.reservations)).not.toThrow()

    const pubRoom1 = buildPublicRoom(seed.rooms[0], seed.reservations, {
      entry: addDaysUtc(today, 4),
      exit: addDaysUtc(today, 5),
    })
    expect(pubRoom1.availableForRange).toBe(false)
    expect(pubRoom1.bookedRanges).toEqual([{ entry: addDaysUtc(today, 3), exit: addDaysUtc(today, 6) }])
    expect(pubRoom1).not.toHaveProperty('guestId')
    expect(pubRoom1).not.toHaveProperty('observations')

    const metrics = computeMetrics(seed)
    expect(metrics).toEqual({
      activeReservations: 2,
      availableRooms: 2,
      totalGuests: 3,
      confirmedRevenue: 740,
    })
  })

  it('supports partial updates using existing records while rejecting explicit invalid or empty values', () => {
    const today = '2026-11-27'
    const seed = buildSeedData(today)

    // Partial room update preserves omitted fields
    const partialRoom = validateRoomInput(
      { price: 245, description: 'Renovada' },
      { existingReservations: seed.reservations, existingRoom: seed.rooms[0] },
    )
    expect(partialRoom.number).toBe('101')
    expect(partialRoom.type).toBe('Simple')
    expect(partialRoom.price).toBe(245)
    expect(partialRoom.description).toBe('Renovada')

    // Explicit null or empty room fields still rejected
    expect(() =>
      validateRoomInput({ number: '' }, { existingRoom: seed.rooms[0] }),
    ).toThrowError(DomainError)
    expect(() =>
      validateRoomInput({ number: null }, { existingRoom: seed.rooms[0] }),
    ).toThrowError(DomainError)
    expect(() =>
      validateRoomInput({ price: null }, { existingRoom: seed.rooms[0] }),
    ).toThrowError(DomainError)
    expect(() =>
      validateRoomInput({ status: '' }, { existingRoom: seed.rooms[0] }),
    ).toThrowError(DomainError)

    // Partial guest update preserves omitted fields
    const partialGuest = validateGuestInput(
      { name: 'Mariana' },
      { existingGuest: seed.guests[0] },
    )
    expect(partialGuest.name).toBe('Mariana')
    expect(partialGuest.paternal).toBe('Gutiérrez')
    expect(partialGuest.dni).toBe('72451238')
    expect(partialGuest.email).toBe('maria@correo.com')

    // Explicit invalid/empty guest fields still rejected
    expect(() =>
      validateGuestInput({ name: '' }, { existingGuest: seed.guests[0] }),
    ).toThrowError(DomainError)
    expect(() =>
      validateGuestInput({ dni: null }, { existingGuest: seed.guests[0] }),
    ).toThrowError(DomainError)
    expect(() =>
      validateGuestInput({ email: 'not-an-email' }, { existingGuest: seed.guests[0] }),
    ).toThrowError(DomainError)

    // Partial reservation update preserves guestId, roomId, entry, exit
    const partialResv = validateReservationInput(
      { status: 'Completada' },
      {
        rooms: seed.rooms,
        guests: seed.guests,
        reservations: seed.reservations,
        today,
        existing: seed.reservations[1],
        excludeId: seed.reservations[1].id,
      },
    )
    expect(partialResv.guestId).toBe(2)
    expect(partialResv.roomId).toBe(2)
    expect(partialResv.entry).toBe(today)
    expect(partialResv.status).toBe('Completada')

    // Explicit invalid/null reservation fields still rejected
    expect(() =>
      validateReservationInput(
        { roomId: null, status: 'Confirmada' },
        {
          rooms: seed.rooms,
          guests: seed.guests,
          reservations: seed.reservations,
          today,
          existing: seed.reservations[0],
          excludeId: 1,
        },
      ),
    ).toThrowError(DomainError)
    expect(() =>
      validateReservationInput(
        { entry: '' },
        {
          rooms: seed.rooms,
          guests: seed.guests,
          reservations: seed.reservations,
          today,
          existing: seed.reservations[0],
          excludeId: 1,
        },
      ),
    ).toThrowError(DomainError)
  })
})
