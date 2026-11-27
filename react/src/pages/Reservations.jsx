import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  Ban,
  CalendarCheck,
  CheckCircle2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-react'
import { TableSkeleton } from '../components/Skeletons'
import { useHotel } from '../context/useHotel'
import {
  addDaysUtc,
  formatDate,
  guestLabel,
  money,
  nightsBetween,
  RESERVATION_STATUSES,
  reservationStatusBadgeClass,
  ROOM_TYPES,
  todayUtc,
} from '../data'

const emptyForm = {
  guestId: '',
  roomId: '',
  status: 'Confirmada',
  entry: '',
  exit: '',
  observations: '',
}

export default function Reservations() {
  const {
    reservations,
    reservationsLoading,
    adminRooms,
    adminRoomsLoading,
    guests,
    guestsLoading,
    refreshAdminReservations,
    refreshAdminRooms,
    refreshAdminGuests,
    saveReservation,
    cancelReservation,
  } = useHotel()
  const [searchParams, setSearchParams] = useSearchParams()
  const initialStatus = searchParams.get('status') || ''
  const shouldOpenNew = searchParams.get('new') === '1'
  const preselectedRoom = searchParams.get('roomId') || ''
  const preselectedEntry = searchParams.get('entry') || ''
  const preselectedExit = searchParams.get('exit') || ''
  const preselectedObservations = searchParams.get('observations') || ''

  const [guestFilter, setGuestFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState(initialStatus)
  const [typeFilter, setTypeFilter] = useState('')
  const [modal, setModal] = useState(() => (shouldOpenNew ? 'new' : null))
  const [notice, setNotice] = useState({ type: 'success', text: '' })
  const [modalError, setModalError] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [form, setForm] = useState(() =>
    shouldOpenNew
      ? {
          ...emptyForm,
          roomId: preselectedRoom,
          entry: preselectedEntry,
          exit: preselectedExit,
          observations: preselectedObservations,
        }
      : emptyForm,
  )
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)

  const today = todayUtc()

  useEffect(() => {
    Promise.all([
      refreshAdminReservations(),
      refreshAdminRooms(),
      refreshAdminGuests(),
    ]).catch((err) => {
      setNotice({ type: 'error', text: err.message || 'Error al cargar los datos de reservas.' })
    })
  }, [refreshAdminReservations, refreshAdminRooms, refreshAdminGuests])

  useEffect(() => {
    if (
      searchParams.get('new') === '1' ||
      searchParams.get('roomId') ||
      searchParams.get('entry') ||
      searchParams.get('exit') ||
      searchParams.get('observations')
    ) {
      setSearchParams(initialStatus ? { status: initialStatus } : {}, { replace: true })
    }
  }, [searchParams, setSearchParams, initialStatus])

  useEffect(() => {
    if (!modal) return undefined
    function onKey(event) {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [modal])

  const filtered = useMemo(
    () =>
      reservations.filter((item) => {
        const guestName = (item.guestName || item.guest || '').toLowerCase()
        return (
          guestName.includes(guestFilter.toLowerCase()) &&
          (!statusFilter || item.status === statusFilter) &&
          (!typeFilter || item.type === typeFilter)
        )
      }),
    [reservations, guestFilter, statusFilter, typeFilter],
  )

  const nights = nightsBetween(form.entry, form.exit)
  const room = adminRooms.find((item) => item.id === Number(form.roomId))
  const total = nights * Number(room?.price ?? 0)
  const pastEntryOnCreate = modal === 'new' && Boolean(form.entry) && form.entry < today
  const invalid = !Number(form.guestId) || !room || nights < 1 || pastEntryOnCreate

  const roomOptions = useMemo(
    () =>
      adminRooms.filter(
        (item) => item.status !== 'Mantenimiento' || item.id === Number(form.roomId),
      ),
    [adminRooms, form.roomId],
  )

  const initialLoading =
    (reservationsLoading || adminRoomsLoading || guestsLoading) && reservations.length === 0

  function close() {
    setModal(null)
    setSubmitted(false)
    setModalError('')
  }

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
    setModalError('')
  }

  function openNew() {
    setSelectedId(null)
    setForm(emptyForm)
    setSubmitted(false)
    setModalError('')
    setModal('new')
  }

  function openEdit(item) {
    setSelectedId(item.id)
    setForm({
      guestId: String(item.guestId || ''),
      roomId: String(item.roomId || ''),
      status: item.status,
      entry: item.entry,
      exit: item.exit,
      observations: item.observations || '',
    })
    setSubmitted(false)
    setModalError('')
    setModal('edit')
  }

  async function save(event) {
    event.preventDefault()
    setSubmitted(true)
    setModalError('')
    if (invalid || saving) return
    setSaving(true)
    try {
      const msg = await saveReservation({
        id: selectedId,
        guestId: Number(form.guestId),
        roomId: Number(form.roomId),
        entry: form.entry,
        exit: form.exit,
        status: form.status,
        observations: form.observations.trim(),
      })
      setNotice({ type: 'success', text: msg })
      close()
    } catch (err) {
      const text = err.message || 'No se pudo guardar la reserva.'
      setModalError(text)
      setNotice({ type: 'error', text })
    } finally {
      setSaving(false)
    }
  }

  async function confirmCancel(event) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    try {
      const msg = await cancelReservation(selectedId, reason)
      setNotice({ type: 'success', text: msg })
      setReason('')
      close()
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

        {initialLoading ? (
          <TableSkeleton rows={5} columns={6} />
        ) : (
          <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h1 className="section-heading text-2xl sm:text-3xl">
                  <CalendarCheck className="h-6 w-6 text-[var(--accent-blue)]" strokeWidth={1.8} />
                  <span>Listado de Reservas</span>
                </h1>
                <span className="badge badge-neutral tabular">{filtered.length} registros</span>
              </div>
              <button type="button" className="btn btn-primary" onClick={openNew}>
                <Plus className="h-4 w-4" />
                <span>Nueva Reserva</span>
              </button>
            </div>

            <div className="mb-5 grid gap-2.5 md:grid-cols-12">
              <div className="relative md:col-span-4">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                <input
                  className="field pl-10"
                  placeholder="Buscar por huésped..."
                  value={guestFilter}
                  onChange={(event) => setGuestFilter(event.target.value)}
                />
              </div>
              <select
                className="field md:col-span-3"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                <option value="">Todos los estados</option>
                {RESERVATION_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
              <select
                className="field md:col-span-3"
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value)}
              >
                <option value="">Todos los tipos</option>
                {ROOM_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-secondary md:col-span-2"
                onClick={() => {
                  setGuestFilter('')
                  setStatusFilter('')
                  setTypeFilter('')
                }}
              >
                <RotateCcw className="h-4 w-4" />
                <span>Limpiar</span>
              </button>
            </div>

            <div className="card overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-left text-sm">
                <thead className="table-head">
                  <tr>
                    {['#', 'Huésped', 'Habitación', 'Entrada', 'Salida', 'Noches', 'Total', 'Estado', 'Notas', 'Acciones'].map(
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
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan="10" className="p-10 text-center text-[var(--ink-secondary)]">
                        No hay reservas que coincidan con los filtros seleccionados.
                      </td>
                    </tr>
                  )}
                  {filtered.map((item) => (
                    <tr key={item.id} className="table-row">
                      <td className="tabular px-4 py-3.5 text-[var(--ink-secondary)]">#{item.id}</td>
                      <td className="px-4 py-3.5 font-medium text-[var(--ink-primary)]">
                        {item.guestName || item.guest}
                      </td>
                      <td className="px-4 py-3.5 text-[var(--ink-primary)]">
                        <span className="font-medium">{item.roomNumber || item.room}</span> — {item.type}
                      </td>
                      <td className="tabular px-4 py-3.5 text-[var(--ink-secondary)]">
                        {formatDate(item.entry)}
                      </td>
                      <td className="tabular px-4 py-3.5 text-[var(--ink-secondary)]">
                        {formatDate(item.exit)}
                      </td>
                      <td className="tabular px-4 py-3.5 text-[var(--ink-primary)]">{item.nights}</td>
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
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            className="btn-icon btn-icon-neutral p-1.5"
                            disabled={item.status === 'Anulada'}
                            onClick={() => openEdit(item)}
                            aria-label={`Editar reserva #${item.id}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            className="btn-icon btn-icon-danger p-1.5"
                            disabled={item.status === 'Anulada' || item.status === 'Completada'}
                            onClick={() => {
                              setSelectedId(item.id)
                              setReason('')
                              setModal('cancel')
                            }}
                            aria-label={`Anular reserva #${item.id}`}
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {(modal === 'new' || modal === 'edit') && (
          <div className="modal-backdrop" onClick={close} role="presentation">
            <section
              className="modal-panel max-w-3xl"
              onClick={(event) => event.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="reservation-title"
            >
              <header className="modal-header">
                <h2 id="reservation-title" className="text-lg font-semibold text-[var(--ink-primary)]">
                  {modal === 'new' ? 'Nueva Reserva' : `Editar Reserva #${selectedId}`}
                </h2>
                <button
                  type="button"
                  onClick={close}
                  className="btn-icon btn-icon-neutral p-1.5"
                  aria-label="Cerrar"
                >
                  <X className="h-4 w-4" />
                </button>
              </header>
              <form onSubmit={save}>
                <div className="grid gap-4 p-6 md:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="guestId">
                      Huésped *
                    </label>
                    <select
                      id="guestId"
                      className="field"
                      value={form.guestId}
                      onChange={(event) => update('guestId', event.target.value)}
                    >
                      <option value="">Seleccionar huésped...</option>
                      {guests.map((guest) => (
                        <option key={guest.id} value={guest.id}>
                          {guestLabel(guest)} — DNI {guest.dni}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="roomId">
                      Habitación *
                    </label>
                    <select
                      id="roomId"
                      className="field"
                      value={form.roomId}
                      onChange={(event) => update('roomId', event.target.value)}
                    >
                      <option value="">Seleccionar habitación...</option>
                      {roomOptions.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.number} — {item.type} ({item.status}) — S/ {item.price}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="status">
                      Estado *
                    </label>
                    <select
                      id="status"
                      className="field"
                      value={form.status}
                      onChange={(event) => update('status', event.target.value)}
                    >
                      {RESERVATION_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="hidden md:block" />
                  <div>
                    <label className="label" htmlFor="entry">
                      Fecha de entrada *
                    </label>
                    <input
                      id="entry"
                      className="field tabular"
                      type="date"
                      min={modal === 'new' ? today : undefined}
                      value={form.entry}
                      onChange={(event) => {
                        const nextEntry = event.target.value
                        update('entry', nextEntry)
                        if (nextEntry && (!form.exit || form.exit <= nextEntry)) {
                          update('exit', addDaysUtc(nextEntry, 1))
                        }
                      }}
                    />
                    {submitted && pastEntryOnCreate && (
                      <p className="error">La fecha de entrada no puede estar en el pasado.</p>
                    )}
                  </div>
                  <div>
                    <label className="label" htmlFor="exit">
                      Fecha de salida *
                    </label>
                    <input
                      id="exit"
                      className="field tabular"
                      type="date"
                      min={addDaysUtc(form.entry || today, 1)}
                      value={form.exit}
                      onChange={(event) => update('exit', event.target.value)}
                    />
                    {submitted && form.exit && nights < 1 && (
                      <p className="error">La fecha de salida debe ser posterior a la entrada.</p>
                    )}
                  </div>
                  <div>
                    <label className="label">N° de noches</label>
                    <input className="field field-readonly tabular" readOnly value={nights} />
                  </div>
                  <div>
                    <label className="label">Total estimado</label>
                    <input
                      className="field field-readonly tabular font-semibold text-[var(--accent-blue)]"
                      readOnly
                      value={money(total)}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="label" htmlFor="observations">
                      Observaciones
                    </label>
                    <textarea
                      id="observations"
                      className="field"
                      rows="2"
                      value={form.observations}
                      onChange={(event) => update('observations', event.target.value)}
                      placeholder="Ej: llegada tardía, cama adicional, viaja con mascota..."
                    />
                  </div>
                  {modalError && (
                    <div className="toast-banner toast-error mb-0 md:col-span-2" role="alert">
                      <span className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>{modalError}</span>
                      </span>
                    </div>
                  )}
                  {submitted && invalid && !modalError && (
                    <p className="error md:col-span-2">
                      Completa todos los campos obligatorios con fechas válidas antes de continuar.
                    </p>
                  )}
                </div>
                <footer className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={close}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={saving}>
                    {saving ? 'Guardando...' : modal === 'new' ? 'Confirmar Reserva' : 'Guardar cambios'}
                  </button>
                </footer>
              </form>
            </section>
          </div>
        )}

        {modal === 'cancel' && (
          <div className="modal-backdrop" onClick={close} role="presentation">
            <section
              className="modal-panel"
              onClick={(event) => event.stopPropagation()}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="cancel-title"
            >
              <header className="modal-header">
                <h2
                  id="cancel-title"
                  className="flex items-center gap-2 text-lg font-semibold text-[var(--danger)]"
                >
                  <AlertTriangle className="h-5 w-5" />
                  <span>Anular Reserva</span>
                </h2>
                <button
                  type="button"
                  onClick={close}
                  className="btn-icon btn-icon-neutral p-1.5"
                  aria-label="Cerrar"
                >
                  <X className="h-4 w-4" />
                </button>
              </header>
              <form onSubmit={confirmCancel}>
                <div className="p-6">
                  <div className="badge-warning rounded-2xl p-4 text-sm">
                    El estado cambiará a <strong>Anulada</strong> y quedará registrado el motivo seleccionado.
                  </div>
                  <p className="tabular my-4 text-sm text-[var(--ink-primary)]">
                    Reserva seleccionada: <strong>#{selectedId}</strong>
                  </p>
                  <label className="label" htmlFor="reason">
                    Motivo de anulación
                  </label>
                  <select
                    id="reason"
                    className="field"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  >
                    <option value="">Sin motivo específico</option>
                    <option>Solicitud del huésped</option>
                    <option>Error en la reserva</option>
                    <option>Fuerza mayor</option>
                    <option>Otro</option>
                  </select>
                </div>
                <footer className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={close}>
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
