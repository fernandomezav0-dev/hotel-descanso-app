// @vitest-environment jsdom
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../../src/App'
import { HotelProvider } from '../../src/context/HotelContext'
import { ThemeProvider } from '../../src/context/ThemeContext'
import { addDaysUtc, todayUtc } from '../../src/data'
import { BOOKING_DRAFT_KEY } from '../../src/utils/booking'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const srcDir = path.resolve(__dirname, '../../src')

const sampleRooms = [
  {
    id: 1,
    number: '101',
    type: 'Simple',
    price: 120,
    capacity: 1,
    status: 'Disponible',
    available: true,
    description: 'Habitación cómoda con cama individual.',
    amenities: ['WiFi', 'Desayuno', 'TV'],
    image: '/img/isidro1.jpg',
    bookedRanges: [],
  },
  {
    id: 2,
    number: '202',
    type: 'Doble',
    price: 190,
    capacity: 2,
    status: 'Mantenimiento',
    available: false,
    description: 'Habitación en mantenimiento.',
    amenities: ['WiFi'],
    image: '/img/isidro2.jpg',
    bookedRanges: [],
  },
]

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function LocationProbe() {
  const location = useLocation()
  return (
    <span data-testid="current-location" hidden>
      {`${location.pathname}${location.search}${location.hash}`}
    </span>
  )
}

function renderApp(initialEntries = ['/']) {
  return render(
    <ThemeProvider>
      <HotelProvider>
        <MemoryRouter initialEntries={initialEntries}>
          <LocationProbe />
          <AppRoutes />
        </MemoryRouter>
      </HotelProvider>
    </ThemeProvider>,
  )
}

function collectSourceFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      collectSourceFiles(full, out)
    } else if (/\.(js|jsx|css)$/.test(entry.name)) {
      out.push(full)
    }
  }
  return out
}

