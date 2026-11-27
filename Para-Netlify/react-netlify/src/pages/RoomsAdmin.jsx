import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  DoorOpen,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { money } from '../data'
import { useHotel } from '../context/useHotel'

const blankRoom = {
  number: '',
  type: 'Simple',
  price: '',
  status: 'Disponible',
  available: true,
  description: '',
  amenities: [],
}
const amenityOptions = ['WiFi', 'Desayuno', 'TV', 'Minibar', 'Kit para mascota']

export default function RoomsAdmin() {
  const { rooms, saveRoom, deleteRoom } = useHotel()
  const [form, setForm] = useState(blankRoom)
  const [editingId, setEditingId] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState({ type: 'success', text: '' })
  const [saving, setSaving] = useState(false)
  const numberRef = useRef(null)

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
    if (!q) return rooms
    return rooms.filter(
      (r) =>
        r.number.toLowerCase().includes(q) ||
        r.type.toLowerCase().includes(q) ||
        r.status.toLowerCase().includes(q),
    )
  }, [rooms, query])

  function edit(room) {
    setEditingId(room.id)
    setForm({ ...room, price: String(room.price), amenities: [...room.amenities] })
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
      const available = form.status === 'Disponible'
      const msg = await saveRoom({
        ...form,
        id: editingId,
        number: form.number.trim(),
        price: Number(form.price),
        available,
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
    <div className="min-h-[80vh] bg-[#f5f5f7] py-10">
    <section className="container-hotel">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="section-heading text-2xl sm:text-3xl">
            <DoorOpen className="h-6 w-6 text-[#0071e3]" strokeWidth={1.8} />
            <span>Gestión de habitaciones</span>
          </h1>
          <span className="badge tabular bg-white text-[#6e6e73] shadow-2xs">{rooms.length} total</span>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868b]" />
          <input
            className="field pl-10"
            placeholder="Filtrar por número o tipo..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>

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
            className="rounded-full p-1 hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <form onSubmit={submit} className="card space-y-4 p-6 lg:col-span-1">
          <h2 className="text-lg font-semibold text-[#1d1d1f]">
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
              <option>Simple</option>
              <option>Doble</option>
              <option>Suite</option>
              <option>Pet-friendly</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="room-price">
              Precio por noche (S/) *
            </label>
            <input
              id="room-price"
              className="field tabular"
              type="number"
              min="1"
              step="0.01"
              placeholder="Ej: 150.00"
              required
              value={form.price}
              onChange={(event) => setForm({ ...form, price: event.target.value })}
            />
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
              <option>Disponible</option>
              <option>Ocupada</option>
              <option>Mantenimiento</option>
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
            <div className="grid grid-cols-2 gap-2 text-sm text-[#1d1d1f]">
              {amenityOptions.map((amenity) => (
                <label key={amenity} className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    className="accent-[#0071e3]"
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
            <button className="btn btn-primary flex-1" disabled={saving}>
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
            <p className="card p-8 text-center text-sm text-[#6e6e73]">No hay habitaciones registradas.</p>
          )}
          {filteredRooms.map((room) => (
            <article
              key={room.id}
              className="card-interactive flex flex-wrap items-center justify-between gap-4 p-5"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-lg font-semibold text-[#1d1d1f]">
                    Habitación {room.number} — {room.type}
                  </h2>
                  <span
                    className={`badge ${
                      room.status === 'Disponible'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {room.status}
                  </span>
                </div>
                <p className="tabular mt-1 text-sm text-[#6e6e73]">
                  <strong className="text-[#1d1d1f]">{money(room.price)}</strong> / noche ·{' '}
                  {room.description || 'Sin descripción'}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {room.amenities.length > 0 ? (
                    room.amenities.map((a) => (
                      <span
                        key={a}
                        className="rounded-full bg-[#f5f5f7] px-2.5 py-0.5 text-xs font-medium text-[#1d1d1f]"
                      >
                        {a}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-[#86868b]">Sin servicios registrados</span>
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

      {deleteTarget && (
        <div className="modal-backdrop" onClick={() => setDeleteTarget(null)} role="presentation">
          <section
            className="modal-panel"
            onClick={(event) => event.stopPropagation()}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="del-room-title"
          >
            <header className="flex items-center justify-between border-b border-black/8 px-6 py-4">
              <h2 id="del-room-title" className="flex items-center gap-2 text-lg font-semibold text-[#d70015]">
                <AlertTriangle className="h-5 w-5" />
                <span>Eliminar habitación</span>
              </h2>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-full bg-[#f5f5f7] p-1.5 text-[#6e6e73] hover:bg-[#e8e8ed]"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="p-6 text-sm text-[#1d1d1f]">
              ¿Seguro que deseas eliminar la habitación <strong>#{deleteTarget.number}</strong> ({deleteTarget.type})?
            </div>
            <footer className="flex justify-end gap-2 border-t border-black/8 bg-[#f5f5f7]/70 px-6 py-4">
              <button type="button" className="btn btn-secondary" onClick={() => setDeleteTarget(null)}>
                Cancelar
              </button>
              <button type="button" className="btn btn-danger" disabled={saving} onClick={confirmDelete}>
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
