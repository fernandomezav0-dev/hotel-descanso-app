import { useCallback, useEffect, useMemo, useState } from 'react'
import { hotelApi } from '../services/api'
import {
  clearBookingDraft,
  loadBookingDraft,
  saveBookingDraft,
} from '../utils/booking'
import { HotelContext } from './useHotel'

export function HotelProvider({ children }) {
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [loggingOut, setLoggingOut] = useState(false)

  const [rooms, setRooms] = useState([])
  const [roomsLoading, setRoomsLoading] = useState(true)

  const [myReservations, setMyReservations] = useState([])
  const [myReservationsLoading, setMyReservationsLoading] = useState(false)

  const [adminMetrics, setAdminMetrics] = useState(null)
  const [adminMetricsLoading, setAdminMetricsLoading] = useState(false)

  const [adminRooms, setAdminRooms] = useState([])
  const [adminRoomsLoading, setAdminRoomsLoading] = useState(false)

  const [guests, setGuests] = useState([])
  const [guestsLoading, setGuestsLoading] = useState(false)

  const [reservations, setReservations] = useState([])
  const [reservationsLoading, setReservationsLoading] = useState(false)

  const [bookingDraft, setBookingDraftState] = useState(() => loadBookingDraft())

  const refreshPublicRooms = useCallback(async (query = {}) => {
    setRoomsLoading(true)
    try {
      const res = await hotelApi.getPublicRooms(query)
      const list = Array.isArray(res?.rooms) ? res.rooms : []
      setRooms(list)
      return list
    } finally {
      setRoomsLoading(false)
    }
  }, [])

  const refreshMe = useCallback(async () => {
    setLoggingOut(false)
    setAuthLoading(true)
    try {
      const res = await hotelApi.getMe()
      const nextUser = res?.authenticated && res?.user ? res.user : null
      setUser(nextUser)
      return nextUser
    } catch {
      setUser(null)
      return null
    } finally {
      setAuthLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const [meRes, roomsRes] = await Promise.allSettled([
          hotelApi.getMe(),
          hotelApi.getPublicRooms(),
        ])
        if (!active) return
        if (meRes.status === 'fulfilled' && meRes.value?.authenticated && meRes.value?.user) {
          setUser(meRes.value.user)
        } else {
          setUser(null)
        }
        if (roomsRes.status === 'fulfilled' && Array.isArray(roomsRes.value?.rooms)) {
          setRooms(roomsRes.value.rooms)
        }
      } finally {
        if (active) {
          setAuthLoading(false)
          setRoomsLoading(false)
        }
      }
    })()

    return () => {
      active = false
    }
  }, [])

  const refreshMyReservations = useCallback(async () => {
    setMyReservationsLoading(true)
    try {
      const res = await hotelApi.getMyReservations()
      const list = Array.isArray(res?.reservations) ? res.reservations : []
      setMyReservations(list)
      return list
    } finally {
      setMyReservationsLoading(false)
    }
  }, [])

  const refreshAdminMetrics = useCallback(async () => {
    setAdminMetricsLoading(true)
    try {
      const data = await hotelApi.getAdminMetrics()
      setAdminMetrics(data)
      return data
    } finally {
      setAdminMetricsLoading(false)
    }
  }, [])

  const refreshAdminRooms = useCallback(async () => {
    setAdminRoomsLoading(true)
    try {
      const res = await hotelApi.getAdminRooms()
      const list = Array.isArray(res?.rooms) ? res.rooms : []
      setAdminRooms(list)
      return list
    } finally {
      setAdminRoomsLoading(false)
    }
  }, [])

  const refreshAdminGuests = useCallback(async () => {
    setGuestsLoading(true)
    try {
      const res = await hotelApi.getAdminGuests()
      const list = Array.isArray(res?.guests) ? res.guests : []
      setGuests(list)
      return list
    } finally {
      setGuestsLoading(false)
    }
  }, [])

  const refreshAdminReservations = useCallback(async () => {
    setReservationsLoading(true)
    try {
      const res = await hotelApi.getAdminReservations()
      const list = Array.isArray(res?.reservations) ? res.reservations : []
      setReservations(list)
      return list
    } finally {
      setReservationsLoading(false)
    }
  }, [])

  const setBookingDraft = useCallback((draft) => {
    if (!draft) {
      clearBookingDraft()
      setBookingDraftState(null)
      return null
    }
    const saved = saveBookingDraft(draft)
    setBookingDraftState(saved)
    return saved
  }, [])

  const clearDraft = useCallback(() => {
    clearBookingDraft()
    setBookingDraftState(null)
  }, [])

  const clearLoggingOut = useCallback(() => {
    setLoggingOut(false)
  }, [])

  const login = useCallback(async (identifier, password) => {
    setLoggingOut(false)
    const res = await hotelApi.login(identifier, password)
    const loggedInUser = res?.user ?? null
    setUser(loggedInUser)
    return loggedInUser
  }, [])

  const register = useCallback(async (payload) => {
    setLoggingOut(false)
    const res = await hotelApi.register(payload)
    const registeredUser = res?.user ?? null
    setUser(registeredUser)
    return registeredUser
  }, [])

  const logout = useCallback(async () => {
    setLoggingOut(true)
    try {
      await hotelApi.logout()
    } catch {
      // Always clear local session even if the network request fails
    } finally {
      setUser(null)
      setMyReservations([])
      setAdminMetrics(null)
      setAdminRooms([])
      setGuests([])
      setReservations([])
      refreshPublicRooms().catch(() => {})
    }
  }, [refreshPublicRooms])

  const createMyReservation = useCallback(
    async (payload) => {
      const res = await hotelApi.createMyReservation(payload)
      await Promise.allSettled([refreshPublicRooms(), refreshMyReservations()])
      return res
    },
    [refreshPublicRooms, refreshMyReservations],
  )

  const cancelMyReservation = useCallback(
    async (id, reason = '') => {
      const res = await hotelApi.cancelMyReservation(id, reason)
      await Promise.allSettled([refreshPublicRooms(), refreshMyReservations()])
      return res
    },
    [refreshPublicRooms, refreshMyReservations],
  )

  const saveGuest = useCallback(
    async (guest) => {
      const res = guest.id
        ? await hotelApi.updateAdminGuest(guest.id, guest)
        : await hotelApi.createAdminGuest(guest)
      await refreshAdminGuests()
      return res?.message || 'Huésped guardado correctamente.'
    },
    [refreshAdminGuests],
  )

  const deleteGuest = useCallback(
    async (id) => {
      const res = await hotelApi.deleteAdminGuest(id)
      await refreshAdminGuests()
      return res?.message || 'Huésped eliminado correctamente.'
    },
    [refreshAdminGuests],
  )

  const saveRoom = useCallback(
    async (room) => {
      const res = room.id
        ? await hotelApi.updateAdminRoom(room.id, room)
        : await hotelApi.createAdminRoom(room)
      await Promise.allSettled([refreshAdminRooms(), refreshPublicRooms()])
      return res?.message || 'Habitación guardada correctamente.'
    },
    [refreshAdminRooms, refreshPublicRooms],
  )

  const deleteRoom = useCallback(
    async (id) => {
      const res = await hotelApi.deleteAdminRoom(id)
      await Promise.allSettled([refreshAdminRooms(), refreshPublicRooms()])
      return res?.message || 'Habitación eliminada correctamente.'
    },
    [refreshAdminRooms, refreshPublicRooms],
  )

  const saveReservation = useCallback(
    async (reservation) => {
      const payload = {
        guestId: Number(reservation.guestId),
        roomId: Number(reservation.roomId),
        entry: reservation.entry,
        exit: reservation.exit,
        status: reservation.status,
        observations: reservation.observations ?? '',
        cancelReason: reservation.cancelReason ?? '',
      }
      const res = reservation.id
        ? await hotelApi.updateAdminReservation(reservation.id, payload)
        : await hotelApi.createAdminReservation(payload)
      await Promise.allSettled([
        refreshAdminReservations(),
        refreshAdminRooms(),
        refreshAdminGuests(),
        refreshPublicRooms(),
      ])
      return res?.message || 'Reserva guardada correctamente.'
    },
    [refreshAdminReservations, refreshAdminRooms, refreshAdminGuests, refreshPublicRooms],
  )

  const cancelReservation = useCallback(
    async (id, reason = '') => {
      const res = await hotelApi.cancelMyReservation(id, reason)
      await Promise.allSettled([
        refreshAdminReservations(),
        refreshAdminRooms(),
        refreshAdminGuests(),
        refreshPublicRooms(),
      ])
      return res?.message || 'La reserva fue anulada.'
    },
    [refreshAdminReservations, refreshAdminRooms, refreshAdminGuests, refreshPublicRooms],
  )

  const value = useMemo(
    () => ({
      user,
      authLoading,
      loggingOut,
      clearLoggingOut,
      authenticated: Boolean(user) && !loggingOut,
      isAdmin: user?.role === 'admin' && !loggingOut,
      isGuest: user?.role === 'guest' && !loggingOut,

      rooms,
      roomsLoading,
      refreshPublicRooms,

      myReservations,
      myReservationsLoading,
      refreshMyReservations,
      createMyReservation,
      cancelMyReservation,

      adminMetrics,
      adminMetricsLoading,
      refreshAdminMetrics,

      adminRooms,
      adminRoomsLoading,
      refreshAdminRooms,

      guests,
      guestsLoading,
      refreshAdminGuests,

      reservations,
      reservationsLoading,
      refreshAdminReservations,

      bookingDraft,
      setBookingDraft,
      clearDraft,

      refreshMe,
      login,
      register,
      logout,

      saveGuest,
      deleteGuest,
      saveRoom,
      deleteRoom,
      saveReservation,
      cancelReservation,
    }),
    [
      user,
      authLoading,
      loggingOut,
      clearLoggingOut,
      rooms,
      roomsLoading,
      refreshPublicRooms,
      myReservations,
      myReservationsLoading,
      refreshMyReservations,
      createMyReservation,
      cancelMyReservation,
      adminMetrics,
      adminMetricsLoading,
      refreshAdminMetrics,
      adminRooms,
      adminRoomsLoading,
      refreshAdminRooms,
      guests,
      guestsLoading,
      refreshAdminGuests,
      reservations,
      reservationsLoading,
      refreshAdminReservations,
      bookingDraft,
      setBookingDraft,
      clearDraft,
      refreshMe,
      login,
      register,
      logout,
      saveGuest,
      deleteGuest,
      saveRoom,
      deleteRoom,
      saveReservation,
      cancelReservation,
    ],
  )

  return <HotelContext.Provider value={value}>{children}</HotelContext.Provider>
}
