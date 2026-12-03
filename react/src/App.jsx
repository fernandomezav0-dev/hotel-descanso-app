import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import { PageSkeleton } from './components/Skeletons'
import { HotelProvider } from './context/HotelContext'
import { ThemeProvider } from './context/ThemeContext'
import { useHotel } from './context/useHotel'
import Home from './pages/Home'

const About = lazy(() => import('./pages/About'))
const Rendimiento = lazy(() => import('./pages/Rendimiento'))
const Auth = lazy(() => import('./pages/Auth'))
const MyReservations = lazy(() => import('./pages/MyReservations'))
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'))
const Reservations = lazy(() => import('./pages/Reservations'))
const Guests = lazy(() => import('./pages/Guests'))
const RoomsAdmin = lazy(() => import('./pages/RoomsAdmin'))

function RequireAuth({ children }) {
  const { authenticated, authLoading, loggingOut } = useHotel()
  const location = useLocation()

  if (authLoading || loggingOut) return <PageSkeleton />
  if (!authenticated) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`)
    return <Navigate to={`/ingresar?next=${next}`} replace />
  }
  return children
}

function RequireAdmin({ children }) {
  const { authenticated, isAdmin, authLoading, loggingOut } = useHotel()
  const location = useLocation()

  if (authLoading || loggingOut) return <PageSkeleton />
  if (!authenticated) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`)
    return <Navigate to={`/ingresar?next=${next}`} replace />
  }
  if (!isAdmin) {
    return <Navigate to="/" replace />
  }
  return children
}

export function AppRoutes() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route
            path="rendimiento"
            element={
              <RequireAdmin>
                <Rendimiento />
              </RequireAdmin>
            }
          />
          <Route path="nosotros" element={<About />} />
          <Route path="ingresar" element={<Auth />} />
          <Route
            path="mis-reservas"
            element={
              <RequireAuth>
                <MyReservations />
              </RequireAuth>
            }
          />
          <Route
            path="admin"
            element={
              <RequireAdmin>
                <AdminDashboard />
              </RequireAdmin>
            }
          />
          <Route
            path="reservas"
            element={
              <RequireAdmin>
                <Reservations />
              </RequireAdmin>
            }
          />
          <Route
            path="huespedes"
            element={
              <RequireAdmin>
                <Guests />
              </RequireAdmin>
            }
          />
          <Route
            path="habitaciones-admin"
            element={
              <RequireAdmin>
                <RoomsAdmin />
              </RequireAdmin>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <HotelProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </HotelProvider>
    </ThemeProvider>
  )
}
