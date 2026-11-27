import { nightsBetween, rangesOverlap, todayUtc } from '../data'

export const BOOKING_DRAFT_KEY = 'descanso_booking_draft'

export function loadBookingDraft() {
  try {
    const raw = localStorage.getItem(BOOKING_DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || !parsed.roomId) return null
    return {
      roomId: Number(parsed.roomId),
      roomNumber: String(parsed.roomNumber || ''),
      roomType: String(parsed.roomType || ''),
      price: Number(parsed.price || 0),
      entry: String(parsed.entry || ''),
      exit: String(parsed.exit || ''),
      observations: String(parsed.observations || ''),
      updatedAt: String(parsed.updatedAt || ''),
    }
  } catch {
    return null
  }
}

export function saveBookingDraft(draft) {
  if (!draft || !draft.roomId) return null
  const normalized = {
    roomId: Number(draft.roomId),
    roomNumber: String(draft.roomNumber || ''),
    roomType: String(draft.roomType || ''),
    price: Number(draft.price || 0),
    entry: String(draft.entry || ''),
    exit: String(draft.exit || ''),
    observations: String(draft.observations || ''),
    updatedAt: new Date().toISOString(),
  }
  try {
    localStorage.setItem(BOOKING_DRAFT_KEY, JSON.stringify(normalized))
  } catch {
    /* ignore storage quota errors */
  }
  return normalized
}

export function clearBookingDraft() {
  try {
    localStorage.removeItem(BOOKING_DRAFT_KEY)
  } catch {
    /* ignore storage errors */
  }
}

export function validateBookingSelection({ room, entry, exit, today = todayUtc() }) {
  if (!room) {
    return 'Selecciona una habitación.'
  }
  if (room.status === 'Mantenimiento') {
    return 'La habitación se encuentra en mantenimiento.'
  }
  if (!entry || !exit) {
    return 'Selecciona las fechas de entrada y salida.'
  }
  if (entry < today) {
    return 'La fecha de entrada no puede estar en el pasado.'
  }
  if (nightsBetween(entry, exit) < 1) {
    return 'La fecha de salida debe ser posterior a la fecha de entrada.'
  }
  const bookedRanges = Array.isArray(room.bookedRanges) ? room.bookedRanges : []
  if (bookedRanges.some((range) => rangesOverlap(entry, exit, range.entry, range.exit))) {
    return 'Las fechas seleccionadas se solapan con una reserva existente.'
  }
  return ''
}

export function buildAdminReservationPrefillUrl(draft) {
  const params = new URLSearchParams({ new: '1' })
  if (draft?.roomId) params.set('roomId', String(draft.roomId))
  if (draft?.entry) params.set('entry', draft.entry)
  if (draft?.exit) params.set('exit', draft.exit)
  if (draft?.observations) params.set('observations', draft.observations)
  return `/reservas?${params.toString()}`
}
