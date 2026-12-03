import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Building2,
  CalendarCheck,
  DoorOpen,
  Gauge,
  Home as HomeIcon,
  Info,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react'
import { useHotel } from '../context/useHotel'
import { useTheme } from '../context/useTheme'

const PUBLIC_LINKS = [
  { to: '/', label: 'Inicio', icon: HomeIcon, end: true },
  { to: '/nosotros', label: 'Nosotros', icon: Info },
]

const GUEST_LINKS = [
  { to: '/', label: 'Inicio', icon: HomeIcon, end: true },
  { to: '/nosotros', label: 'Nosotros', icon: Info },
  { to: '/mis-reservas', label: 'Mis reservas', icon: CalendarCheck },
]

const ADMIN_LINKS = [
  { to: '/', label: 'Inicio', icon: HomeIcon, end: true },
  { to: '/admin', label: 'Panel', icon: LayoutDashboard },
  { to: '/reservas', label: 'Reservas', icon: CalendarCheck },
  { to: '/huespedes', label: 'Huéspedes', icon: Users },
  { to: '/habitaciones-admin', label: 'Habitaciones', icon: DoorOpen },
  { to: '/rendimiento', label: 'Rendimiento', icon: Gauge },
  { to: '/nosotros', label: 'Nosotros', icon: Info },
]

const PROTECTED_PREFIXES = [
  '/mis-reservas',
  '/admin',
  '/reservas',
  '/huespedes',
  '/habitaciones-admin',
  '/rendimiento',
]

