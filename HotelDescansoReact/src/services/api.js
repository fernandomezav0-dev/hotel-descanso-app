function resolveApiBaseUrl() {
  const configured = import.meta.env.VITE_API_URL?.trim()
  if (configured) return configured.replace(/\/$/, '')
  if (typeof window !== 'undefined') {
    const host = window.location.hostname
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://127.0.0.1:3001'
    }
  }
  return ''
}

export const API_BASE_URL = resolveApiBaseUrl()

export const API_ENDPOINTS = {
  health: `${API_BASE_URL}/api/health`,
  login: `${API_BASE_URL}/api/auth/login`,
  habitaciones: `${API_BASE_URL}/api/habitaciones`,
  huespedes: `${API_BASE_URL}/api/huespedes`,
  reservas: `${API_BASE_URL}/api/reservas`,
}

async function request(url, options = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeout ?? 4000)
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) {
      const error = new Error(payload.message || `Error HTTP ${response.status}`)
      error.status = response.status
      error.isHttpError = true
      throw error
    }
    return payload
  } finally {
    clearTimeout(timer)
  }
}

export const hotelApi = {
  health: () => request(API_ENDPOINTS.health, { timeout: 2500 }),
  login: (username, password) =>
    request(API_ENDPOINTS.login, {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  getRooms: () => request(API_ENDPOINTS.habitaciones),
  createRoom: (room) => request(API_ENDPOINTS.habitaciones, { method: 'POST', body: JSON.stringify(room) }),
  updateRoom: (id, room) => request(`${API_ENDPOINTS.habitaciones}/${id}`, { method: 'PUT', body: JSON.stringify(room) }),
  deleteRoom: (id) => request(`${API_ENDPOINTS.habitaciones}/${id}`, { method: 'DELETE' }),

  getGuests: () => request(API_ENDPOINTS.huespedes),
  createGuest: (guest) => request(API_ENDPOINTS.huespedes, { method: 'POST', body: JSON.stringify(guest) }),
  updateGuest: (id, guest) => request(`${API_ENDPOINTS.huespedes}/${id}`, { method: 'PUT', body: JSON.stringify(guest) }),
  deleteGuest: (id) => request(`${API_ENDPOINTS.huespedes}/${id}`, { method: 'DELETE' }),

  getReservations: () => request(API_ENDPOINTS.reservas),
  createReservation: (reservation) => request(API_ENDPOINTS.reservas, { method: 'POST', body: JSON.stringify(reservation) }),
  updateReservation: (id, reservation) => request(`${API_ENDPOINTS.reservas}/${id}`, { method: 'PUT', body: JSON.stringify(reservation) }),
  cancelReservation: (id, reason) =>
    request(`${API_ENDPOINTS.reservas}/${id}/anular`, { method: 'PATCH', body: JSON.stringify({ reason }) }),
  deleteReservation: (id) => request(`${API_ENDPOINTS.reservas}/${id}`, { method: 'DELETE' }),
}
