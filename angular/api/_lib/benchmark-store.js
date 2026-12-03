import { DomainError } from './domain.js'

export const BENCHMARK_SIZES = [100, 500, 1000, 5000]
export const BENCHMARK_PAGE_SIZE = 10

const GUESTS = [
  'Ana Rojas',
  'Luis Paredes',
  'María Quispe',
  'Carlos Vega',
  'Elena Díaz',
  'Jorge Salas',
  'Lucía Herrera',
  'Pedro Núñez',
]
const ROOM_TYPES = ['Individual', 'Doble', 'Suite', 'Familiar']
const STATUSES = ['Pendiente', 'Confirmada', 'En curso', 'Completada']

let records = buildRecords(100)

function buildRecords(size) {
  const list = new Array(size)
  for (let index = 0; index < size; index += 1) {
    const nights = 1 + (index % 7)
    const nightly = 180 + (index % 12) * 25
    const day = String((index % 27) + 1).padStart(2, '0')
    list[index] = {
      id: index + 1,
      code: `RSV-${String(index + 1).padStart(5, '0')}`,
      guest: GUESTS[index % GUESTS.length],
      room: String(101 + (index % 48)),
      type: ROOM_TYPES[index % ROOM_TYPES.length],
      entry: `2026-06-${day}`,
      nights,
      total: nightly * nights,
      status: STATUSES[index % STATUSES.length],
      note: `Estancia de prueba ${String(index + 1).padStart(5, '0')} generada de forma determinista para comparar la carga completa con la paginación.`,
    }
  }
  return list
}

export function resetBenchmark(size) {
  const parsed = Number(size)
  if (!BENCHMARK_SIZES.includes(parsed)) {
    throw new DomainError(400, 'El tamaño debe ser 100, 500, 1000 o 5000.')
  }
  records = buildRecords(parsed)
  return { size: parsed, total: records.length }
}

export function readBenchmark(mode, page = 1, limit = BENCHMARK_PAGE_SIZE) {
  const started = performance.now()
  const total = records.length
  let items
  let safePage = 1
  let safeLimit = total

  if (mode === 'full') {
    items = records
  } else if (mode === 'page') {
    safeLimit = Math.min(Math.max(Number(limit) || BENCHMARK_PAGE_SIZE, 1), 50)
    safePage = Math.max(Number(page) || 1, 1)
    const start = (safePage - 1) * safeLimit
    items = records.slice(start, start + safeLimit)
  } else {
    throw new DomainError(400, 'La modalidad debe ser full o page.')
  }

  JSON.stringify(items)
  const processingMs = Math.round((performance.now() - started) * 100) / 100

  return {
    mode,
    received: items.length,
    total,
    page: safePage,
    pageSize: mode === 'page' ? safeLimit : items.length,
    processingMs,
    items,
  }
}
