import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  DoorOpen,
  Pencil,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { CardGridSkeleton } from '../components/Skeletons'
import { useHotel } from '../context/useHotel'
import { money, ROOM_STATUSES, ROOM_TYPES, roomStatusBadgeClass } from '../data'

const blankRoom = {
  number: '',
  type: 'Simple',
  price: '',
  capacity: '2',
  status: 'Disponible',
  description: '',
  amenities: [],
}
const amenityOptions = ['WiFi', 'Desayuno', 'TV', 'Minibar', 'Kit para mascota']

export default function RoomsAdmin() {
  const {
    adminRooms,
    adminRoomsLoading,
    refreshAdminRooms,
    saveRoom,
    deleteRoom,
  } = useHotel()
  const [form, setForm] = useState(blankRoom)
  const [editingId, setEditingId] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState({ type: 'success', text: '' })
  const [saving, setSaving] = useState(false)
  const numberRef = useRef(null)

  useEffect(() => {
    refreshAdminRooms().catch((err) => {
      setNotice({ type: 'error', text: err.message || 'No se pudieron cargar las habitaciones.' })
    })
  }, [refreshAdminRooms])

  useEffect(() => {
    if (!deleteTarget) return undefined
    function onKey(event) {
      if (event.key === 'Escape') setDeleteTarget(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [deleteTarget])

  const filteredRooms = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return adminRooms
    return adminRooms.filter(
      (r) =>
        r.number.toLowerCase().includes(q) ||
        r.type.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q),
    )
  }, [adminRooms, query])

  function edit(room) {
    setEditingId(room.id)
    setForm({
      number: room.number,
      type: room.type,
      price: String(room.price),
      capacity: String(room.capacity ?? 2),
      status: room.status,
      description: room.description || '',
      amenities: Array.isArray(room.amenities) ? [...room.amenities] : [],
    })
    numberRef.current?.focus()
  }

  function reset() {
    setForm(blankRoom)
    setEditingId(null)
  }

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    try {
      const status = editingId ? form.status : form.status || 'Disponible'
      const msg = await saveRoom({
        id: editingId,
        number: form.number.trim(),
        type: form.type,
        price: Number(form.price),
        capacity: Number(form.capacity || 2),
        status,
        description: form.description.trim(),
        amenities: form.amenities,
      })
      setNotice({ type: 'success', text: msg })
      reset()
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'No se pudo guardar la habitación.' })
    } finally {
      setSaving(false)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || saving) return
    setSaving(true)
    try {
      const deletedId = deleteTarget.id
      const msg = await deleteRoom(deletedId)
      if (editingId === deletedId) reset()
      setNotice({ type: 'success', text: msg })
      setDeleteTarget(null)
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'No se pudo eliminar la habitación.' })
      setDeleteTarget(null)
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
              aria-label="Cerrar aviso"
              className="rounded-full p-1 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {adminRoomsLoading && adminRooms.length === 0 ? (
          <CardGridSkeleton count={6} />
        ) : (
          <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h1 className="section-heading text-2xl sm:text-3xl">
                  <DoorOpen className="h-6 w-6 text-[var(--accent-blue)]" strokeWidth={1.8} />
                  <span>Gestión de habitaciones</span>
                </h1>
                <span className="badge badge-neutral tabular">{adminRooms.length} total</span>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
                <input
                  className="field pl-10"
                  placeholder="Filtrar por número o tipo..."
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
            </div>

            <div className="grid items-start gap-6 lg:grid-cols-3">
              <form onSubmit={submit} className="card space-y-4 p-6 lg:col-span-1">
                <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
                  {editingId ? 'Editar habitación' : 'Registrar habitación'}
                </h2>
                <div>
                  <label className="label" htmlFor="room-number">
                    Número *
                  </label>
                  <input
                    ref={numberRef}
                    id="room-number"
                    className="field tabular"
                    required
                    maxLength="8"
                    placeholder="Ej: 401"
                    value={form.number}
                    onChange={(event) => setForm({ ...form, number: event.target.value })}
                  />
                </div>
                <div>
                  <label className="label" htmlFor="room-type">
                    Tipo *
                  </label>
                  <select
                    id="room-type"
                    className="field"
                    value={form.type}
                    onChange={(event) => setForm({ ...form, type: event.target.value })}
                  >
                    {ROOM_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label" htmlFor="room-price">
                      Precio / noche (S/) *
                    </label>
                    <input
                      id="room-price"
                      className="field tabular"
                      type="number"
                      min="1"
                      step="0.01"
                      placeholder="150.00"
                      required
                      value={form.price}
                      onChange={(event) => setForm({ ...form, price: event.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="room-capacity">
                      Capacidad *
                    </label>
                    <input
                      id="room-capacity"
                      className="field tabular"
                      type="number"
                      min="1"
                      max="20"
                      required
                      value={form.capacity}
                      onChange={(event) => setForm({ ...form, capacity: event.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="room-status">
                    Estado
                  </label>
                  <select
                    id="room-status"
                    className="field"
                    value={form.status}
                    onChange={(event) => setForm({ ...form, status: event.target.value })}
                  >
                    {ROOM_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="room-description">
                    Descripción
                  </label>
                  <textarea
                    id="room-description"
                    className="field"
                    rows="2"
                    value={form.description}
                    onChange={(event) => setForm({ ...form, description: event.target.value })}
                  />
                </div>
                <fieldset>
                  <legend className="label">Servicios incluidos</legend>
                  <div className="grid grid-cols-2 gap-2 text-sm text-[var(--ink-primary)]">
                    {amenityOptions.map((amenity) => (
                      <label key={amenity} className="flex cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          className="accent-[var(--accent-blue)]"
                          checked={form.amenities.includes(amenity)}
                          onChange={(event) =>
                            setForm({
                              ...form,
                              amenities: event.target.checked
                                ? [...form.amenities, amenity]
                                : form.amenities.filter((item) => item !== amenity),
                            })
                          }
                        />
                        <span>{amenity}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="flex gap-2 pt-1">
                  <button type="submit" className="btn btn-primary flex-1" disabled={saving}>
                    {saving ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Registrar'}
                  </button>
                  {editingId && (
                    <button type="button" className="btn btn-secondary" onClick={reset}>
                      Cancelar
                    </button>
                  )}
                </div>
              </form>

              <div className="space-y-3 lg:col-span-2">
                {filteredRooms.length === 0 && (
                  <p className="card p-8 text-center text-sm text-[var(--ink-secondary)]">
                    No hay habitaciones registradas.
                  </p>
                )}
                {filteredRooms.map((room) => (
                  <article
                    key={room.id}
                    className="card-interactive flex flex-wrap items-center justify-between gap-4 p-5"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-lg font-semibold text-[var(--ink-primary)]">
                          Habitación {room.number} — {room.type}
                        </h2>
                        <span className={`badge ${roomStatusBadgeClass(room.status)}`}>
                          {room.status}
                        </span>
                      </div>
                      <p className="tabular mt-1 flex flex-wrap items-center gap-2 text-sm text-[var(--ink-secondary)]">
                        <strong className="text-[var(--ink-primary)]">{money(room.price)}</strong> / noche ·
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3.5 w-3.5 text-[var(--accent-blue)]" />
                          {room.capacity ?? 2} pers.
                        </span>
                        · {room.description || 'Sin descripción'}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {Array.isArray(room.amenities) && room.amenities.length > 0 ? (
                          room.amenities.map((a) => (
                            <span
                              key={a}
                              className="rounded-full bg-[var(--surface-canvas)] px-2.5 py-0.5 text-xs font-medium text-[var(--ink-primary)]"
                            >
                              {a}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-[var(--ink-muted)]">
                            Sin servicios registrados
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" className="btn btn-secondary" onClick={() => edit(room)}>
                        <Pencil className="h-4 w-4" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={() => setDeleteTarget(room)}
                      >
                        <Trash2 className="h-4 w-4" />
                        <span>Eliminar</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </>
        )}

        {deleteTarget && (
          <div
            className="modal-backdrop"
            onClick={() => setDeleteTarget(null)}
            role="presentation"
          >
            <section
              className="modal-panel"
              onClick={(event) => event.stopPropagation()}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="del-room-title"
            >
              <header className="modal-header">
                <h2
                  id="del-room-title"
                  className="flex items-center gap-2 text-lg font-semibold text-[var(--danger)]"
                >
                  <AlertTriangle className="h-5 w-5" />
                  <span>Eliminar habitación</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="btn-icon btn-icon-neutral p-1.5"
                  aria-label="Cerrar"
                >
                  <X className="h-4 w-4" />
                </button>
              </header>
              <div className="p-6 text-sm text-[var(--ink-primary)]">
                ¿Seguro que deseas eliminar la habitación <strong>#{deleteTarget.number}</strong> (
                {deleteTarget.type})?
              </div>
              <footer className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setDeleteTarget(null)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={saving}
                  onClick={confirmDelete}
                >
                  {saving ? 'Eliminando...' : 'Eliminar'}
                </button>
              </footer>
            </section>
          </div>
        )}
      </section>
    </div>
  )
}
