import { useCallback, useEffect, useMemo, useState } from 'react'
import { guestLabel, initialGuests, initialReservations, rooms as seedRooms } from '../data'
import { API_BASE_URL, API_ENDPOINTS, hotelApi } from '../services/api'
import { HotelContext } from './useHotel'

const STORAGE_KEY = 'descanso-eterno-react-v2'
const SESSION_KEY = 'descanso-eterno-react-admin-v2'

const readStored = (key, fallback) => {
  try {
    const value = localStorage.getItem(key)
    return value ? JSON.parse(value) : fallback
  } catch {
    return fallback
  }
}

export function HotelProvider({ children }) {
  const initialData = useMemo(
    () =>
      readStored(STORAGE_KEY, {
        guests: initialGuests,
        reservations: initialReservations,
        rooms: seedRooms,
      }),
    [],
  )

  const [guests, setGuests] = useState(initialData.guests)
  const [reservations, setReservations] = useState(initialData.reservations)
  const [rooms, setRooms] = useState(initialData.rooms)
  const [authenticated, setAuthenticated] = useState(() => readStored(SESSION_KEY, false))
  const [apiMode, setApiMode] = useState(() => (API_BASE_URL ? 'checking' : 'local'))
  const [loading, setLoading] = useState(() => Boolean(API_BASE_URL))

  const syncFromApi = useCallback(async () => {
    if (!API_BASE_URL) return
    try {
      const [roomsRes, guestsRes, reservationsRes] = await Promise.all([
        hotelApi.getRooms(),
        hotelApi.getGuests(),
        hotelApi.getReservations(),
      ])
      setRooms(roomsRes)
      setGuests(guestsRes)
      setReservations(reservationsRes)
      setApiMode('api')
    } catch {
      setApiMode('local')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!API_BASE_URL) return undefined
    let active = true
    Promise.all([hotelApi.getRooms(), hotelApi.getGuests(), hotelApi.getReservations()])
      .then(([roomsRes, guestsRes, reservationsRes]) => {
        if (!active) return
        setRooms(roomsRes)
        setGuests(guestsRes)
        setReservations(reservationsRes)
        setApiMode('api')
      })
      .catch(() => {
        if (!active) return
        setApiMode('local')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ guests, reservations, rooms }))
    } catch {
      /* ignore quota errors */
    }
  }, [guests, reservations, rooms])

  useEffect(() => {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(authenticated))
    } catch {
      /* ignore */
    }
  }, [authenticated])

  const value = useMemo(
    () => ({
      guests,
      reservations,
      rooms,
      authenticated,
      apiMode,
      loading,
      apiEndpoints: API_ENDPOINTS,
      refreshData: syncFromApi,

      async login(username, password) {
        if (apiMode === 'api') {
          try {
            const res = await hotelApi.login(username, password)
            if (res.authenticated) {
              setAuthenticated(true)
              return true
            }
            return false
          } catch (err) {
            if (err.isHttpError) return false
          }
        }
        if (username !== 'admin' || password !== 'admin123') return false
        setAuthenticated(true)
        return true
      },

      logout() {
        setAuthenticated(false)
      },

      async saveGuest(guest) {
        if (apiMode === 'api') {
          const res = guest.id
            ? await hotelApi.updateGuest(guest.id, guest)
            : await hotelApi.createGuest(guest)
          setGuests((list) =>
            guest.id
              ? list.map((item) => (item.id === guest.id ? res.data : item))
              : [...list, res.data],
          )
          return res.message
        }
        if (guests.some((item) => item.dni === guest.dni && item.id !== guest.id)) {
          throw new Error('Ya existe un huésped registrado con ese DNI.')
        }
        if (guest.id) {
          setGuests((list) => list.map((item) => (item.id === guest.id ? { ...item, ...guest } : item)))
          return 'Los datos del huésped se actualizaron correctamente.'
        }
        const nextId = Math.max(...guests.map((item) => item.id), 0) + 1
        setGuests((list) => [...list, { ...guest, id: nextId, status: guest.status || 'Activo' }])
        return 'Huésped registrado correctamente.'
      },

      async deleteGuest(id) {
        if (apiMode === 'api') {
          const res = await hotelApi.deleteGuest(id)
          setGuests((list) => list.filter((item) => item.id !== id))
          return res.message
        }
        const target = guests.find((item) => item.id === id)
        if (
          target &&
          reservations.some(
            (r) => r.guest === guestLabel(target) && (r.status === 'Confirmada' || r.status === 'Pendiente'),
          )
        ) {
          throw new Error('No se puede eliminar: el huésped tiene reservas activas.')
        }
        setGuests((list) => list.filter((item) => item.id !== id))
        return 'Huésped eliminado correctamente.'
      },

      async saveRoom(room) {
        if (apiMode === 'api') {
          const res = room.id
            ? await hotelApi.updateRoom(room.id, room)
            : await hotelApi.createRoom(room)
          setRooms((list) =>
            room.id
              ? list.map((item) => (item.id === room.id ? res.data : item))
              : [...list, res.data],
          )
          return res.message
        }
        if (rooms.some((item) => item.number === room.number && item.id !== room.id)) {
          throw new Error('Ya existe una habitación con ese número.')
        }
        if (room.id) {
          setRooms((list) => list.map((item) => (item.id === room.id ? { ...item, ...room } : item)))
          return 'Habitación actualizada correctamente.'
        }
        const nextId = Math.max(...rooms.map((item) => item.id), 0) + 1
        setRooms((list) => [...list, { ...room, id: nextId }])
        return 'Habitación registrada correctamente.'
      },

      async deleteRoom(id) {
        if (apiMode === 'api') {
          const res = await hotelApi.deleteRoom(id)
          setRooms((list) => list.filter((item) => item.id !== id))
          return res.message
        }
        const target = rooms.find((item) => item.id === id)
        if (
          target &&
          reservations.some(
            (r) => r.room === target.number && (r.status === 'Confirmada' || r.status === 'Pendiente'),
          )
        ) {
          throw new Error('No se puede eliminar: la habitación tiene reservas activas.')
        }
        setRooms((list) => list.filter((item) => item.id !== id))
        return 'Habitación eliminada correctamente.'
      },

      async saveReservation(reservation) {
        if (apiMode === 'api') {
          const res = reservation.id
            ? await hotelApi.updateReservation(reservation.id, reservation)
            : await hotelApi.createReservation(reservation)
          setReservations((list) =>
            reservation.id
              ? list.map((item) => (item.id === reservation.id ? res.data : item))
              : [...list, res.data],
          )
          return res.message
        }
        if (reservation.id) {
          setReservations((list) =>
            list.map((item) => (item.id === reservation.id ? { ...item, ...reservation } : item)),
          )
          return 'Reserva actualizada correctamente.'
        }
        const nextId = Math.max(...reservations.map((item) => item.id), 0) + 1
        setReservations((list) => [...list, { ...reservation, id: nextId, cancelReason: '' }])
        return 'Reserva registrada correctamente.'
      },

      async cancelReservation(id, reason = '') {
        if (apiMode === 'api') {
          const res = await hotelApi.cancelReservation(id, reason)
          setReservations((list) => list.map((item) => (item.id === id ? res.data : item)))
          return res.message
        }
        setReservations((list) =>
          list.map((item) => (item.id === id ? { ...item, status: 'Anulada', cancelReason: reason } : item)),
        )
        return 'La reserva fue anulada.'
      },

      guestNames: guests.map(guestLabel),
    }),
    [guests, reservations, rooms, authenticated, apiMode, loading, syncFromApi],
  )

  return <HotelContext.Provider value={value}>{children}</HotelContext.Provider>
}
