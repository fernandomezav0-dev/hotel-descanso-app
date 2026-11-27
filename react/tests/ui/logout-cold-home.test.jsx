// @vitest-environment jsdom
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const appFilePath = path.resolve(__dirname, '../../src/App.jsx')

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
      {`${location.pathname}${location.search}`}
    </span>
  )
}

async function mountFreshApp(initialEntries) {
  const [{ AppRoutes }, { HotelProvider }, { ThemeProvider }] = await Promise.all([
    import('../../src/App'),
    import('../../src/context/HotelContext'),
    import('../../src/context/ThemeContext'),
  ])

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

describe('Cold-Home logout regression suite (module-isolated)', () => {
  beforeEach(() => {
    vi.resetModules()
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
    vi.doUnmock('../../src/context/useHotel')
    vi.doUnmock('../../src/pages/Home')
  })

  it('cold /mis-reservas guest desktop Salir lands on / without hijacking to /ingresar?next=...', async () => {
    let currentUser = {
      id: 10,
      role: 'guest',
      guestId: 1,
      name: 'María',
      email: 'maria@correo.com',
    }
    let resolveLogout

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init = {}) => {
      const target = String(url)
      if (target.endsWith('/api/auth/me')) {
        return jsonResponse({ authenticated: Boolean(currentUser), user: currentUser })
      }
      if (target.endsWith('/api/auth/logout') && init.method === 'POST') {
        return new Promise((resolve) => {
          resolveLogout = () => {
            currentUser = null
            resolve(jsonResponse({ ok: true }))
          }
        })
      }
      if (target.startsWith('/api/rooms')) return jsonResponse({ rooms: sampleRooms })
      if (target.endsWith('/api/my/reservations')) return jsonResponse({ reservations: [] })
      return jsonResponse({ error: 'Not found' }, 404)
    })

    await mountFreshApp(['/mis-reservas'])

    await screen.findByText('Aún no tienes reservas registradas')
    expect(screen.getByTestId('current-location').textContent).toBe('/mis-reservas')

    fireEvent.click(screen.getByRole('button', { name: 'Salir' }))

    // While POST /api/auth/logout is pending, RequireAuth must show PageSkeleton, NOT redirect to /ingresar
    await screen.findByTestId('page-skeleton')
    expect(screen.getByTestId('current-location').textContent).toBe('/mis-reservas')

    resolveLogout()

    await screen.findByText('Hotel El Descanso Eterno.')
    await waitFor(() => {
      expect(screen.getByTestId('current-location').textContent).toBe('/')
      expect(screen.getByRole('link', { name: 'Ingresar' })).toBeTruthy()
      expect(screen.queryByRole('link', { name: 'Mis reservas' })).toBeNull()
    })
  })

  it('cold /admin admin desktop Salir lands on / and allows clean re-login afterward', async () => {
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
      if (target.endsWith('/api/auth/login') && init.method === 'POST') {
        currentUser = {
          id: 0,
          role: 'admin',
          guestId: null,
          name: 'Administrador',
          username: 'admin',
        }
        return jsonResponse({ user: currentUser })
      }
      if (target.startsWith('/api/rooms')) return jsonResponse({ rooms: sampleRooms })
      if (target.endsWith('/api/admin/metrics')) {
        return jsonResponse({
          activeReservations: 3,
          availableRooms: 1,
          totalGuests: 5,
          confirmedRevenue: 890,
        })
      }
      return jsonResponse({ error: 'Not found' }, 404)
    })

    await mountFreshApp(['/admin'])

    await screen.findByTestId('admin-kpi-grid')
    expect(screen.getByTestId('current-location').textContent).toBe('/admin')

    fireEvent.click(screen.getByRole('button', { name: 'Salir' }))

    await screen.findByText('Hotel El Descanso Eterno.')
    await waitFor(() => {
      expect(screen.getByTestId('current-location').textContent).toBe('/')
      expect(screen.queryByRole('link', { name: 'Panel' })).toBeNull()
      expect(screen.getByRole('link', { name: 'Ingresar' })).toBeTruthy()
    })

    // Re-login after logout confirms loggingOut reset cleanly
    fireEvent.click(screen.getByRole('link', { name: 'Ingresar' }))
    const idInput = await screen.findByLabelText(/Correo electrónico o usuario/i)
    const passInput = screen.getByLabelText(/Contraseña/i)
    fireEvent.change(idInput, { target: { value: 'admin' } })
    fireEvent.change(passInput, { target: { value: 'validpass' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }))

    await screen.findByTestId('admin-kpi-grid')
    expect(screen.getByTestId('current-location').textContent).toBe('/admin')
  })

  it('cold /mis-reservas guest mobile drawer Salir closes drawer and lands on /', async () => {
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

    await mountFreshApp(['/mis-reservas'])

    await screen.findByText('Aún no tienes reservas registradas')

    const menuButton = screen.getByRole('button', { name: 'Abrir menú' })
    fireEvent.click(menuButton)
    expect(menuButton.getAttribute('aria-expanded')).toBe('true')

    const mobileLogout = screen.getByTestId('logout-button-mobile')
    fireEvent.click(mobileLogout)

    await screen.findByText('Hotel El Descanso Eterno.')
    await waitFor(() => {
      expect(menuButton.getAttribute('aria-expanded')).toBe('false')
      expect(screen.getByTestId('current-location').textContent).toBe('/')
      expect(screen.queryByRole('link', { name: 'Mis reservas' })).toBeNull()
    })
  })

  it('cold /admin admin mobile drawer Salir closes drawer and lands on /', async () => {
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
          activeReservations: 3,
          availableRooms: 1,
          totalGuests: 5,
          confirmedRevenue: 890,
        })
      }
      return jsonResponse({ error: 'Not found' }, 404)
    })

    await mountFreshApp(['/admin'])

    await screen.findByTestId('admin-kpi-grid')

    const menuButton = screen.getByRole('button', { name: 'Abrir menú' })
    fireEvent.click(menuButton)
    expect(menuButton.getAttribute('aria-expanded')).toBe('true')

    const mobileLogout = screen.getByTestId('logout-button-mobile')
    fireEvent.click(mobileLogout)

    await screen.findByText('Hotel El Descanso Eterno.')
    await waitFor(() => {
      expect(menuButton.getAttribute('aria-expanded')).toBe('false')
      expect(screen.getByTestId('current-location').textContent).toBe('/')
      expect(screen.queryByRole('link', { name: 'Panel' })).toBeNull()
    })
  })

  it('eagerly imports Home in App.jsx and suppresses RequireAuth/RequireAdmin redirects while loggingOut even under suspended Suspense', async () => {
    const appSource = fs.readFileSync(appFilePath, 'utf8')
    expect(appSource).toMatch(/import\s+Home\s+from\s+['"]\.\/pages\/Home['"]/)
    expect(appSource).not.toMatch(/lazy\(\(\)\s*=>\s*import\(['"]\.\/pages\/Home['"]\)\)/)

    const neverResolving = new Promise(() => {})
    vi.doMock('../../src/pages/Home', () => ({
      default: function SuspendedHome() {
        throw neverResolving
      },
    }))
    vi.doMock('../../src/context/useHotel', () => ({
      useHotel: () => ({
        user: null,
        authenticated: false,
        isAdmin: false,
        isGuest: false,
        authLoading: false,
        loggingOut: true,
        clearLoggingOut: vi.fn(),
        logout: vi.fn(),
        rooms: [],
        roomsLoading: false,
      }),
    }))

    const [{ AppRoutes }, { ThemeProvider }] = await Promise.all([
      import('../../src/App'),
      import('../../src/context/ThemeContext'),
    ])

    for (const protectedPath of ['/mis-reservas', '/admin']) {
      cleanup()
      render(
        <ThemeProvider>
          <MemoryRouter initialEntries={[protectedPath]}>
            <LocationProbe />
            <AppRoutes />
          </MemoryRouter>
        </ThemeProvider>,
      )

      expect(await screen.findByTestId('page-skeleton')).toBeTruthy()
      expect(screen.getByTestId('current-location').textContent).toBe(protectedPath)
      expect(screen.getByTestId('current-location').textContent).not.toContain('/ingresar')
    }
  })
})
