import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BedDouble,
  Building2,
  CalendarCheck,
  DoorOpen,
  Info,
  LogIn,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react'
import { useHotel } from '../context/useHotel'

const links = [
  { to: '/#habitaciones', label: 'Habitaciones', anchor: 'habitaciones', icon: BedDouble },
  { to: '/reservas', label: 'Reservas', icon: CalendarCheck },
  { to: '/huespedes', label: 'Huéspedes', icon: Users },
  { to: '/habitaciones-admin', label: 'Gestión', icon: DoorOpen },
  { to: '/nosotros', label: 'Nosotros', icon: Info },
]

export default function Layout() {
  const { authenticated, logout } = useHotel()
  const navigate = useNavigate()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [year] = useState(() => new Date().getFullYear())

  function handleNavClick(event, link) {
    setMenuOpen(false)
    if (!link.anchor) return
    event.preventDefault()
    if (location.pathname === '/') {
      document.getElementById(link.anchor)?.scrollIntoView({ behavior: 'smooth' })
    } else {
      navigate(`/#${link.anchor}`)
    }
  }

  function handleAuthAction() {
    setMenuOpen(false)
    if (authenticated) {
      logout()
      navigate('/')
    } else {
      navigate('/ingresar')
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 px-4 pt-3 pb-1 sm:px-6">
        <nav className="apple-nav-pill mx-auto w-full max-w-[1140px] rounded-full px-4 sm:px-5">
          <div className="flex min-h-[52px] items-center justify-between gap-4">
            <NavLink
              to="/"
              className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-[#1d1d1f]"
              onClick={() => setMenuOpen(false)}
            >
              <Building2 className="h-[18px] w-[18px] text-[#0071e3]" strokeWidth={1.9} />
              <span>El Descanso Eterno</span>
            </NavLink>

            <button
              className="rounded-full p-2 text-[#1d1d1f] hover:bg-black/5 lg:hidden"
              type="button"
              aria-label="Abrir menú"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>

            <div className="hidden items-center gap-1 lg:flex">
              {links.map((link) => {
                const Icon = link.icon
                return (
                  <NavLink
                    key={link.label}
                    to={link.to}
                    onClick={(e) => handleNavClick(e, link)}
                    className={({ isActive }) =>
                      `nav-link ${isActive && !link.anchor ? 'nav-link-active' : ''}`
                    }
                  >
                    <Icon className="h-3.5 w-3.5 opacity-70" strokeWidth={1.9} />
                    <span>{link.label}</span>
                  </NavLink>
                )
              })}

              <button
                type="button"
                className="btn btn-accent ml-2 px-4 py-1.5 text-[13px]"
                onClick={handleAuthAction}
              >
                {authenticated ? (
                  <>
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Cerrar sesión</span>
                  </>
                ) : (
                  <>
                    <LogIn className="h-3.5 w-3.5" />
                    <span>Ingresar</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </nav>

        {menuOpen && (
          <div className="apple-nav-pill mx-auto mt-2 max-w-[1140px] space-y-1 rounded-3xl p-3 lg:hidden">
            {links.map((link) => {
              const Icon = link.icon
              return (
                <NavLink
                  key={link.label}
                  to={link.to}
                  className="nav-link flex w-full py-2"
                  onClick={(e) => handleNavClick(e, link)}
                >
                  <Icon className="h-4 w-4 opacity-70" />
                  <span>{link.label}</span>
                </NavLink>
              )
            })}
            <button type="button" className="btn btn-accent mt-1 w-full py-2 text-[13px]" onClick={handleAuthAction}>
              {authenticated ? <LogOut className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
              <span>{authenticated ? 'Cerrar sesión' : 'Ingresar'}</span>
            </button>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-black/8 bg-[#f5f5f7] py-10 text-[#6e6e73]">
        <div className="container-hotel grid gap-6 text-xs md:grid-cols-3 md:items-center">
          <div>
            <p className="text-sm font-semibold text-[#1d1d1f]">Hotel El Descanso Eterno</p>
            <p className="mt-1">San Isidro, Lima — Perú</p>
          </div>
          <div className="md:text-center">(01) 234-5674 · reservas@eldescansoeterno.pe</div>
          <div className="md:text-right">
            Implementación React 19
            <br />
            <span className="font-medium text-[#1d1d1f]">Grupo APF2 · UTP</span>
          </div>
        </div>
        <div className="container-hotel mt-6 border-t border-black/8 pt-5 text-center text-xs md:text-left">
          Copyright © {year} Hotel El Descanso Eterno. Todos los derechos reservados.
        </div>
      </footer>
    </div>
  )
}
