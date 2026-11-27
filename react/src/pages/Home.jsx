import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Calendar,
  Car,
  Check,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Eye,
  PawPrint,
  Users,
  Waves,
  Wifi,
  X,
} from 'lucide-react'
import { RoomCardSkeleton } from '../components/Skeletons'
import { useHotel } from '../context/useHotel'
import {
  addDaysUtc,
  money,
  nightsBetween,
  services,
  slides,
  testimonials,
  todayUtc,
} from '../data'
import {
  buildAdminReservationPrefillUrl,
  validateBookingSelection,
} from '../utils/booking'

const serviceIcons = {
  wifi: Wifi,
  breakfast: Coffee,
  pool: Waves,
  pet: PawPrint,
  parking: Car,
}

const roomPhotos = ['/img/isidro2.jpg', '/img/isidro1.jpg', '/img/isidro3.jpg']

function isoDate(year, monthIndex, day) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export default function Home() {
  const {
    rooms,
    roomsLoading,
    authenticated,
    isAdmin,
    bookingDraft,
    setBookingDraft,
    clearDraft,
    createMyReservation,
    refreshPublicRooms,
  } = useHotel()
  const location = useLocation()
  const navigate = useNavigate()

  const [slide, setSlide] = useState(0)
  const [paused, setPaused] = useState(false)
  const [selectedRoom, setSelectedRoom] = useState(null)
  const [entry, setEntry] = useState('')
  const [exit, setExit] = useState('')
  const [observations, setObservations] = useState('')
  const [modalError, setModalError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const today = todayUtc()
  const [calendarDate, setCalendarDate] = useState(() => {
    const [y, m] = today.split('-').map(Number)
    return new Date(y, m - 1, 1)
  })

  useEffect(() => {
    if (paused) return undefined
    const timer = setInterval(() => setSlide((value) => (value + 1) % slides.length), 5000)
    return () => clearInterval(timer)
  }, [paused])

  useEffect(() => {
    if (!location.hash) return undefined
    const id = location.hash.replace('#', '')
    const timer = setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
    }, 60)
    return () => clearTimeout(timer)
  }, [location])

  useEffect(() => {
    if (!selectedRoom) return undefined
    function onKey(event) {
      if (event.key === 'Escape') setSelectedRoom(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [selectedRoom])

  const availableRoomsCount = useMemo(
    () => rooms.filter((r) => Boolean(r.available)).length,
    [rooms],
  )

  const calendarDays = useMemo(() => {
    const prefix = Array(calendarDate.getDay()).fill(null)
    const amount = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 0).getDate()
    return [...prefix, ...Array.from({ length: amount }, (_, index) => index + 1)]
  }, [calendarDate])

  const monthLabel = new Intl.DateTimeFormat('es-PE', {
    month: 'long',
    year: 'numeric',
  }).format(calendarDate)

  const occupiedDaysForRoom = useMemo(() => {
    if (!selectedRoom) return new Set()
    const set = new Set()
    const ranges = Array.isArray(selectedRoom.bookedRanges) ? selectedRoom.bookedRanges : []
    ranges.forEach((range) => {
      if (!range.entry || !range.exit) return
      let cursor = range.entry
      let guard = 0
      while (cursor < range.exit && guard < 366) {
        set.add(cursor)
        cursor = addDaysUtc(cursor, 1)
        guard += 1
      }
    })
    return set
  }, [selectedRoom])

  const nights = nightsBetween(entry, exit)
  const estimatedTotal = selectedRoom ? nights * Number(selectedRoom.price || 0) : 0
  const validationError = useMemo(() => {
    if (!selectedRoom) return ''
    return validateBookingSelection({ room: selectedRoom, entry, exit, today })
  }, [selectedRoom, entry, exit, today])

  useEffect(() => {
    if (!selectedRoom || !entry || !exit) return
    if (validationError) return
    setBookingDraft({
      roomId: selectedRoom.id,
      roomNumber: selectedRoom.number,
      roomType: selectedRoom.type,
      price: selectedRoom.price,
      entry,
      exit,
      observations,
    })
  }, [selectedRoom, entry, exit, observations, validationError, setBookingDraft])

  function openRoomModal(room) {
    setSelectedRoom(room)
    setModalError('')
    setSubmitted(false)
    if (bookingDraft && Number(bookingDraft.roomId) === Number(room.id)) {
      setEntry(bookingDraft.entry || '')
      setExit(bookingDraft.exit || '')
      setObservations(bookingDraft.observations || '')
      if (bookingDraft.entry && /^\d{4}-\d{2}-\d{2}$/.test(bookingDraft.entry)) {
        const [y, m] = bookingDraft.entry.split('-').map(Number)
        setCalendarDate(new Date(y, m - 1, 1))
      }
    } else {
      setEntry('')
      setExit('')
      setObservations('')
      const [y, m] = today.split('-').map(Number)
      setCalendarDate(new Date(y, m - 1, 1))
    }
  }

  function handleCalendarSelect(iso) {
    setModalError('')
    setEntry(iso)
    if (!exit || exit <= iso) {
      setExit(addDaysUtc(iso, 1))
    }
  }

  function getDayInfo(day) {
    if (!day) return { disabled: true, iso: '', cls: '' }
    const y = calendarDate.getFullYear()
    const m = calendarDate.getMonth()
    const iso = isoDate(y, m, day)
    if (iso < today) {
      return {
        disabled: true,
        iso,
        cls: 'bg-[var(--surface-canvas)] text-[var(--ink-muted)] cursor-default',
      }
    }
    if (occupiedDaysForRoom.has(iso)) {
      return {
        disabled: true,
        iso,
        cls: 'badge-danger line-through cursor-not-allowed',
      }
    }
    if (entry && exit && iso >= entry && iso < exit) {
      return {
        disabled: false,
        iso,
        cls: 'bg-[#0071e3] text-white font-semibold cursor-pointer',
      }
    }
    if (entry === iso) {
      return {
        disabled: false,
        iso,
        cls: 'bg-[#0071e3] text-white font-semibold cursor-pointer',
      }
    }
    return {
      disabled: false,
      iso,
      cls: 'bg-blue-50 text-[#0071e3] dark:bg-blue-500/15 dark:text-[#7cc0ff] hover:bg-[#0071e3] hover:text-white cursor-pointer transition-colors duration-150',
    }
  }

  async function handleConfirmBooking(event) {
    event.preventDefault()
    setSubmitted(true)
    setModalError('')
    if (!selectedRoom || submitting) return

    const error = validateBookingSelection({ room: selectedRoom, entry, exit, today })
    if (error) {
      setModalError(error)
      return
    }

    const draft = {
      roomId: selectedRoom.id,
      roomNumber: selectedRoom.number,
      roomType: selectedRoom.type,
      price: selectedRoom.price,
      entry,
      exit,
      observations: observations.trim(),
    }
    setBookingDraft(draft)

    if (!authenticated) {
      setSelectedRoom(null)
      navigate('/ingresar?next=confirm-booking')
      return
    }

    if (isAdmin) {
      const targetUrl = buildAdminReservationPrefillUrl(draft)
      clearDraft()
      setSelectedRoom(null)
      navigate(targetUrl)
      return
    }

    setSubmitting(true)
    try {
      const res = await createMyReservation({
        roomId: draft.roomId,
        entry: draft.entry,
        exit: draft.exit,
        observations: draft.observations,
      })
      clearDraft()
      setSelectedRoom(null)
      navigate('/mis-reservas', {
        state: {
          notice: `Reserva #${res?.reservation?.id ?? ''} confirmada correctamente.`.replace(
            'Reserva # ',
            'Reserva ',
          ),
        },
      })
    } catch (err) {
      setModalError(err.message || 'No se pudo completar la reserva.')
      refreshPublicRooms().catch(() => {})
    } finally {
      setSubmitting(false)
    }
  }

  function scrollToRooms(event) {
    event.preventDefault()
    document.getElementById('habitaciones')?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <>
      {/* Apple Liquid Glass Centered Product Hero */}
      <section className="hero-ambient pt-12 pb-12 sm:pt-20 sm:pb-16">
        <div className="container-hotel text-center">
          <h1 className="mx-auto max-w-4xl text-4xl font-semibold leading-[1.05] text-[var(--ink-primary)] sm:text-6xl lg:text-[68px]">
            Hotel El Descanso Eterno.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-[var(--ink-secondary)] sm:text-[21px]">
            Descanso sereno en San Isidro. Reservas sin fricción, habitaciones diseñadas para el silencio y verdadera hospitalidad pet-friendly.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <a
              href="#habitaciones"
              onClick={scrollToRooms}
              className="btn btn-primary px-7 py-3 text-[15px]"
            >
              <span>Explorar habitaciones</span>
            </a>
            <Link to="/nosotros" className="btn btn-blue-outline px-7 py-3 text-[15px]">
              <span>Sobre nosotros</span>
            </Link>
          </div>

          {/* Cinematic Rounded Stage */}
          <div
            className="relative mt-12 overflow-hidden rounded-[28px] bg-[#1d1d1f] text-left shadow-[0_28px_64px_-20px_rgba(15,23,42,0.28)]"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
          >
            <img
              key={slides[slide].src}
              src={slides[slide].src}
              alt={slides[slide].title}
              className="carousel-image h-72 w-full object-cover sm:h-[440px] lg:h-[540px]"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
            <div className="absolute bottom-12 left-6 right-16 text-white sm:left-10">
              <h2 className="text-2xl font-semibold tracking-tight sm:text-4xl">{slides[slide].title}</h2>
              <p className="mt-1.5 max-w-xl text-sm text-white/85 sm:text-base">{slides[slide].caption}</p>
            </div>
            <button
              type="button"
              className="btn-icon glass-pill-dark absolute left-4 top-1/2 -translate-y-1/2 p-2.5"
              aria-label="Imagen anterior"
              onClick={() => setSlide((value) => (value - 1 + slides.length) % slides.length)}
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              className="btn-icon glass-pill-dark absolute right-4 top-1/2 -translate-y-1/2 p-2.5"
              aria-label="Imagen siguiente"
              onClick={() => setSlide((value) => (value + 1) % slides.length)}
            >
              <ChevronRight className="h-5 w-5" />
            </button>
            <div className="glass-pill-dark absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full px-3 py-1.5">
              {slides.map((item, index) => (
                <button
                  key={item.title}
                  type="button"
                  className={`h-1.5 cursor-pointer rounded-full transition-[width,background-color] duration-200 ${
                    index === slide ? 'w-7 bg-white' : 'w-1.5 bg-white/55 hover:bg-white/85'
                  }`}
                  aria-label={`Ir a imagen ${index + 1}`}
                  onClick={() => setSlide(index)}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Rooms Lineup */}
      <section id="habitaciones" className="surface-canvas scroll-mt-16 py-20">
        <div className="container-hotel">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-3xl font-semibold text-[var(--ink-primary)] sm:text-[42px]">
                Explora las habitaciones.
              </h2>
              <p className="mt-2 text-base text-[var(--ink-secondary)]">
                Espacios diseñados para trabajar, descansar y viajar con tu mascota.
              </p>
            </div>
            {!roomsLoading && (
              <span className="badge badge-neutral tabular shadow-xs">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                {availableRoomsCount} de {rooms.length} disponibles
              </span>
            )}
          </div>

          {roomsLoading ? (
            <RoomCardSkeleton count={3} />
          ) : rooms.length === 0 ? (
            <div className="card p-10 text-center text-sm text-[var(--ink-secondary)]">
              No hay habitaciones disponibles en este momento.
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {rooms.map((room, index) => {
                const isMaintenance = room.status === 'Mantenimiento'
                const dotClass =
                  room.status === 'Disponible'
                    ? 'bg-emerald-500'
                    : isMaintenance
                      ? 'bg-red-500'
                      : 'bg-amber-400'
                return (
                  <article key={room.id} className="card-interactive stagger-item group flex flex-col overflow-hidden">
                    <div className="relative h-56 overflow-hidden bg-[var(--surface-subtle)]">
                      <img
                        src={room.image || roomPhotos[index % roomPhotos.length]}
                        alt={`Habitación ${room.number} ${room.type}`}
                        className="room-photo h-full w-full object-cover"
                      />
                      <span
                        className={`badge absolute right-4 top-4 ${
                          room.status === 'Disponible'
                            ? 'glass-badge-light'
                            : 'glass-pill-dark text-white'
                        }`}
                      >
                        <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                        {room.status}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col p-6">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
                          Habitación {room.number}
                        </h3>
                        <span className="text-xs font-medium text-[var(--ink-secondary)]">{room.type}</span>
                      </div>
                      <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
                        {room.description}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {(room.amenities || []).map((amenity) => (
                          <span
                            key={amenity}
                            className="rounded-full bg-[var(--surface-canvas)] px-3 py-1 text-xs font-medium text-[var(--ink-primary)]"
                          >
                            {amenity}
                          </span>
                        ))}
                      </div>
                      <p className="tabular mt-auto pt-6 text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
                        {money(room.price)}{' '}
                        <span className="text-xs font-normal text-[var(--ink-secondary)]">/ noche</span>
                      </p>
                    </div>

                    <footer className="flex items-center gap-2.5 px-6 pb-6">
                      {isMaintenance ? (
                        <button type="button" disabled className="btn btn-secondary flex-1">
                          En mantenimiento
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary flex-1"
                          onClick={() => openRoomModal(room)}
                        >
                          Reservar
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-secondary px-4"
                        aria-label={`Ver detalle de habitación ${room.number}`}
                        onClick={() => openRoomModal(room)}
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    </footer>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </section>

      {/* Services Bento */}
      <section className="surface-pure py-20">
        <div className="container-hotel">
          <h2 className="text-3xl font-semibold text-[var(--ink-primary)] sm:text-[42px]">
            Pensado en cada detalle.
          </h2>
          <p className="mt-2 max-w-xl text-base text-[var(--ink-secondary)]">
            Servicios y comodidades esenciales incluidas en todas las estadías sin cargos sorpresa.
          </p>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {services.map((service) => {
              const Icon = serviceIcons[service.key] || Wifi
              return (
                <article key={service.key} className="card-canvas stagger-item p-6">
                  <Icon className="h-6 w-6 text-[var(--accent-blue)]" strokeWidth={1.7} />
                  <h3 className="mt-4 text-base font-semibold tracking-tight text-[var(--ink-primary)]">
                    {service.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
                    {service.text}
                  </p>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="surface-canvas py-20">
        <div className="container-hotel">
          <h2 className="text-3xl font-semibold text-[var(--ink-primary)] sm:text-[40px]">
            Lo que dicen nuestros huéspedes.
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {testimonials.map((t) => (
              <article key={t.name} className="card p-7">
                <p className="text-[15px] leading-relaxed text-[var(--ink-primary)]">“{t.quote}”</p>
                <div className="mt-6 flex items-center gap-3 border-t border-[var(--border-subtle)] pt-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--ink-primary)] text-xs font-semibold text-[var(--surface-pure)]">
                    {t.initials}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--ink-primary)]">{t.name}</h3>
                    <p className="text-xs text-[var(--ink-secondary)]">{t.role}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Room Detail & Booking Modal */}
      {selectedRoom && (
        <div className="modal-backdrop" onClick={() => setSelectedRoom(null)} role="presentation">
          <section
            className="modal-panel max-w-2xl"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="room-title"
          >
            <header className="modal-header">
              <h2 id="room-title" className="text-lg font-semibold text-[var(--ink-primary)]">
                Habitación {selectedRoom.number} — {selectedRoom.type}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedRoom(null)}
                className="btn-icon btn-icon-neutral p-1.5"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <form onSubmit={handleConfirmBooking}>
              <div className="max-h-[75vh] overflow-y-auto p-6">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-2xl bg-[var(--surface-canvas)] p-3.5">
                    <small className="text-xs text-[var(--ink-secondary)]">Categoría</small>
                    <strong className="mt-0.5 block text-sm font-semibold text-[var(--ink-primary)]">
                      {selectedRoom.type}
                    </strong>
                  </div>
                  <div className="rounded-2xl bg-[var(--surface-canvas)] p-3.5">
                    <small className="text-xs text-[var(--ink-secondary)]">Capacidad</small>
                    <strong className="tabular mt-0.5 flex items-center justify-center gap-1 text-sm font-semibold text-[var(--ink-primary)]">
                      <Users className="h-3.5 w-3.5 text-[var(--accent-blue)]" />
                      <span>{selectedRoom.capacity || 2} pers.</span>
                    </strong>
                  </div>
                  <div className="rounded-2xl bg-[var(--surface-canvas)] p-3.5">
                    <small className="text-xs text-[var(--ink-secondary)]">Tarifa por noche</small>
                    <strong className="tabular mt-0.5 block text-sm font-semibold text-[var(--accent-blue)]">
                      {money(selectedRoom.price)}
                    </strong>
                  </div>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-[var(--ink-secondary)]">
                  {selectedRoom.description}
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  {(selectedRoom.amenities || []).map((item) => (
                    <span
                      key={item}
                      className="badge bg-[var(--surface-canvas)] text-[var(--ink-primary)]"
                    >
                      <Check className="h-3.5 w-3.5 text-[var(--accent-blue)]" />
                      {item}
                    </span>
                  ))}
                </div>

                <div className="my-5 border-t border-[var(--border-subtle)]" />

                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
                    <Calendar className="h-4 w-4 text-[var(--accent-blue)]" />
                    <span>Disponibilidad y fechas</span>
                  </h3>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className="btn-icon btn-icon-neutral p-1.5"
                      aria-label="Mes anterior"
                      onClick={() =>
                        setCalendarDate((value) => new Date(value.getFullYear(), value.getMonth() - 1, 1))
                      }
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="inline-block min-w-32 text-center text-xs font-semibold capitalize text-[var(--ink-primary)]">
                      {monthLabel}
                    </span>
                    <button
                      type="button"
                      className="btn-icon btn-icon-neutral p-1.5"
                      aria-label="Mes siguiente"
                      onClick={() =>
                        setCalendarDate((value) => new Date(value.getFullYear(), value.getMonth() + 1, 1))
                      }
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs font-medium text-[var(--ink-secondary)]">
                  {['D', 'L', 'M', 'M', 'J', 'V', 'S'].map((dayName, index) => (
                    <span key={`${dayName}-${index}`}>{dayName}</span>
                  ))}
                </div>
                <div className="mt-1 grid grid-cols-7 gap-1">
                  {calendarDays.map((day, index) => {
                    const info = getDayInfo(day)
                    return day ? (
                      <button
                        key={`${day}-${index}`}
                        type="button"
                        disabled={info.disabled}
                        onClick={() => handleCalendarSelect(info.iso)}
                        className={`tabular flex aspect-square items-center justify-center rounded-full text-xs font-medium ${info.cls}`}
                      >
                        {day}
                      </button>
                    ) : (
                      <div key={`empty-${index}`} className="aspect-square" />
                    )
                  })}
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="booking-entry">
                      Fecha de entrada *
                    </label>
                    <input
                      id="booking-entry"
                      type="date"
                      className="field tabular"
                      min={today}
                      value={entry}
                      onChange={(event) => {
                        const nextEntry = event.target.value
                        setEntry(nextEntry)
                        setModalError('')
                        if (nextEntry && (!exit || exit <= nextEntry)) {
                          setExit(addDaysUtc(nextEntry, 1))
                        }
                      }}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="booking-exit">
                      Fecha de salida *
                    </label>
                    <input
                      id="booking-exit"
                      type="date"
                      className="field tabular"
                      min={addDaysUtc(entry || today, 1)}
                      value={exit}
                      onChange={(event) => {
                        setExit(event.target.value)
                        setModalError('')
                      }}
                    />
                  </div>
                </div>

                <div className="mt-3">
                  <label className="label" htmlFor="booking-observations">
                    Observaciones (opcional)
                  </label>
                  <textarea
                    id="booking-observations"
                    rows="2"
                    className="field"
                    value={observations}
                    onChange={(event) => setObservations(event.target.value)}
                    placeholder="Ej: llegada tardía, cama adicional, viaja con mascota..."
                  />
                </div>

                {nights > 0 && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--surface-canvas)] px-4 py-3 text-sm">
                    <span className="tabular text-[var(--ink-secondary)]">
                      {nights} {nights === 1 ? 'noche' : 'noches'}
                    </span>
                    <span className="tabular font-semibold text-[var(--accent-blue)]">
                      Total estimado: {money(estimatedTotal)}
                    </span>
                  </div>
                )}

                {(modalError || ((entry || exit || submitted) && validationError)) && (
                  <div
                    className="toast-banner toast-error mt-4 mb-0"
                    role="alert"
                    data-testid="booking-error"
                  >
                    <span className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>{modalError || validationError}</span>
                    </span>
                  </div>
                )}
              </div>

              <footer className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSelectedRoom(null)}
                >
                  Cerrar
                </button>
                {selectedRoom.status === 'Mantenimiento' ? (
                  <button type="button" disabled className="btn btn-secondary">
                    En mantenimiento
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={submitting || Boolean(entry && exit && validationError)}
                  >
                    {submitting ? 'Confirmando...' : 'Confirmar reserva'}
                  </button>
                )}
              </footer>
            </form>
          </section>
        </div>
      )}
    </>
  )
}
