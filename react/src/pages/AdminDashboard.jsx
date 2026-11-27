import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarCheck,
  DoorOpen,
  LayoutDashboard,
  Users,
} from 'lucide-react'
import { KpiRowSkeleton } from '../components/Skeletons'
import { useHotel } from '../context/useHotel'
import { money } from '../data'

export default function AdminDashboard() {
  const { adminMetrics, adminMetricsLoading, refreshAdminMetrics } = useHotel()
  const [error, setError] = useState('')

  useEffect(() => {
    refreshAdminMetrics().catch((err) => {
      setError(err.message || 'No se pudieron cargar las métricas administrativas.')
    })
  }, [refreshAdminMetrics])

  return (
    <div className="surface-canvas min-h-[80vh] py-10">
      <section className="container-hotel space-y-8">
        <div>
          <h1 className="section-heading text-2xl sm:text-3xl">
            <LayoutDashboard className="h-6 w-6 text-[var(--accent-blue)]" strokeWidth={1.8} />
            <span>Panel administrativo</span>
          </h1>
          <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
            Resumen operativo en tiempo real de reservas, ocupación, huéspedes e ingresos confirmados.
          </p>
        </div>

        {error && (
          <div className="toast-banner toast-error" role="alert">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </span>
          </div>
        )}

        {adminMetricsLoading ? (
          <KpiRowSkeleton />
        ) : adminMetrics ? (
          <div
            className="grid grid-cols-2 gap-4 sm:grid-cols-4"
            data-testid="admin-kpi-grid"
          >
            <Link to="/reservas" className="card-interactive group p-6">
              <div className="flex items-center justify-between">
                <strong className="tabular text-3xl font-semibold tracking-tight text-[var(--ink-primary)]">
                  {adminMetrics.activeReservations}
                </strong>
                <ArrowUpRight className="h-4 w-4 text-[var(--ink-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent-blue)]" />
              </div>
              <span className="mt-2 block text-xs font-medium text-[var(--ink-secondary)]">
                Reservas activas
              </span>
            </Link>

            <Link to="/habitaciones-admin" className="card-interactive group p-6">
              <div className="flex items-center justify-between">
                <strong className="tabular text-3xl font-semibold tracking-tight text-[var(--ink-primary)]">
                  {adminMetrics.availableRooms}
                </strong>
                <ArrowUpRight className="h-4 w-4 text-[var(--ink-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent-blue)]" />
              </div>
              <span className="mt-2 block text-xs font-medium text-[var(--ink-secondary)]">
                Habitaciones libres
              </span>
            </Link>

            <Link to="/huespedes" className="card-interactive group p-6">
              <div className="flex items-center justify-between">
                <strong className="tabular text-3xl font-semibold tracking-tight text-[var(--ink-primary)]">
                  {adminMetrics.totalGuests}
                </strong>
                <ArrowUpRight className="h-4 w-4 text-[var(--ink-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent-blue)]" />
              </div>
              <span className="mt-2 block text-xs font-medium text-[var(--ink-secondary)]">
                Huéspedes registrados
              </span>
            </Link>

            <Link to="/reservas?status=Confirmada" className="card-interactive group p-6">
              <div className="flex items-center justify-between">
                <strong className="tabular text-2xl font-semibold tracking-tight text-[var(--accent-blue)] sm:text-3xl">
                  {money(adminMetrics.confirmedRevenue)}
                </strong>
                <ArrowUpRight className="h-4 w-4 text-[var(--accent-blue)] opacity-75 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
              </div>
              <span className="mt-2 block text-xs font-medium text-[var(--ink-secondary)]">
                Ingresos confirmados
              </span>
            </Link>
          </div>
        ) : null}

        <div className="grid gap-5 md:grid-cols-3">
          <Link to="/reservas" className="card-interactive group p-6">
            <CalendarCheck className="h-6 w-6 text-[var(--accent-blue)]" strokeWidth={1.7} />
            <h2 className="mt-4 text-lg font-semibold text-[var(--ink-primary)]">
              Gestionar reservas
            </h2>
            <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
              Crea, edita, actualiza estados y controla la disponibilidad sin solapamientos.
            </p>
          </Link>

          <Link to="/huespedes" className="card-interactive group p-6">
            <Users className="h-6 w-6 text-[var(--accent-blue)]" strokeWidth={1.7} />
            <h2 className="mt-4 text-lg font-semibold text-[var(--ink-primary)]">
              Directorio de huéspedes
            </h2>
            <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
              Administra fichas de clientes, DNI y sincronización de estado de hospedaje.
            </p>
          </Link>

          <Link to="/habitaciones-admin" className="card-interactive group p-6">
            <DoorOpen className="h-6 w-6 text-[var(--accent-blue)]" strokeWidth={1.7} />
            <h2 className="mt-4 text-lg font-semibold text-[var(--ink-primary)]">
              Inventario de habitaciones
            </h2>
            <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
              Configura tarifas, capacidad, servicios incluidos y estado de mantenimiento.
            </p>
          </Link>
        </div>
      </section>
    </div>
  )
}