describe('Role visibility, guards, pre-login booking flow, and source hygiene', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query) => ({
        matches: false,
        media: query,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('hides all admin links and KPIs from public visitors and uses unified footer', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const target = String(url)
      if (target.endsWith('/api/auth/me')) return jsonResponse({ authenticated: false, user: null })
      if (target.startsWith('/api/rooms')) return jsonResponse({ rooms: sampleRooms })
      return jsonResponse({ error: 'Not found' }, 404)
    })

    renderApp(['/'])

    await screen.findByText('Habitación 101')

    // Public navbar items only
    expect(screen.getByRole('link', { name: 'Inicio' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Nosotros' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Ingresar' })).toBeTruthy()
    expect(screen.getByTestId('theme-toggle')).toBeTruthy()

    // ZERO admin links or public KPI telemetry ribbon
    expect(screen.queryByRole('link', { name: 'Panel' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Reservas' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Huéspedes' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Gestión' })).toBeNull()
    expect(screen.queryByText('Nueva Reserva')).toBeNull()
    expect(screen.queryByText('Ver Reservas')).toBeNull()
    expect(screen.queryByText('Ingresos confirmados')).toBeNull()
    expect(screen.queryByText('Reservas activas')).toBeNull()

    // Hero public CTAs & unified footer
    expect(screen.getByText('Explorar habitaciones')).toBeTruthy()
    expect(screen.getByText('Sobre nosotros')).toBeTruthy()
    expect(screen.getByText(/Hospitalidad y Gestión Hotelera/)).toBeTruthy()
    expect(screen.queryByText(/Implementación React 19/)).toBeNull()
  })

  it('preserves pre-login booking draft across /ingresar and auto-confirms on guest login', async () => {
    const futureEntry = addDaysUtc(todayUtc(), 3)
    const futureExit = addDaysUtc(todayUtc(), 5)
    let currentUser = null
    const createdReservations = []

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init = {}) => {
      const target = String(url)
      if (target.endsWith('/api/auth/me')) {
        return jsonResponse({ authenticated: Boolean(currentUser), user: currentUser })
      }
      if (target.startsWith('/api/rooms')) {
        return jsonResponse({ rooms: sampleRooms })
      }
      if (target.endsWith('/api/auth/login') && init.method === 'POST') {
        currentUser = {
          id: 10,
          role: 'guest',
          guestId: 1,
          name: 'María',
          email: 'maria@correo.com',
        }
        return jsonResponse({ user: currentUser })
      }
      if (target.endsWith('/api/my/reservations') && init.method === 'POST') {
        const body = JSON.parse(init.body)
        const created = {
          id: 77,
          guestId: 1,
          roomId: body.roomId,
          roomNumber: '101',
          type: 'Simple',
          entry: body.entry,
          exit: body.exit,
          nights: 2,
          total: 240,
          status: 'Confirmada',
          observations: body.observations,
          cancelReason: '',
        }
        createdReservations.push(created)
        return jsonResponse({ reservation: created, message: 'Reserva registrada correctamente.' }, 201)
      }
      if (target.endsWith('/api/my/reservations')) {
        return jsonResponse({ reservations: createdReservations })
      }
      return jsonResponse({ error: 'Not found' }, 404)
    })

    renderApp(['/'])

    await screen.findByText('Habitación 101')

    // Open booking modal on room 101
    fireEvent.click(screen.getByRole('button', { name: 'Reservar' }))
    const entryInput = await screen.findByLabelText(/Fecha de entrada/i)
    const exitInput = screen.getByLabelText(/Fecha de salida/i)
    const obsInput = screen.getByLabelText(/Observaciones/i)

    fireEvent.change(entryInput, { target: { value: futureEntry } })
    fireEvent.change(exitInput, { target: { value: futureExit } })
    fireEvent.change(obsInput, { target: { value: 'Llegada a las 15:00' } })

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar reserva' }))

    // Routed to /ingresar?next=confirm-booking with preserved booking summary card
    const summary = await screen.findByTestId('pending-booking-summary')
    expect(summary.textContent).toContain('Habitación 101')
    expect(localStorage.getItem(BOOKING_DRAFT_KEY)).toBeTruthy()

    // Login as guest -> auto-confirms reservation and lands on /mis-reservas
    fireEvent.change(screen.getByLabelText(/Correo electrónico o usuario/i), {
      target: { value: 'maria@correo.com' },
    })
    fireEvent.change(screen.getByLabelText(/Contraseña/i), {
      target: { value: 'secret123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }))

    await screen.findByText(/Reserva #77 confirmada correctamente/i)
    expect(createdReservations).toHaveLength(1)
    expect(createdReservations[0].entry).toBe(futureEntry)
    expect(createdReservations[0].exit).toBe(futureExit)
    expect(localStorage.getItem(BOOKING_DRAFT_KEY)).toBeNull()
    // Guest navbar has Mis reservas, zero admin links
    expect(screen.getByRole('link', { name: 'Mis reservas' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Panel' })).toBeNull()
  })

  it('waits for /api/auth/me with PageSkeleton and redirects guests away from /admin', async () => {
    let resolveMe
    const mePromise = new Promise((resolve) => {
      resolveMe = resolve
    })

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const target = String(url)
      if (target.endsWith('/api/auth/me')) return mePromise
      if (target.startsWith('/api/rooms')) return jsonResponse({ rooms: sampleRooms })
      return jsonResponse({ error: 'Unauthorized' }, 401)
    })

    renderApp(['/admin'])

    // While /api/auth/me is pending, PageSkeleton is shown instead of redirecting
    expect(await screen.findByTestId('page-skeleton')).toBeTruthy()

    // Resolve as guest -> redirected to public Home, not /admin
    resolveMe(
      jsonResponse({
        authenticated: true,
        user: { id: 10, role: 'guest', guestId: 1, name: 'María', email: 'maria@correo.com' },
      }),
    )

    await screen.findByText('Hotel El Descanso Eterno.')
    expect(screen.queryByText('Panel administrativo')).toBeNull()
  })

  it('displays admin navbar and 4 KPI cards on /admin for authenticated admins', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const target = String(url)
      if (target.endsWith('/api/auth/me')) {
        return jsonResponse({
          authenticated: true,
          user: { id: 0, role: 'admin', guestId: null, name: 'Administrador', username: 'admin' },
        })
      }
      if (target.startsWith('/api/rooms')) return jsonResponse({ rooms: sampleRooms })
      if (target.endsWith('/api/admin/metrics')) {
        return jsonResponse({
          activeReservations: 4,
          availableRooms: 2,
          totalGuests: 7,
          confirmedRevenue: 1450,
        })
      }
      return jsonResponse({ error: 'Not found' }, 404)
    })

    renderApp(['/admin'])

    await screen.findByTestId('admin-kpi-grid')
    expect(screen.getByText('Panel administrativo')).toBeTruthy()
    expect(screen.getByText('Reservas activas')).toBeTruthy()
    expect(screen.getByText('Habitaciones libres')).toBeTruthy()
    expect(screen.getByText('Huéspedes registrados')).toBeTruthy()
    expect(screen.getByText('Ingresos confirmados')).toBeTruthy()

    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Panel' })).toBeTruthy()
      expect(screen.getByRole('link', { name: 'Reservas' })).toBeTruthy()
      expect(screen.getByRole('link', { name: 'Huéspedes' })).toBeTruthy()
      expect(screen.getByRole('link', { name: 'Habitaciones' })).toBeTruthy()
    })
  })

  it('navigates cleanly to / (not /ingresar?next=...) when clicking Salir from /mis-reservas', async () => {
    let currentUser = {
      id: 10,
      role: 'guest',
      guestId: 1,
      name: 'María',
      email: 'maria@correo.com',
    }

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init = {}) => {
      const target = String(url)
      if (target.endsWith('/api/auth/me')) {
        return jsonResponse({ authenticated: Boolean(currentUser), user: currentUser })
      }
      if (target.endsWith('/api/auth/logout') && init.method === 'POST') {
        currentUser = null
        return jsonResponse({ ok: true })
      }
      if (target.startsWith('/api/rooms')) return jsonResponse({ rooms: sampleRooms })
      if (target.endsWith('/api/my/reservations')) return jsonResponse({ reservations: [] })
      return jsonResponse({ error: 'Not found' }, 404)
    })

    renderApp(['/mis-reservas'])

    await screen.findByText('Aún no tienes reservas registradas')
    expect(screen.getByTestId('current-location').textContent).toBe('/mis-reservas')

    fireEvent.click(screen.getByRole('button', { name: 'Salir' }))

    await screen.findByText('Hotel El Descanso Eterno.')
    await waitFor(() => {
      expect(screen.getByTestId('current-location').textContent).toBe('/')
      expect(screen.getByRole('link', { name: 'Ingresar' })).toBeTruthy()
    })
  })

  it('navigates cleanly to / (not /ingresar?next=...) when clicking Salir from /admin', async () => {
    let currentUser = {
      id: 0,
      role: 'admin',
      guestId: null,
      name: 'Administrador',
      username: 'admin',
    }

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init = {}) => {
      const target = String(url)
      if (target.endsWith('/api/auth/me')) {
        return jsonResponse({ authenticated: Boolean(currentUser), user: currentUser })
      }
      if (target.endsWith('/api/auth/logout') && init.method === 'POST') {
        currentUser = null
        return jsonResponse({ ok: true })
      }
      if (target.startsWith('/api/rooms')) return jsonResponse({ rooms: sampleRooms })
      if (target.endsWith('/api/admin/metrics')) {
        return jsonResponse({
          activeReservations: 4,
          availableRooms: 2,
          totalGuests: 7,
          confirmedRevenue: 1450,
        })
      }
      return jsonResponse({ error: 'Not found' }, 404)
    })

    renderApp(['/admin'])

    await screen.findByTestId('admin-kpi-grid')
    expect(screen.getByTestId('current-location').textContent).toBe('/admin')

    fireEvent.click(screen.getByRole('button', { name: 'Salir' }))

    await screen.findByText('Hotel El Descanso Eterno.')
    await waitFor(() => {
      expect(screen.getByTestId('current-location').textContent).toBe('/')
      expect(screen.getByRole('link', { name: 'Ingresar' })).toBeTruthy()
      expect(screen.queryByRole('link', { name: 'Panel' })).toBeNull()
    })
  })

  it('does not leave KpiRowSkeleton visible below error banner if /api/admin/metrics fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const target = String(url)
      if (target.endsWith('/api/auth/me')) {
        return jsonResponse({
          authenticated: true,
          user: { id: 0, role: 'admin', guestId: null, name: 'Administrador', username: 'admin' },
        })
      }
      if (target.startsWith('/api/rooms')) return jsonResponse({ rooms: sampleRooms })
      if (target.endsWith('/api/admin/metrics')) {
        return jsonResponse({ error: 'Fallo temporal de métricas' }, 500)
      }
      return jsonResponse({ error: 'Not found' }, 404)
    })

    renderApp(['/admin'])

    await screen.findByText('Fallo temporal de métricas')
    expect(screen.queryByTestId('kpi-row-skeleton')).toBeNull()
    expect(screen.queryByTestId('admin-kpi-grid')).toBeNull()
  })

  it('blocks /\\evil.com backslash redirect targets in /ingresar?next=... for both guest and admin', async () => {
    let activeRole = 'guest'
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const target = String(url)
      if (target.endsWith('/api/auth/me')) {
        return jsonResponse({
          authenticated: true,
          user:
            activeRole === 'admin'
              ? { id: 0, role: 'admin', guestId: null, name: 'Administrador', username: 'admin' }
              : { id: 10, role: 'guest', guestId: 1, name: 'María', email: 'maria@correo.com' },
        })
      }
      if (target.startsWith('/api/rooms')) return jsonResponse({ rooms: sampleRooms })
      if (target.endsWith('/api/my/reservations')) return jsonResponse({ reservations: [] })
      if (target.endsWith('/api/admin/metrics')) {
        return jsonResponse({
          activeReservations: 4,
          availableRooms: 2,
          totalGuests: 7,
          confirmedRevenue: 1450,
        })
      }
      return jsonResponse({ error: 'Not found' }, 404)
    })

    renderApp(['/ingresar?next=%2F%5Cevil.com'])
    await waitFor(() => {
      expect(screen.getByTestId('current-location').textContent).toBe('/mis-reservas')
    })

    cleanup()
    activeRole = 'admin'
    renderApp(['/ingresar?next=%2F%5Cevil.com'])
    await waitFor(() => {
      expect(screen.getByTestId('current-location').textContent).toBe('/admin')
    })
  })

  it('strips #fragment before matching /ingresar and admin routes during guest login redirect', async () => {
    for (const encodedNext of ['%2Fingresar%23foo', '%2Fadmin%23foo', '%2F%09%2Fevil.com']) {
      let currentUser = null
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init = {}) => {
        const target = String(url)
        if (target.endsWith('/api/auth/me')) {
          return jsonResponse({ authenticated: Boolean(currentUser), user: currentUser })
        }
        if (target.startsWith('/api/rooms')) return jsonResponse({ rooms: sampleRooms })
        if (target.endsWith('/api/auth/login') && init.method === 'POST') {
          currentUser = {
            id: 10,
            role: 'guest',
            guestId: 1,
            name: 'María',
            email: 'maria@correo.com',
          }
          return jsonResponse({ user: currentUser })
        }
        if (target.endsWith('/api/my/reservations')) return jsonResponse({ reservations: [] })
        return jsonResponse({ error: 'Not found' }, 404)
      })

      renderApp([`/ingresar?next=${encodedNext}`])

      const identifierInput = await screen.findByLabelText(/Correo electrónico o usuario/i)
      const passwordInput = screen.getByLabelText(/Contraseña/i)
      fireEvent.change(identifierInput, { target: { value: 'maria@correo.com' } })
      fireEvent.change(passwordInput, { target: { value: 'secret123' } })
      fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }))

      await screen.findByText('Aún no tienes reservas registradas')
      expect(screen.getByTestId('current-location').textContent).toBe('/mis-reservas')
      expect(screen.queryByTestId('page-skeleton')).toBeNull()

      cleanup()
      vi.restoreAllMocks()
    }
  })

  it('contains zero hardcoded admin passwords, plain-text loading stubs, or React-only footer labels in react/src', () => {
    const files = collectSourceFiles(srcDir)
    expect(files.length).toBeGreaterThan(5)
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8')
      expect(content, `${file} must not contain admin123`).not.toContain('admin123')
      expect(content, `${file} must not contain Cargando vista...`).not.toContain('Cargando vista...')
      expect(content, `${file} must not contain Implementación React 19`).not.toContain(
        'Implementación React 19',
      )
    }
  })
})
