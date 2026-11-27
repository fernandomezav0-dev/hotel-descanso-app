// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { addDaysUtc, nightsBetween, rangesOverlap, todayUtc } from '../../src/data'
import {
  BOOKING_DRAFT_KEY,
  buildAdminReservationPrefillUrl,
  clearBookingDraft,
  loadBookingDraft,
  saveBookingDraft,
  validateBookingSelection,
} from '../../src/utils/booking'

describe('Booking domain validation & draft persistence', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('computes UTC date arithmetic and nights accurately', () => {
    const today = todayUtc()
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(addDaysUtc('2026-12-30', 3)).toBe('2027-01-02')
    expect(nightsBetween('2026-12-01', '2026-12-04')).toBe(3)
    expect(nightsBetween('2026-12-04', '2026-12-04')).toBe(0)
    expect(nightsBetween('2026-12-05', '2026-12-04')).toBe(0)
  })

  it('validates half-open [entry, exit) overlap logic', () => {
    expect(rangesOverlap('2026-12-01', '2026-12-04', '2026-12-03', '2026-12-05')).toBe(true)
    expect(rangesOverlap('2026-12-01', '2026-12-04', '2026-12-04', '2026-12-06')).toBe(false)
    expect(rangesOverlap('2026-12-05', '2026-12-07', '2026-12-01', '2026-12-05')).toBe(false)
  })

  it('rejects past dates, invalid ranges, maintenance rooms, and overlapping ranges', () => {
    const today = '2026-12-01'
    const room = {
      id: 1,
      number: '101',
      status: 'Disponible',
      bookedRanges: [{ entry: '2026-12-05', exit: '2026-12-08' }],
    }

    expect(
      validateBookingSelection({ room, entry: '2026-11-30', exit: '2026-12-02', today }),
    ).toContain('pasado')

    expect(
      validateBookingSelection({ room, entry: '2026-12-02', exit: '2026-12-02', today }),
    ).toContain('posterior')

    expect(
      validateBookingSelection({ room, entry: '2026-12-04', exit: '2026-12-06', today }),
    ).toContain('solapan')

    expect(
      validateBookingSelection({
        room: { ...room, status: 'Mantenimiento' },
        entry: '2026-12-10',
        exit: '2026-12-12',
        today,
      }),
    ).toContain('mantenimiento')

    // Adjacent checkout/checkin is valid
    expect(
      validateBookingSelection({ room, entry: '2026-12-08', exit: '2026-12-10', today }),
    ).toBe('')
  })

  it('persists, loads, and clears descanso_booking_draft cleanly', () => {
    const saved = saveBookingDraft({
      roomId: 3,
      roomNumber: '305',
      roomType: 'Pet-friendly',
      price: 230,
      entry: '2026-12-10',
      exit: '2026-12-12',
      observations: 'Viaja con mascota',
    })
    expect(saved.roomId).toBe(3)
    expect(localStorage.getItem(BOOKING_DRAFT_KEY)).toBeTruthy()

    const loaded = loadBookingDraft()
    expect(loaded).toMatchObject({
      roomId: 3,
      roomNumber: '305',
      roomType: 'Pet-friendly',
      price: 230,
      entry: '2026-12-10',
      exit: '2026-12-12',
      observations: 'Viaja con mascota',
    })

    const url = buildAdminReservationPrefillUrl(loaded)
    expect(url).toContain('/reservas?new=1')
    expect(url).toContain('roomId=3')
    expect(url).toContain('entry=2026-12-10')
    expect(url).toContain('exit=2026-12-12')

    clearBookingDraft()
    expect(loadBookingDraft()).toBeNull()
  })
})
