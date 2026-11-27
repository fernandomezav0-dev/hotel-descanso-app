export const rooms = [
  {
    id: 1,
    number: '101',
    type: 'Simple',
    price: 120,
    status: 'Disponible',
    available: true,
    description: 'Habitación cómoda con cama individual, escritorio de trabajo y baño privado.',
    amenities: ['WiFi', 'Desayuno', 'TV'],
  },
  {
    id: 2,
    number: '202',
    type: 'Doble',
    price: 190,
    status: 'Ocupada',
    available: false,
    description: 'Amplia habitación con cama doble, vista exterior a San Isidro y minibar.',
    amenities: ['WiFi', 'Desayuno', 'Minibar'],
  },
  {
    id: 3,
    number: '305',
    type: 'Pet-friendly',
    price: 230,
    status: 'Disponible',
    available: true,
    description: 'Espacio diseñado para disfrutar la estadía junto a tu mascota con kit de bienvenida.',
    amenities: ['WiFi', 'Desayuno', 'Kit para mascota'],
  },
]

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
  { initials: 'MG', name: 'María Gutiérrez', role: 'Estancia Pet-friendly', quote: 'Excelente atención y la habitación estaba impecable. Poder hospedarme con mi perro sin complicaciones fue lo mejor.' },
  { initials: 'JR', name: 'Jorge Ramírez', role: 'Viaje de negocios', quote: 'El check-in y la reserva fueron rapidísimos, el WiFi impecable y el desayuno buffet superó mis expectativas.' },
  { initials: 'LT', name: 'Lucía Torres', role: 'Fin de semana', quote: 'Un hotel sereno, limpio y con una ubicación inmejorable en San Isidro.' },
]

export const initialGuests = [
  { id: 1, name: 'María', paternal: 'Gutiérrez', maternal: 'López', dni: '72451238', phone: '987654321', email: 'maria@correo.com', status: 'Activo' },
  { id: 2, name: 'Jorge', paternal: 'Ramírez', maternal: 'Soto', dni: '45127896', phone: '956123789', email: 'jorge@correo.com', status: 'Hospedado' },
  { id: 3, name: 'Lucía', paternal: 'Torres', maternal: 'Vega', dni: '70894561', phone: '965478123', email: 'lucia@correo.com', status: 'Activo' },
]

export const initialReservations = [
  { id: 1, guest: 'María Gutiérrez', room: '101', type: 'Simple', entry: '2026-09-05', exit: '2026-09-08', nights: 3, total: 360, status: 'Confirmada', price: 120, observations: 'Llegada a las 14:00', cancelReason: '' },
  { id: 2, guest: 'Jorge Ramírez', room: '202', type: 'Doble', entry: '2026-09-12', exit: '2026-09-14', nights: 2, total: 380, status: 'Pendiente', price: 190, observations: 'Solicita almohada adicional', cancelReason: '' },
  { id: 3, guest: 'Lucía Torres', room: '305', type: 'Pet-friendly', entry: '2026-08-20', exit: '2026-08-24', nights: 4, total: 920, status: 'Anulada', price: 230, observations: 'Viaja con mascota pequeña', cancelReason: 'Solicitud del huésped' },
]

export function guestLabel(guest) {
  return `${guest.name} ${guest.paternal}`
}

export function formatDate(value) {
  if (!value) return ''
  const [year, month, day] = String(value).slice(0, 10).split('-')
  return `${day}/${month}/${year}`
}

export function money(value) {
  return `S/ ${Number(value || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function nightsBetween(entry, exit) {
  if (!entry || !exit) return 0
  const start = new Date(`${entry}T00:00:00`).getTime()
  const end = new Date(`${exit}T00:00:00`).getTime()
  return Math.max(0, Math.round((end - start) / 86400000))
}