export default function Layout() {
  const { user, authenticated, isAdmin, authLoading, loggingOut, clearLoggingOut, logout } =
    useHotel()
  const { isDark, toggleTheme } = useTheme()
  const location = useLocation()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [year] = useState(() => new Date().getFullYear())

  const isProtectedPath = PROTECTED_PREFIXES.some(
    (prefix) => location.pathname === prefix || location.pathname.startsWith(`${prefix}/`),
  )

  useEffect(() => {
    if (loggingOut && !user && !isProtectedPath) {
      clearLoggingOut()
    }
  }, [loggingOut, user, isProtectedPath, clearLoggingOut])

  const links =
    authLoading || loggingOut || !authenticated
      ? PUBLIC_LINKS
      : isAdmin
        ? ADMIN_LINKS
        : GUEST_LINKS

  async function handleLogout() {
    if (loggingOut) return
    setMenuOpen(false)
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <div className="surface-pure flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 px-4 pt-3 pb-1 sm:px-6">
        <nav className="apple-nav-pill mx-auto w-full max-w-[1140px] rounded-full px-4 sm:px-5">
          <div className="flex min-h-[52px] items-center justify-between gap-3">
            <NavLink
              to="/"
              className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-[var(--ink-primary)]"
              onClick={() => setMenuOpen(false)}
            >
              <Building2 className="h-[18px] w-[18px] text-[var(--accent-blue)]" strokeWidth={1.9} />
              <span>Hotel El Descanso Eterno</span>
            </NavLink>

            <div className="flex items-center gap-1.5 lg:hidden">
              <button
                type="button"
                className="btn-icon btn-icon-neutral p-2"
                aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                title={isDark ? 'Modo claro' : 'Modo oscuro'}
                onClick={toggleTheme}
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
              <button
                className="rounded-full p-2 text-[var(--ink-primary)] hover:bg-[var(--surface-hover)]"
                type="button"
                aria-label="Abrir menú"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
              >
                {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>

            <div className="hidden items-center gap-1 lg:flex">
              {links.map((link) => {
                const Icon = link.icon
                return (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    end={link.end}
                    onClick={() => setMenuOpen(false)}
                    className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
                  >
                    <Icon className="h-3.5 w-3.5 opacity-75" strokeWidth={1.9} />
                    <span>{link.label}</span>
                  </NavLink>
                )
              })}

              <button
                type="button"
                className="btn-icon btn-icon-neutral ml-1.5 p-2"
                aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                title={isDark ? 'Modo claro' : 'Modo oscuro'}
                data-testid="theme-toggle"
                onClick={toggleTheme}
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              {!authLoading && !loggingOut && authenticated ? (
                <div className="ml-1.5 flex items-center gap-2">
                  <span
                    className={`badge ${isAdmin ? 'badge-info' : 'badge-neutral'} max-w-[160px] truncate`}
                    data-testid="session-role-pill"
                  >
                    {isAdmin ? (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                        <span>Admin</span>
                      </>
                    ) : (
                      <>
                        <User className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{user?.name || 'Huésped'}</span>
                      </>
                    )}
                  </span>
                  <button
                    type="button"
                    className="btn btn-accent px-4 py-1.5 text-[13px]"
                    disabled={loggingOut}
                    onClick={handleLogout}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Salir</span>
                  </button>
                </div>
              ) : (
                <NavLink
                  to="/ingresar"
                  className="btn btn-accent ml-1.5 px-4 py-1.5 text-[13px]"
                  onClick={() => setMenuOpen(false)}
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Ingresar</span>
                </NavLink>
              )}
            </div>
          </div>
        </nav>

        {menuOpen && (
          <div className="apple-nav-pill mx-auto mt-2 max-w-[1140px] space-y-1 rounded-3xl p-3 lg:hidden">
            {links.map((link) => {
              const Icon = link.icon
              return (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  className={({ isActive }) =>
                    `nav-link flex w-full py-2 ${isActive ? 'nav-link-active' : ''}`
                  }
                  onClick={() => setMenuOpen(false)}
                >
                  <Icon className="h-4 w-4 opacity-75" />
                  <span>{link.label}</span>
                </NavLink>
              )
            })}

            {!authLoading && !loggingOut && authenticated ? (
              <div className="mt-2 space-y-2 border-t border-[var(--border-subtle)] pt-2">
                <div className="flex items-center gap-2 px-3 py-1 text-xs font-medium text-[var(--ink-secondary)]">
                  {isAdmin ? (
                    <>
                      <ShieldCheck className="h-4 w-4 text-[var(--accent-blue)]" />
                      <span>Admin</span>
                    </>
                  ) : (
                    <>
                      <User className="h-4 w-4 text-[var(--accent-blue)]" />
                      <span>{user?.name || 'Huésped'}</span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-accent w-full py-2 text-[13px]"
                  data-testid="logout-button-mobile"
                  disabled={loggingOut}
                  onClick={handleLogout}
                >
                  <LogOut className="h-4 w-4" />
                  <span>Salir</span>
                </button>
              </div>
            ) : (
              <NavLink
                to="/ingresar"
                className="btn btn-accent mt-2 flex w-full py-2 text-[13px]"
                onClick={() => setMenuOpen(false)}
              >
                <LogIn className="h-4 w-4" />
                <span>Ingresar</span>
              </NavLink>
            )}
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)] py-10 text-[var(--ink-secondary)]">
        <div className="container-hotel grid gap-6 text-xs md:grid-cols-3 md:items-center">
          <div>
            <p className="text-sm font-semibold text-[var(--ink-primary)]">Hotel El Descanso Eterno</p>
            <p className="mt-1">San Isidro, Lima — Perú</p>
          </div>
          <div className="md:text-center">(01) 234-5674 · reservas@eldescansoeterno.pe</div>
          <div className="md:text-right">
            Hospitalidad y Gestión Hotelera
            <br />
            <span className="font-medium text-[var(--ink-primary)]">Grupo APF2 · UTP</span>
          </div>
        </div>
        <div className="container-hotel mt-6 border-t border-[var(--border-subtle)] pt-5 text-center text-xs md:text-left">
          Copyright © {year} Hotel El Descanso Eterno. Todos los derechos reservados.
        </div>
      </footer>
    </div>
  )
}
