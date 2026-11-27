export const API_BASE_URL = '/api'

export class ApiError extends Error {
  constructor(status, message, payload = null) {
    super(message || 'Error en la solicitud al servidor.')
    this.name = 'ApiError'
    this.status = status
    this.isHttpError = true
    this.payload = payload
  }
}

async function apiRequest(path, options = {}) {
  const { method = 'GET', body, signal } = options
  const headers = {
    Accept: 'application/json',
  }
  const init = {
    method,
    credentials: 'include',
    headers,
    signal,
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(body)
  }

  const response = await fetch(`${API_BASE_URL}${path}`, init)
  let data = null
  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    try {
      data = await response.json()
    } catch {
      data = null
    }
  }

  if (!response.ok) {
    const message = data?.error || data?.message || `Error del servidor (${response.status}).`
    throw new ApiError(response.status, message, data)
  }

  return data
}

export const hotelApi = {
  getHealth() {
    return apiRequest('/health')
  },

  getPublicRooms(query = {}) {
    const params = new URLSearchParams()
    if (query.entry) params.set('entry', query.entry)
    if (query.exit) params.set('exit', query.exit)
    const suffix = params.toString() ? `?${params.toString()}` : ''
    return apiRequest(`/rooms${suffix}`)
  },

  getMe() {
    return apiRequest('/auth/me')
  },

  login(identifier, password) {
    return apiRequest('/auth/login', {
      method: 'POST',
      body: { identifier, password },
    })
  },

  register(payload) {
    return apiRequest('/auth/register', {
      method: 'POST',
      body: payload,
    })
  },

  logout() {
    return apiRequest('/auth/logout', {
      method: 'POST',
      body: {},
    })
  },

  getMyReservations() {
    return apiRequest('/my/reservations')
  },

  createMyReservation(payload) {
    return apiRequest('/my/reservations', {
      method: 'POST',
      body: payload,
    })
  },

  cancelMyReservation(id, reason = '') {
    return apiRequest(`/my/reservations/${encodeURIComponent(id)}/cancel`, {
      method: 'PATCH',
      body: { reason },
    })
  },

  getAdminMetrics() {
    return apiRequest('/admin/metrics')
  },

  getAdminRooms() {
    return apiRequest('/admin/rooms')
  },

  createAdminRoom(payload) {
    return apiRequest('/admin/rooms', {
      method: 'POST',
      body: payload,
    })
  },

  updateAdminRoom(id, payload) {
    return apiRequest(`/admin/rooms/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
    })
  },

  deleteAdminRoom(id) {
    return apiRequest(`/admin/rooms/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },

  getAdminGuests() {
    return apiRequest('/admin/guests')
  },

  createAdminGuest(payload) {
    return apiRequest('/admin/guests', {
      method: 'POST',
      body: payload,
    })
  },

  updateAdminGuest(id, payload) {
    return apiRequest(`/admin/guests/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
    })
  },

  deleteAdminGuest(id) {
    return apiRequest(`/admin/guests/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },

  getAdminReservations() {
    return apiRequest('/admin/reservations')
  },

  createAdminReservation(payload) {
    return apiRequest('/admin/reservations', {
      method: 'POST',
      body: payload,
    })
  },

  updateAdminReservation(id, payload) {
    return apiRequest(`/admin/reservations/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
    })
  },

  deleteAdminReservation(id) {
    return apiRequest(`/admin/reservations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },
}
