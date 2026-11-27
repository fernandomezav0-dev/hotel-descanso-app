import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  ArrowUpRight,
  Calendar,
  Car,
  Check,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Eye,
  PawPrint,
  Waves,
  Wifi,
  X,
} from 'lucide-react'
import { money, services, slides, testimonials } from '../data'
import { useHotel } from '../context/useHotel'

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
  const { rooms, guests, reservations } = useHotel()
  const location = useLocation()
  const [slide, setSlide] = useState(0)
  const [paused, setPaused] = useState(false)
  const [selectedRoom, setSelectedRoom] = useState(null)
  const [selectedEntry, setSelectedEntry] = useState('')
  const [calendarDate, setCalendarDate] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  )
  const [today] = useState(() => {
    const value = new Date()
    value.setHours(0, 0, 0, 0)
    return value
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

  const calendarDays = useMemo(() => {
    const prefix = Array(calendarDate.getDay()).fill(null)
    const amount = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 0).getDate()
    return [...prefix, ...Array.from({ length: amount }, (_, index) => index + 1)]
  }, [calendarDate])

  const monthLabel = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' }).format(calendarDate)

  const metrics = useMemo(() => {
    const activeReservations = reservations.filter((r) => r.status !== 'Anulada').length
    const availableRooms = rooms.filter((r) => r.available).length
    const confirmedRevenue = reservations
      .filter((r) => r.status === 'Confirmada')
      .reduce((acc, r) => acc + Number(r.total || 0), 0)
    return {
      activeReservations,
      availableRooms,
      totalGuests: guests.length,
      confirmedRevenue,
    }
  }, [reservations, rooms, guests])

  const occupiedDaysForRoom = useMemo(() => {
    if (!selectedRoom) return new Set()
    const set = new Set()
    reservations
      .filter((r) => r.room === selectedRoom.number && r.status !== 'Anulada')
      .forEach((r) => {
        const start = new Date(`${r.entry}T00:00:00`)
        const end = new Date(`${r.exit}T00:00:00`)
        for (let d = new Date(start); d < end; d.setDate(d.getDate() + 1)) {
          set.add(isoDate(d.getFullYear(), d.getMonth(), d.getDate()))
        }
      })
    return set
  }, [selectedRoom, reservations])

  function getDayInfo(day) {
    if (!day) return { disabled: true, iso: '', cls: '' }
    const y = calendarDate.getFullYear()
    const m = calendarDate.getMonth()
    const date = new Date(y, m, day)
    const iso = isoDate(y, m, day)
    if (date < today) return { disabled: true, iso, cls: 'bg-[#f5f5f7] text-[#a1a1a6] cursor-default' }
    if (occupiedDaysForRoom.has(iso)) {
      return { disabled: true, iso, cls: 'bg-red-50 text-[#d70015] line-through cursor-not-allowed' }
    }
    if (selectedEntry === iso) {
      return { disabled: false, iso, cls: 'bg-[#0071e3] text-white font-semibold' }
    }
    return {
      disabled: false,
      iso,
      cls: 'bg-[#eef6ff] text-[#0071e3] hover:bg-[#0071e3] hover:text-white cursor-pointer transition-colors duration-150',
    }
  }

  function roomReserveUrl(roomId, entryDate = '') {
    const params = new URLSearchParams({ new: '1', roomId: String(roomId) })
    if (entryDate) params.set('entry', entryDate)
    return `/reservas?${params.toString()}`
  }

  return (
    <>
      {/* Apple Liquid Glass Centered Product Hero */}
      <section className="hero-ambient pt-12 pb-12 sm:pt-20 sm:pb-16">
        <div className="container-hotel text-center">
          <h1 className="mx-auto max-w-4xl text-4xl font-semibold leading-[1.05] text-[#1d1d1f] sm:text-6xl lg:text-[68px]">
            Hotel El Descanso Eterno.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-[#6e6e73] sm:text-[21px]">
            Descanso sereno en San Isidro. Reservas sin fricción, habitaciones diseñadas para el silencio y verdadera hospitalidad pet-friendly.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <Link to="/reservas?new=1" className="btn btn-primary px-7 py-3 text-[15px]">
              <span>Nueva Reserva</span>
            </Link>
            <Link to="/reservas" className="btn btn-blue-outline px-7 py-3 text-[15px]">
              <span>Ver Reservas</span>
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

          {/* Live Telemetry Ribbon */}
          <div className="mt-8 grid grid-cols-2 divide-y divide-black/8 overflow-hidden rounded-[22px] border border-black/8 bg-[#f5f5f7] text-left sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <Link to="/reservas" className="group p-5 transition-colors duration-150 hover:bg-white">
              <div className="flex items-center justify-between">
                <strong className="tabular text-3xl font-semibold tracking-tight text-[#1d1d1f]">
                  {metrics.activeReservations}
                </strong>
                <ArrowUpRight className="h-4 w-4 text-[#86868b] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0071e3]" />
              </div>
              <span className="mt-1 block text-xs font-medium text-[#6e6e73]">Reservas activas</span>
            </Link>
            <a
              href="#habitaciones"
              onClick={(e) => {
                e.preventDefault()
                document.getElementById('habitaciones')?.scrollIntoView({ behavior: 'smooth' })
              }}
              className="group p-5 transition-colors duration-150 hover:bg-white"
            >
              <div className="flex items-center justify-between">
                <strong className="tabular text-3xl font-semibold tracking-tight text-[#1d1d1f]">
                  {metrics.availableRooms}
                </strong>
                <ArrowUpRight className="h-4 w-4 text-[#86868b] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0071e3]" />
              </div>
              <span className="mt-1 block text-xs font-medium text-[#6e6e73]">Habitaciones libres</span>
            </a>
            <Link to="/huespedes" className="group p-5 transition-colors duration-150 hover:bg-white">
              <div className="flex items-center justify-between">
                <strong className="tabular text-3xl font-semibold tracking-tight text-[#1d1d1f]">
                  {metrics.totalGuests}
                </strong>
                <ArrowUpRight className="h-4 w-4 text-[#86868b] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0071e3]" />
              </div>
              <span className="mt-1 block text-xs font-medium text-[#6e6e73]">Huéspedes registrados</span>
            </Link>
            <Link
              to="/reservas?status=Confirmada"
              className="group p-5 transition-colors duration-150 hover:bg-white"
            >
              <div className="flex items-center justify-between">
                <strong className="tabular text-2xl font-semibold tracking-tight text-[#0071e3] sm:text-3xl">
                  {money(metrics.confirmedRevenue)}
                </strong>
                <ArrowUpRight className="h-4 w-4 text-[#0071e3]/60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#0071e3]" />
              </div>
              <span className="mt-1 block text-xs font-medium text-[#6e6e73]">Ingresos confirmados</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Rooms Lineup on Apple #F5F5F7 Canvas */}
      <section id="habitaciones" className="scroll-mt-16 bg-[#f5f5f7] py-20">
        <div className="container-hotel">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-3xl font-semibold text-[#1d1d1f] sm:text-[42px]">
                Explora las habitaciones.
              </h2>
              <p className="mt-2 text-base text-[#6e6e73]">
                Espacios diseñados para trabajar, descansar y viajar con tu mascota.
              </p>
            </div>
            <span className="badge tabular bg-white text-[#1d1d1f] shadow-xs">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              {metrics.availableRooms} de {rooms.length} disponibles
            </span>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {rooms.map((room, index) => (
              <article key={room.id} className="card-interactive stagger-item group flex flex-col overflow-hidden">
                <div className="relative h-56 overflow-hidden bg-[#e8e8ed]">
                  <img
                    src={roomPhotos[index % roomPhotos.length]}
                    alt={`Habitación ${room.number} ${room.type}`}
                    className="room-photo h-full w-full object-cover"
                  />
                  <span
                    className={`badge absolute right-4 top-4 ${
                      room.available
                        ? 'glass-badge-light text-[#1d1d1f]'
                        : 'glass-pill-dark text-white'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        room.available ? 'bg-emerald-500' : 'bg-amber-400'
                      }`}
                    />
                    {room.status}
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-6">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-xl font-semibold tracking-tight text-[#1d1d1f]">
                      Habitación {room.number}
                    </h3>
                    <span className="text-xs font-medium text-[#6e6e73]">{room.type}</span>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#6e6e73]">{room.description}</p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {room.amenities.map((amenity) => (
                      <span
                        key={amenity}
                        className="rounded-full bg-[#f5f5f7] px-3 py-1 text-xs font-medium text-[#1d1d1f]"
                      >
                        {amenity}
                      </span>
                    ))}
                  </div>
                  <p className="tabular mt-auto pt-6 text-2xl font-semibold tracking-tight text-[#1d1d1f]">
                    {money(room.price)}{' '}
                    <span className="text-xs font-normal text-[#6e6e73]">/ noche</span>
                  </p>
                </div>

                <footer className="flex items-center gap-2.5 px-6 pb-6">
                  {room.available ? (
                    <Link to={roomReserveUrl(room.id)} className="btn btn-primary flex-1">
                      Reservar
                    </Link>
                  ) : (
                    <button type="button" disabled className="btn btn-secondary flex-1">
                      No disponible
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary px-4"
                    aria-label={`Ver detalle de habitación ${room.number}`}
                    onClick={() => {
                      setSelectedRoom(room)
                      setSelectedEntry('')
                      setCalendarDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
                    }}
                  >
                    <Eye className="h-4 w-4" />
                  </button>
                </footer>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Services Bento */}
      <section className="bg-white py-20">
        <div className="container-hotel">
          <h2 className="text-3xl font-semibold text-[#1d1d1f] sm:text-[42px]">
            Pensado en cada detalle.
          </h2>
          <p className="mt-2 max-w-xl text-base text-[#6e6e73]">
            Comodidades esenciales incluidas en todas las estadías sin cargos sorpresa.
          </p>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {services.map((service) => {
              const Icon = serviceIcons[service.key] || Wifi
              return (
                <article key={service.key} className="card-canvas stagger-item p-6">
                  <Icon className="h-6 w-6 text-[#0071e3]" strokeWidth={1.7} />
                  <h3 className="mt-4 text-base font-semibold tracking-tight text-[#1d1d1f]">
                    {service.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#6e6e73]">{service.text}</p>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="bg-[#f5f5f7] py-20">
        <div className="container-hotel">
          <h2 className="text-3xl font-semibold text-[#1d1d1f] sm:text-[40px]">
            Lo que dicen nuestros huéspedes.
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {testimonials.map((t) => (
              <article key={t.name} className="card p-7">
                <p className="text-[15px] leading-relaxed text-[#1d1d1f]">“{t.quote}”</p>
                <div className="mt-6 flex items-center gap-3 border-t border-black/6 pt-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1d1d1f] text-xs font-semibold text-white">
                    {t.initials}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-[#1d1d1f]">{t.name}</h3>
                    <p className="text-xs text-[#6e6e73]">{t.role}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {selectedRoom && (
        <div className="modal-backdrop" onClick={() => setSelectedRoom(null)} role="presentation">
          <section
            className="modal-panel"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="room-title"
          >
            <header className="flex items-center justify-between border-b border-black/8 px-6 py-4">
              <h2 id="room-title" className="text-lg font-semibold text-[#1d1d1f]">
                Habitación {selectedRoom.number} — {selectedRoom.type}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedRoom(null)}
                className="rounded-full bg-[#f5f5f7] p-1.5 text-[#6e6e73] hover:bg-[#e8e8ed] hover:text-[#1d1d1f]"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="p-6">
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-2xl bg-[#f5f5f7] p-3.5">
                  <small className="text-xs text-[#6e6e73]">Categoría</small>
                  <strong className="mt-0.5 block text-sm font-semibold text-[#1d1d1f]">
                    {selectedRoom.type}
                  </strong>
                </div>
                <div className="rounded-2xl bg-[#f5f5f7] p-3.5">
                  <small className="text-xs text-[#6e6e73]">Tarifa por noche</small>
                  <strong className="tabular mt-0.5 block text-sm font-semibold text-[#0071e3]">
                    {money(selectedRoom.price)}
                  </strong>
                </div>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-[#6e6e73]">{selectedRoom.description}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {selectedRoom.amenities.map((item) => (
                  <span key={item} className="badge bg-[#f5f5f7] text-[#1d1d1f]">
                    <Check className="h-3.5 w-3.5 text-[#0071e3]" />
                    {item}
                  </span>
                ))}
              </div>
              <div className="my-5 border-t border-black/8" />
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-[#1d1d1f]">
                  <Calendar className="h-4 w-4 text-[#0071e3]" />
                  <span>Elige fecha de entrada</span>
                </h3>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="btn-icon border-black/10 bg-[#f5f5f7] p-1.5 text-[#1d1d1f]"
                    aria-label="Mes anterior"
                    onClick={() =>
                      setCalendarDate((value) => new Date(value.getFullYear(), value.getMonth() - 1, 1))
                    }
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="inline-block min-w-32 text-center text-xs font-semibold capitalize text-[#1d1d1f]">
                    {monthLabel}
                  </span>
                  <button
                    type="button"
                    className="btn-icon border-black/10 bg-[#f5f5f7] p-1.5 text-[#1d1d1f]"
                    aria-label="Mes siguiente"
                    onClick={() =>
                      setCalendarDate((value) => new Date(value.getFullYear(), value.getMonth() + 1, 1))
                    }
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs font-medium text-[#6e6e73]">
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
                      onClick={() => setSelectedEntry(info.iso)}
                      className={`tabular flex aspect-square items-center justify-center rounded-full text-xs font-medium ${info.cls}`}
                    >
                      {day}
                    </button>
                  ) : (
                    <div key={`empty-${index}`} className="aspect-square" />
                  )
                })}
              </div>
              {selectedEntry && (
                <p className="mt-3 text-xs font-medium text-[#0071e3]">
                  Fecha seleccionada: <strong className="tabular">{selectedEntry}</strong>
                </p>
              )}
            </div>
            <footer className="flex justify-end gap-2 border-t border-black/8 bg-[#f5f5f7]/70 px-6 py-4">
              <button type="button" className="btn btn-secondary" onClick={() => setSelectedRoom(null)}>
                Cerrar
              </button>
              {selectedRoom.available ? (
                <Link to={roomReserveUrl(selectedRoom.id, selectedEntry)} className="btn btn-primary">
                  Ir a reservar
                </Link>
              ) : (
                <button type="button" disabled className="btn btn-secondary">
                  No disponible
                </button>
              )}
            </footer>
          </section>
        </div>
      )}
    </>
  )
}
