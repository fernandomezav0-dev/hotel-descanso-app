export const services = [
  { key: 'wifi', title: 'WiFi de alta velocidad', text: 'Fibra óptica estable en habitaciones y áreas de trabajo.' },
  { key: 'breakfast', title: 'Desayuno buffet', text: 'Productos frescos peruanos cada mañana desde las 6:30.' },
  { key: 'pool', title: 'Piscina temperada', text: 'Zona de descanso abierta durante todo el año.' },
  { key: 'pet', title: 'Pet-friendly real', text: 'Camas, platos y espacios pensados para tu mascota.' },
  { key: 'parking', title: 'Estacionamiento', text: 'Cochera privada vigilada y gratuita para huéspedes.' },
]

export const slides = [
  {
    src: '/img/isidro1.jpg',
    title: 'San Isidro al atardecer',
    caption: 'Hospitalidad tranquila en el corazón financiero y residencial de Lima.',
  },
  {
    src: '/img/isidro2.jpg',
    title: 'Habitaciones luminosas',
    caption: 'Descanso silencioso, desayuno incluido y atención personalizada.',
  },
  {
    src: '/img/isidro3.jpg',
    title: 'Espacios para viajar con tu mascota',
    caption: 'Suites pet-friendly equipadas para compartir cada estadía.',
  },
]

export const testimonials = [
  {
    initials: 'MG',
    name: 'María Gutiérrez',
    role: 'Estancia Pet-friendly',
    quote: 'Excelente atención y la habitación estaba impecable. Poder hospedarme con mi perro sin complicaciones fue lo mejor.',
  },
  {
    initials: 'JR',
    name: 'Jorge Ramírez',
    role: 'Viaje de negocios',
    quote: 'El check-in y la reserva fueron rapidísimos, el WiFi impecable y el desayuno buffet superó mis expectativas.',
  },
  {
    initials: 'LT',
    name: 'Lucía Torres',
    role: 'Fin de semana',
    quote: 'Un hotel sereno, limpio y con una ubicación inmejorable en San Isidro.',
  },
]

export const RESERVATION_STATUSES = ['Pendiente', 'Confirmada', 'En curso', 'Completada', 'Anulada']
export const ROOM_TYPES = ['Simple', 'Doble', 'Suite', 'Pet-friendly']
export const ROOM_STATUSES = ['Disponible', 'Ocupada', 'Mantenimiento']
export const GUEST_STATUSES = ['Activo', 'Hospedado']

export function guestLabel(guest) {
  if (!guest) return ''
  return `${guest.name || ''} ${guest.paternal || ''}`.trim()
}

export function formatDate(value) {
  if (!value) return ''
  const [year, month, day] = String(value).slice(0, 10).split('-')
  if (!year || !month || !day) return String(value)
  return `${day}/${month}/${year}`
}

export function money(value) {
  return `S/ ${Number(value || 0).toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function todayUtc() {
  return new Date().toISOString().slice(0, 10)
}

export function addDaysUtc(iso, days) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ''
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + Number(days || 0)))
  return date.toISOString().slice(0, 10)
}

export function nightsBetween(entry, exit) {
  if (!entry || !exit) return 0
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry) || !/^\d{4}-\d{2}-\d{2}$/.test(exit)) return 0
  const start = Date.parse(`${entry}T00:00:00Z`)
  const end = Date.parse(`${exit}T00:00:00Z`)
  if (Number.isNaN(start) || Number.isNaN(end)) return 0
  return Math.max(0, Math.round((end - start) / 86400000))
}

export function rangesOverlap(startA, endA, startB, endB) {
  return Boolean(startA && endA && startB && endB && startA < endB && startB < endA)
}

export function reservationStatusBadgeClass(status) {
  switch (status) {
    case 'Confirmada':
      return 'badge-success'
    case 'En curso':
      return 'badge-info'
    case 'Completada':
      return 'badge-neutral'
    case 'Anulada':
      return 'badge-danger'
    default:
      return 'badge-warning'
  }
}

export function roomStatusBadgeClass(status) {
  switch (status) {
    case 'Disponible':
      return 'badge-success'
    case 'Mantenimiento':
      return 'badge-danger'
    default:
      return 'badge-warning'
  }
}
