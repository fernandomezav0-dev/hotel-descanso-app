import { describe, expect, it } from 'vitest'
import {
  addDaysUtc,
  BOOKING_DRAFT_KEY,
  clearBookingDraft,
  formatDateDisplay,
  formatMoney,
  nightsBetween,
  rangesOverlap,
  readBookingDraft,
  saveBookingDraft,
  todayUtc,
  validateBookingSelection,
} from '../../src/app/utils/booking-helpers.ts'

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  }
}

describe('Pre-Login Booking Flow, Validation & Draft Persistence (R1 & R2)', () => {
  const fixedToday = '2026-11-27'

  it('computes UTC dates, nights, and money formatting accurately', () => {
    expect(todayUtc(new Date('2026-11-27T23:59:59.000Z'))).toBe('2026-11-27')
    expect(addDaysUtc(fixedToday, 1)).toBe('2026-11-28')
    expect(addDaysUtc(fixedToday, 4)).toBe('2026-12-01')
    expect(nightsBetween('2026-12-01', '2026-12-04')).toBe(3)
    expect(nightsBetween('2026-12-04', '2026-12-01')).toBe(0)
    expect(formatDateDisplay('2026-12-01')).toBe('01/12/2026')
    expect(formatMoney(360)).toContain('360')
  })

  it('validates half-open [entry, exit) interval overlaps correctly', () => {
    expect(rangesOverlap('2026-12-01', '2026-12-04', '2026-12-03', '2026-12-05')).toBe(true)
    expect(rangesOverlap('2026-12-01', '2026-12-04', '2026-12-04', '2026-12-06')).toBe(false)
    expect(rangesOverlap('2026-12-05', '2026-12-08', '2026-12-01', '2026-12-05')).toBe(false)
  })

  it('rejects past dates, invalid exit dates, maintenance rooms, and overlapping ranges', () => {
    const room = {
      status: 'Disponible',
      bookedRanges: [{ entry: '2026-12-10', exit: '2026-12-13' }],
    }

    expect(validateBookingSelection(room, '2026-11-26', '2026-11-28', fixedToday)).toBe(
      'La fecha de entrada no puede estar en el pasado.',
    )
    expect(validateBookingSelection(room, '2026-12-02', '2026-12-02', fixedToday)).toBe(
      'La fecha de salida debe ser posterior a la fecha de entrada.',
    )
    expect(validateBookingSelection(room, '2026-12-11', '2026-12-14', fixedToday)).toBe(
      'Las fechas seleccionadas se solapan con una reserva existente.',
    )
    expect(
      validateBookingSelection({ status: 'Mantenimiento', bookedRanges: [] }, '2026-12-01', '2026-12-03', fixedToday),
    ).toBe('La habitación se encuentra en mantenimiento.')

    // Valid adjacent range touching booked exit on 2026-12-13
    expect(validateBookingSelection(room, '2026-12-13', '2026-12-15', fixedToday)).toBeNull()
  })

  it('persists, restores, and clears descanso_booking_draft cleanly', () => {
    const storage = createMemoryStorage()
    const draft = {
      roomId: 3,
      roomNumber: '305',
      roomType: 'Pet-friendly',
      price: 230,
      entry: '2026-12-15',
      exit: '2026-12-18',
      observations: 'Viaja con mascota',
      updatedAt: '2026-11-27T11:00:00.000Z',
    }

    saveBookingDraft(draft, storage)
    expect(storage.getItem(BOOKING_DRAFT_KEY)).toBeTruthy()
    expect(readBookingDraft(storage)).toEqual(draft)

    clearBookingDraft(storage)
    expect(readBookingDraft(storage)).toBeNull()
  })
})
