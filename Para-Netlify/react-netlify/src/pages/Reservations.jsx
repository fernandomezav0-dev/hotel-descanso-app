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
import { formatDate, money, nightsBetween } from '../data'
import { useHotel } from '../context/useHotel'

const emptyForm = { guest: '', roomId: '0', status: 'Confirmada', entry: '', exit: '', observations: '' }

export default function Reservations() {
  const { reservations, rooms, guestNames, saveReservation, cancelReservation } = useHotel()
  const [searchParams, setSearchParams] = useSearchParams()
  const initialStatus = searchParams.get('status') || ''
  const shouldOpenNew = searchParams.get('new') === '1'
  const preselectedRoom = searchParams.get('roomId') || '0'
  const preselectedEntry = searchParams.get('entry') || ''

  const [guestFilter, setGuestFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState(initialStatus)
  const [typeFilter, setTypeFilter] = useState('')
  const [modal, setModal] = useState(() => (shouldOpenNew ? 'new' : null))
  const [notice, setNotice] = useState({ type: 'success', text: '' })
  const [selectedId, setSelectedId] = useState(null)
  const [form, setForm] = useState(() =>
    shouldOpenNew
      ? { ...emptyForm, roomId: preselectedRoom, entry: preselectedEntry }
      : emptyForm,
  )
  const [reason, setReason] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (searchParams.get('new') === '1' || searchParams.get('roomId') || searchParams.get('entry')) {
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
      reservations.filter(
        (item) =>
          item.guest.toLowerCase().includes(guestFilter.toLowerCase()) &&
          (!statusFilter || item.status === statusFilter) &&
          (!typeFilter || item.type === typeFilter),
      ),
    [reservations, guestFilter, statusFilter, typeFilter],
  )

  const nights = nightsBetween(form.entry, form.exit)
  const room = rooms.find((item) => item.id === Number(form.roomId))
  const total = nights * (room?.price ?? 0)
  const invalid = !form.guest || !room || nights < 1

  const roomOptions = useMemo(
    () => rooms.filter((item) => item.status === 'Disponible' || item.id === Number(form.roomId)),
    [rooms, form.roomId],
  )

  function close() {
    setModal(null)
    setSubmitted(false)
  }

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  function openNew() {
    setSelectedId(null)
    setForm(emptyForm)
    setSubmitted(false)
    setModal('new')
  }

  function openEdit(item) {
    const match = rooms.find((value) => value.number === item.room)
    setSelectedId(item.id)
    setForm({
      guest: item.guest,
      roomId: String(match?.id ?? 0),
      status: item.status === 'Anulada' ? 'Pendiente' : item.status,
      entry: item.entry,
      exit: item.exit,
      observations: item.observations || '',
    })
    setSubmitted(false)
    setModal('edit')
  }

  async function save(event) {
    event.preventDefault()
    setSubmitted(true)
    if (invalid || saving) return
    setSaving(true)
    try {
      const msg = await saveReservation({
        id: selectedId,
        roomId: room.id,
        guest: form.guest,
        room: room.number,
        type: room.type,
        entry: form.entry,
        exit: form.exit,
        nights,
        total,
        status: modal === 'new' ? 'Confirmada' : form.status,
        price: room.price,
        observations: form.observations.trim(),
      })
      setNotice({ type: 'success', text: msg })
      close()
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'No se pudo guardar la reserva.' })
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
    <div className="min-h-[80vh] bg-[#f5f5f7] py-10">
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
            className="rounded-full p-1 hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="section-heading text-2xl sm:text-3xl">
            <CalendarCheck className="h-6 w-6 text-[#0071e3]" strokeWidth={1.8} />
            <span>Listado de Reservas</span>
          </h1>
          <span className="badge tabular bg-white text-[#6e6e73] shadow-2xs">{filtered.length} registros</span>
        </div>
        <button type="button" className="btn btn-primary" onClick={openNew}>
          <Plus className="h-4 w-4" />
          <span>Nueva Reserva</span>
        </button>
      </div>

      <div className="mb-5 grid gap-2.5 md:grid-cols-12">
        <div className="relative md:col-span-4">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868b]" />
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
          <option>Pendiente</option>
          <option>Confirmada</option>
          <option>Anulada</option>
        </select>
        <select
          className="field md:col-span-3"
          value={typeFilter}
          onChange={(event) => setTypeFilter(event.target.value)}
        >
          <option value="">Todos los tipos</option>
          <option>Simple</option>
          <option>Doble</option>
          <option>Suite</option>
          <option>Pet-friendly</option>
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

      <div className="card overflow-x-auto shadow-[0_8px_28px_-14px_rgba(0,0,0,0.08)]">
        <table className="w-full min-w-[920px] border-collapse text-left text-sm">
          <thead className="border-b border-black/8 bg-[#fbfbfd] text-[#6e6e73]">
            <tr>
              {['#', 'Huésped', 'Habitación', 'Entrada', 'Salida', 'Noches', 'Total', 'Estado', 'Notas', 'Acciones'].map(
                (heading) => (
                  <th key={heading} className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wide">
                    {heading}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-black/6">
            {filtered.length === 0 && (
              <tr>
                <td colSpan="10" className="p-10 text-center text-[#6e6e73]">
                  No hay reservas que coincidan con los filtros seleccionados.
                </td>
              </tr>
            )}
            {filtered.map((item) => (
              <tr
                key={item.id}
                className="bg-white transition-colors duration-150 hover:bg-[#f5f5f7]/70"
              >
                <td className="tabular px-4 py-3.5 text-[#6e6e73]">#{item.id}</td>
                <td className="px-4 py-3.5 font-medium text-[#1d1d1f]">{item.guest}</td>
                <td className="px-4 py-3.5 text-[#1d1d1f]">
                  <span className="font-medium">{item.room}</span> — {item.type}
                </td>
                <td className="tabular px-4 py-3.5 text-[#6e6e73]">{formatDate(item.entry)}</td>
                <td className="tabular px-4 py-3.5 text-[#6e6e73]">{formatDate(item.exit)}</td>
                <td className="tabular px-4 py-3.5 text-[#1d1d1f]">{item.nights}</td>
                <td className="tabular whitespace-nowrap px-4 py-3.5 font-semibold text-[#1d1d1f]">{money(item.total)}</td>
                <td className="px-4 py-3.5">
                  <span
                    className={`badge ${
                      item.status === 'Confirmada'
                        ? 'bg-emerald-50 text-emerald-700'
                        : item.status === 'Anulada'
                          ? 'bg-red-50 text-[#d70015]'
                          : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {item.status}
                  </span>
                </td>
                <td className="max-w-[180px] truncate px-4 py-3.5 text-xs text-[#6e6e73]" title={item.cancelReason || item.observations || ''}>
                  {item.status === 'Anulada' && item.cancelReason
                    ? `Motivo: ${item.cancelReason}`
                    : item.observations || '—'}
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      className="btn-icon border-black/10 bg-[#f5f5f7] p-1.5 text-[#1d1d1f] hover:bg-[#e8e8ed]"
                      disabled={item.status === 'Anulada'}
                      onClick={() => openEdit(item)}
                      aria-label={`Editar reserva #${item.id}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className="btn-icon border-red-200 bg-red-50 p-1.5 text-[#d70015] hover:bg-red-100"
                      disabled={item.status === 'Anulada'}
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

      {(modal === 'new' || modal === 'edit') && (
        <div className="modal-backdrop" onClick={close} role="presentation">
          <section
            className="modal-panel max-w-3xl"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="reservation-title"
          >
            <header className="flex items-center justify-between border-b border-black/8 px-6 py-4">
              <h2 id="reservation-title" className="text-lg font-semibold text-[#1d1d1f]">
                {modal === 'new' ? 'Nueva Reserva' : `Editar Reserva #${selectedId}`}
              </h2>
              <button
                type="button"
                onClick={close}
                className="rounded-full bg-[#f5f5f7] p-1.5 text-[#6e6e73] hover:bg-[#e8e8ed] hover:text-[#1d1d1f]"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <form onSubmit={save}>
              <div className="grid gap-4 p-6 md:grid-cols-2">
                <div>
                  <label className="label" htmlFor="guest">
                    Huésped *
                  </label>
                  <select
                    id="guest"
                    className="field"
                    value={form.guest}
                    onChange={(event) => update('guest', event.target.value)}
                  >
                    <option value="">Seleccionar huésped...</option>
                    {guestNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="room">
                    Habitación disponible *
                  </label>
                  <select
                    id="room"
                    className="field"
                    value={form.roomId}
                    onChange={(event) => update('roomId', event.target.value)}
                  >
                    <option value="0">Seleccionar habitación...</option>
                    {roomOptions.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.number} — {item.type} ({item.status}) — S/ {item.price}
                      </option>
                    ))}
                  </select>
                </div>
                {modal === 'edit' && (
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
                      <option>Pendiente</option>
                      <option>Confirmada</option>
                    </select>
                  </div>
                )}
                <div>
                  <label className="label" htmlFor="entry">
                    Fecha de entrada *
                  </label>
                  <input
                    id="entry"
                    className="field"
                    type="date"
                    value={form.entry}
                    onChange={(event) => update('entry', event.target.value)}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="exit">
                    Fecha de salida *
                  </label>
                  <input
                    id="exit"
                    className="field"
                    type="date"
                    value={form.exit}
                    onChange={(event) => update('exit', event.target.value)}
                  />
                  {submitted && form.exit && nights < 1 && (
                    <p className="error">La fecha de salida debe ser posterior a la entrada.</p>
                  )}
                </div>
                <div>
                  <label className="label">N° de noches</label>
                  <input className="field tabular bg-[#f5f5f7]" readOnly value={nights} />
                </div>
                <div>
                  <label className="label">Total estimado</label>
                  <input className="field tabular bg-[#f5f5f7] font-semibold text-[#0071e3]" readOnly value={money(total)} />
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
                {submitted && invalid && (
                  <p className="error md:col-span-2">Completa todos los campos obligatorios antes de continuar.</p>
                )}
              </div>
              <footer className="flex justify-end gap-2 border-t border-black/8 bg-[#f5f5f7]/70 px-6 py-4">
                <button type="button" className="btn btn-secondary" onClick={close}>
                  Cancelar
                </button>
                <button className="btn btn-primary" disabled={saving}>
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
            <header className="flex items-center justify-between border-b border-black/8 px-6 py-4">
              <h2 id="cancel-title" className="flex items-center gap-2 text-lg font-semibold text-[#d70015]">
                <AlertTriangle className="h-5 w-5" />
                <span>Anular Reserva</span>
              </h2>
              <button
                type="button"
                onClick={close}
                className="rounded-full bg-[#f5f5f7] p-1.5 text-[#6e6e73] hover:bg-[#e8e8ed]"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <form onSubmit={confirmCancel}>
              <div className="p-6">
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                  El estado cambiará a <strong>Anulada</strong> y quedará registrado el motivo seleccionado.
                </div>
                <p className="tabular my-4 text-sm text-[#1d1d1f]">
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
              <footer className="flex justify-end gap-2 border-t border-black/8 bg-[#f5f5f7]/70 px-6 py-4">
                <button type="button" className="btn btn-secondary" onClick={close}>
                  Volver
                </button>
                <button className="btn btn-danger" disabled={saving}>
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
