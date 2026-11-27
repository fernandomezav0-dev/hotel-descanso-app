import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  AlertTriangle,
  Ban,
  BedDouble,
  CalendarCheck,
  CheckCircle2,
  X,
} from 'lucide-react'
import { TableSkeleton } from '../components/Skeletons'
import { useHotel } from '../context/useHotel'
import { formatDate, money, reservationStatusBadgeClass } from '../data'

export default function MyReservations() {
  const {
    myReservations,
    myReservationsLoading,
    refreshMyReservations,
    cancelMyReservation,
  } = useHotel()
  const location = useLocation()

  const [notice, setNotice] = useState(() => ({
    type: 'success',
    text: location.state?.notice || '',
  }))
  const [cancelTarget, setCancelTarget] = useState(null)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    refreshMyReservations().catch((err) => {
      setNotice({ type: 'error', text: err.message || 'No se pudieron cargar tus reservas.' })
    })
  }, [refreshMyReservations])

  useEffect(() => {
    if (!cancelTarget) return undefined
    function onKey(event) {
      if (event.key === 'Escape') setCancelTarget(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [cancelTarget])

  async function handleConfirmCancel(event) {
    event.preventDefault()
    if (!cancelTarget || saving) return
    setSaving(true)
    try {
      const res = await cancelMyReservation(cancelTarget.id, reason)
      setNotice({ type: 'success', text: res?.message || 'La reserva fue anulada.' })
      setCancelTarget(null)
      setReason('')
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'No se pudo anular la reserva.' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="surface-canvas min-h-[80vh] py-10">
      <section className="container-hotel">
        {notice.text && (
          <div
            className={`toast-banner ${notice.type === 'error' ? 'toast-error' : 'toast-success'}`}
            role="status"
          >
            <span className="flex items-center gap-2">
              {notice.type === 'error' ? (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              {notice.text}
            </span>
            <button
              type="button"
              onClick={() => setNotice({ type: 'success', text: '' })}
              aria-label="Cerrar alerta"
              className="rounded-full p-1 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {myReservationsLoading && myReservations.length === 0 ? (
          <TableSkeleton rows={4} columns={6} />
        ) : (
          <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h1 className="section-heading text-2xl sm:text-3xl">
                  <CalendarCheck className="h-6 w-6 text-[var(--accent-blue)]" strokeWidth={1.8} />
                  <span>Mis reservas</span>
                </h1>
                <span className="badge badge-neutral tabular">
                  {myReservations.length} registros
                </span>
              </div>
              <Link to="/#habitaciones" className="btn btn-primary">
                <BedDouble className="h-4 w-4" />
                <span>Explorar habitaciones</span>
              </Link>
            </div>

            {myReservations.length === 0 ? (
              <div className="card p-12 text-center">
                <CalendarCheck
                  className="mx-auto h-10 w-10 text-[var(--accent-blue)]"
                  strokeWidth={1.6}
                />
                <h2 className="mt-4 text-lg font-semibold text-[var(--ink-primary)]">
                  Aún no tienes reservas registradas
                </h2>
                <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
                  Explora nuestras habitaciones disponibles y reserva en segundos.
                </p>
                <Link to="/#habitaciones" className="btn btn-primary mt-6">
                  Explorar habitaciones
                </Link>
              </div>
            ) : (
              <div className="card overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                  <thead className="table-head">
                    <tr>
                      {['#', 'Habitación', 'Entrada', 'Salida', 'Noches', 'Total', 'Estado', 'Notas', 'Acciones'].map(
                        (heading) => (
                          <th
                            key={heading}
                            className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wide"
                          >
                            {heading}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody className="table-divider">
                    {myReservations.map((item) => {
                      const canCancel =
                        item.status !== 'Anulada' && item.status !== 'Completada'
                      return (
                        <tr key={item.id} className="table-row">
                          <td className="tabular px-4 py-3.5 text-[var(--ink-secondary)]">
                            #{item.id}
                          </td>
                          <td className="px-4 py-3.5 text-[var(--ink-primary)]">
                            <span className="font-medium">{item.roomNumber || item.room}</span> —{' '}
                            {item.type}
                          </td>
                          <td className="tabular px-4 py-3.5 text-[var(--ink-secondary)]">
                            {formatDate(item.entry)}
                          </td>
                          <td className="tabular px-4 py-3.5 text-[var(--ink-secondary)]">
                            {formatDate(item.exit)}
                          </td>
                          <td className="tabular px-4 py-3.5 text-[var(--ink-primary)]">
                            {item.nights}
                          </td>
                          <td className="tabular whitespace-nowrap px-4 py-3.5 font-semibold text-[var(--ink-primary)]">
                            {money(item.total)}
                          </td>
                          <td className="px-4 py-3.5">
                            <span className={`badge ${reservationStatusBadgeClass(item.status)}`}>
                              {item.status}
                            </span>
                          </td>
                          <td
                            className="max-w-[180px] truncate px-4 py-3.5 text-xs text-[var(--ink-secondary)]"
                            title={item.cancelReason || item.observations || ''}
                          >
                            {item.status === 'Anulada' && item.cancelReason
                              ? `Motivo: ${item.cancelReason}`
                              : item.observations || '—'}
                          </td>
                          <td className="px-4 py-3.5">
                            <button
                              type="button"
                              className="btn-icon btn-icon-danger p-1.5"
                              disabled={!canCancel}
                              onClick={() => {
                                setCancelTarget(item)
                                setReason('')
                              }}
                              aria-label={`Anular reserva #${item.id}`}
                              title={canCancel ? 'Anular reserva' : 'No se puede anular'}
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {cancelTarget && (
          <div
            className="modal-backdrop"
            onClick={() => setCancelTarget(null)}
            role="presentation"
          >
            <section
              className="modal-panel"
              onClick={(event) => event.stopPropagation()}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="cancel-my-title"
            >
              <header className="modal-header">
                <h2
                  id="cancel-my-title"
                  className="flex items-center gap-2 text-lg font-semibold text-[var(--danger)]"
                >
                  <AlertTriangle className="h-5 w-5" />
                  <span>Anular reserva</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="btn-icon btn-icon-neutral p-1.5"
                  aria-label="Cerrar"
                >
                  <X className="h-4 w-4" />
                </button>
              </header>
              <form onSubmit={handleConfirmCancel}>
                <div className="p-6">
                  <div className="badge-warning rounded-2xl p-4 text-sm">
                    El estado de la reserva cambiará a <strong>Anulada</strong> y se liberará la disponibilidad de fechas.
                  </div>
                  <p className="tabular my-4 text-sm text-[var(--ink-primary)]">
                    Reserva seleccionada: <strong>#{cancelTarget.id}</strong> (Habitación{' '}
                    {cancelTarget.roomNumber || cancelTarget.room})
                  </p>
                  <label className="label" htmlFor="my-cancel-reason">
                    Motivo de anulación
                  </label>
                  <select
                    id="my-cancel-reason"
                    className="field"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  >
                    <option value="">Sin motivo específico</option>
                    <option>Solicitud del huésped</option>
                    <option>Cambio de fechas</option>
                    <option>Fuerza mayor</option>
                    <option>Otro</option>
                  </select>
                </div>
                <footer className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setCancelTarget(null)}
                  >
                    Volver
                  </button>
                  <button type="submit" className="btn btn-danger" disabled={saving}>
                    {saving ? 'Anulando...' : 'Confirmar anulación'}
                  </button>
                </footer>
              </form>
            </section>
          </div>
        )}
      </section>
    </div>
  )
}
