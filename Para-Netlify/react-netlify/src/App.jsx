import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import { HotelProvider } from './context/HotelContext'
import { useHotel } from './context/useHotel'

const Home = lazy(() => import('./pages/Home'))
const Reservations = lazy(() => import('./pages/Reservations'))
const Guests = lazy(() => import('./pages/Guests'))
const About = lazy(() => import('./pages/About'))
const AdminLogin = lazy(() => import('./pages/AdminLogin'))
const RoomsAdmin = lazy(() => import('./pages/RoomsAdmin'))

function RequireAdmin({ children }) {
  const { authenticated } = useHotel()
  const location = useLocation()
  const from = `${location.pathname}${location.search}`
  return authenticated ? children : <Navigate to="/ingresar" replace state={{ from }} />
}

function RouteFallback() {
  return (
    <div className="container-hotel py-16 text-center text-sm text-[#53605b]" role="status">
      Cargando vista...
    </div>
  )
}

export default function App() {
  return (
    <HotelProvider>
      <BrowserRouter>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="reservas" element={<RequireAdmin><Reservations /></RequireAdmin>} />
              <Route path="huespedes" element={<RequireAdmin><Guests /></RequireAdmin>} />
              <Route path="nosotros" element={<About />} />
              <Route path="ingresar" element={<AdminLogin />} />
              <Route path="habitaciones-admin" element={<RequireAdmin><RoomsAdmin /></RequireAdmin>} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </HotelProvider>
  )
}
