import adminGuestsById from './_routes/admin/guests/[id].js'
import adminGuestsIndex from './_routes/admin/guests/index.js'
import adminMetrics from './_routes/admin/metrics.js'
import adminReservationsById from './_routes/admin/reservations/[id].js'
import adminReservationsIndex from './_routes/admin/reservations/index.js'
import adminRoomsById from './_routes/admin/rooms/[id].js'
import adminRoomsIndex from './_routes/admin/rooms/index.js'
import authLogin from './_routes/auth/login.js'
import authLogout from './_routes/auth/logout.js'
import authMe from './_routes/auth/me.js'
import authRegister from './_routes/auth/register.js'
import benchmarkHandler from './_routes/benchmark.js'
import healthHandler from './_routes/health.js'
import myReservationCancel from './_routes/my/reservations/[id]/cancel.js'
import myReservationsIndex from './_routes/my/reservations/index.js'
import roomsHandler from './_routes/rooms.js'
import { normalizeResponse } from './_lib/http.js'

const STATIC_ROUTES = new Map([
  ['/api/health', healthHandler],
  ['/api/benchmark', benchmarkHandler],
  ['/api/benchmark/reset', benchmarkHandler],
  ['/api/rooms', roomsHandler],
  ['/api/auth/register', authRegister],
  ['/api/auth/login', authLogin],
  ['/api/auth/logout', authLogout],
  ['/api/auth/me', authMe],
  ['/api/my/reservations', myReservationsIndex],
  ['/api/admin/metrics', adminMetrics],
  ['/api/admin/rooms', adminRoomsIndex],
  ['/api/admin/guests', adminGuestsIndex],
  ['/api/admin/reservations', adminReservationsIndex],
])

const DYNAMIC_ROUTES = [
  {
    pattern: /^\/api\/my\/reservations\/([^/]+)\/cancel$/,
    handler: myReservationCancel,
  },
  {
    pattern: /^\/api\/admin\/rooms\/([^/]+)$/,
    handler: adminRoomsById,
  },
  {
    pattern: /^\/api\/admin\/guests\/([^/]+)$/,
    handler: adminGuestsById,
  },
  {
    pattern: /^\/api\/admin\/reservations\/([^/]+)$/,
    handler: adminReservationsById,
  },
]

export function matchApiRoute(pathname) {
  const cleanPath = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
  const staticHandler = STATIC_ROUTES.get(cleanPath)
  if (staticHandler) {
    return { handler: staticHandler, params: {} }
  }
  for (const route of DYNAMIC_ROUTES) {
    const match = cleanPath.match(route.pattern)
    if (match) {
      return {
        handler: route.handler,
        params: { id: decodeURIComponent(match[1]) },
      }
    }
  }
  return null
}

export async function dispatchApiRequest(req, res) {
  const url = new URL(req.url || '/', 'http://127.0.0.1')
  const matched = matchApiRoute(url.pathname)
  if (!matched) {
    normalizeResponse(res)
    res.setHeader('Cache-Control', 'no-store')
    res.status(404).json({ error: 'Endpoint API no encontrado.' })
    return
  }
  await matched.handler(req, res, matched.params)
}
