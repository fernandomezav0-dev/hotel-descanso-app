import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Mail,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { useHotel } from '../context/useHotel'

const emptyGuest = { name: '', paternal: '', maternal: '', dni: '', phone: '', email: '', status: 'Activo' }

function errorsFor(guest) {
  const errors = {}
  if (guest.name.trim().length < 3) errors.name = 'Mínimo 3 caracteres.'
  if (guest.paternal.trim().length < 3) errors.paternal = 'Mínimo 3 caracteres.'
  if (guest.maternal.trim().length < 3) errors.maternal = 'Mínimo 3 caracteres.'
  if (!/^\d{8}$/.test(guest.dni)) errors.dni = 'Debe tener 8 dígitos.'
  if (!/^\d{9}$/.test(guest.phone)) errors.phone = 'Debe tener 9 dígitos.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guest.email)) errors.email = 'Ingresa un correo válido.'
  return errors
}

export default function Guests() {
  const { guests, saveGuest, deleteGuest } = useHotel()
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [modal, setModal] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [notice, setNotice] = useState({ type: 'success', text: '' })
  const [form, setForm] = useState(emptyGuest)
  const [editingId, setEditingId] = useState(null)
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const errors = errorsFor(form)

  useEffect(() => {
    if (!modal && !deleteTarget) return undefined
    function onKey(event) {
      if (event.key === 'Escape') {
        close()
        setDeleteTarget(null)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [modal, deleteTarget])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return guests.filter((g) => {
      const full = `${g.name} ${g.paternal} ${g.maternal} ${g.dni} ${g.email}`.toLowerCase()
      return (!q || full.includes(q)) && (!statusFilter || g.status === statusFilter)
    })
  }, [guests, query, statusFilter])

  function close() {
    setModal(null)
    setForm(emptyGuest)
    setSubmitted(false)
  }

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function save(event) {
    event.preventDefault()
    setSubmitted(true)
    if (Object.keys(errors).length > 0 || saving) return
    setSaving(true)
    try {
      const msg = await saveGuest({ ...form, id: editingId })
      setNotice({ type: 'success', text: msg })
      close()
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'No se pudo guardar el huésped.' })
    } finally {
      setSaving(false)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || saving) return
    setSaving(true)
    try {
      const msg = await deleteGuest(deleteTarget.id)
      setNotice({ type: 'success', text: msg })
      setDeleteTarget(null)
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'No se pudo eliminar el huésped.' })
      setDeleteTarget(null)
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
            <Users className="h-6 w-6 text-[#0071e3]" strokeWidth={1.8} />
            <span>Huéspedes registrados</span>
          </h1>
          <span className="badge tabular bg-white text-[#6e6e73] shadow-2xs">{filtered.length} registros</span>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setEditingId(null)
            setForm(emptyGuest)
            setSubmitted(false)
            setModal('new')
          }}
        >
          <Plus className="h-4 w-4" />
          <span>Nuevo Huésped</span>
        </button>
      </div>

      <div className="mb-6 grid gap-2.5 md:grid-cols-12">
        <div className="relative md:col-span-6">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868b]" />
          <input
            className="field pl-10"
            placeholder="Buscar por nombre, DNI o correo..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <select
          className="field md:col-span-4"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
        >
          <option value="">Todos los estados</option>
          <option>Activo</option>
          <option>Hospedado</option>
        </select>
        <button
          type="button"
          className="btn btn-secondary md:col-span-2"
          onClick={() => {
            setQuery('')
            setStatusFilter('')
          }}
        >
          <RotateCcw className="h-4 w-4" />
          <span>Limpiar</span>
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="card p-10 text-center text-sm text-[#6e6e73]">
          No se encontraron huéspedes con los filtros actuales.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((guest) => (
            <article key={guest.id} className="card-interactive relative p-5">
              <div className="flex items-start gap-3 pr-16">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1d1d1f] text-xs font-semibold text-white">
                  {guest.name[0]}
                  {guest.paternal[0]}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate font-sans text-base font-semibold text-[#1d1d1f]">
                    {guest.name} {guest.paternal} {guest.maternal}
                  </h2>
                  <p className="tabular mt-1.5 flex items-center gap-1.5 text-xs text-[#6e6e73]">
                    <CreditCard className="h-3.5 w-3.5 shrink-0 text-[#0071e3]" />
                    <span>{guest.dni}</span>
                  </p>
                  <p className="tabular mt-1 flex items-center gap-1.5 text-xs text-[#6e6e73]">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-[#0071e3]" />
                    <span>{guest.phone}</span>
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 break-all text-xs text-[#6e6e73]">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-[#0071e3]" />
                    <span>{guest.email}</span>
                  </p>
                </div>
                <div className="absolute right-4 top-4 flex gap-1.5">
                  <button
                    type="button"
                    className="btn-icon border-black/10 bg-[#f5f5f7] p-1.5 text-[#1d1d1f] hover:bg-[#e8e8ed]"
                    aria-label={`Editar a ${guest.name}`}
                    onClick={() => {
                      setEditingId(guest.id)
                      setForm({
                        name: guest.name,
                        paternal: guest.paternal,
                        maternal: guest.maternal,
                        dni: guest.dni,
                        phone: guest.phone,
                        email: guest.email,
                        status: guest.status || 'Activo',
                      })
                      setSubmitted(false)
                      setModal('edit')
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    className="btn-icon border-red-200 bg-red-50 p-1.5 text-[#d70015] hover:bg-red-100"
                    aria-label={`Eliminar a ${guest.name}`}
                    onClick={() => setDeleteTarget(guest)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <footer className="mt-4 flex items-center justify-between border-t border-black/6 pt-3">
                <span
                  className={`badge ${
                    guest.status === 'Hospedado'
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {guest.status}
                </span>
                <small className="tabular text-xs text-[#6e6e73]">ID #{guest.id}</small>
              </footer>
            </article>
          ))}
        </div>
      )}

      {modal && (
        <div className="modal-backdrop" onClick={close} role="presentation">
          <section
            className="modal-panel"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="guest-title"
          >
            <header className="flex items-center justify-between border-b border-black/8 px-6 py-4">
              <h2 id="guest-title" className="text-lg font-semibold text-[#1d1d1f]">
                {modal === 'new' ? 'Registrar Huésped' : 'Editar Huésped'}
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
            <form onSubmit={save}>
              <div className="grid gap-4 p-6 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label className="label" htmlFor="name">
                    Nombres *
                  </label>
                  <input
                    id="name"
                    className="field"
                    value={form.name}
                    onChange={(event) => update('name', event.target.value)}
                    placeholder="Nombres completos"
                  />
                  {submitted && errors.name && <p className="error">{errors.name}</p>}
                </div>
                <div>
                  <label className="label" htmlFor="paternal">
                    Apellido paterno *
                  </label>
                  <input
                    id="paternal"
                    className="field"
                    value={form.paternal}
                    onChange={(event) => update('paternal', event.target.value)}
                  />
                  {submitted && errors.paternal && <p className="error">{errors.paternal}</p>}
                </div>
                <div>
                  <label className="label" htmlFor="maternal">
                    Apellido materno *
                  </label>
                  <input
                    id="maternal"
                    className="field"
                    value={form.maternal}
                    onChange={(event) => update('maternal', event.target.value)}
                  />
                  {submitted && errors.maternal && <p className="error">{errors.maternal}</p>}
                </div>
                <div>
                  <label className="label" htmlFor="dni">
                    DNI *
                  </label>
                  <input
                    id="dni"
                    className="field tabular"
                    value={form.dni}
                    maxLength="8"
                    inputMode="numeric"
                    onChange={(event) => update('dni', event.target.value.replace(/\D/g, '').slice(0, 8))}
                  />
                  {submitted && errors.dni && <p className="error">{errors.dni}</p>}
                </div>
                <div>
                  <label className="label" htmlFor="phone">
                    Teléfono *
                  </label>
                  <input
                    id="phone"
                    className="field tabular"
                    value={form.phone}
                    maxLength="9"
                    inputMode="numeric"
                    onChange={(event) => update('phone', event.target.value.replace(/\D/g, '').slice(0, 9))}
                  />
                  {submitted && errors.phone && <p className="error">{errors.phone}</p>}
                </div>
                <div className={modal === 'edit' ? '' : 'md:col-span-2'}>
                  <label className="label" htmlFor="email">
                    Correo electrónico *
                  </label>
                  <input
                    id="email"
                    className="field"
                    type="email"
                    value={form.email}
                    onChange={(event) => update('email', event.target.value)}
                    placeholder="ejemplo@correo.com"
                  />
                  {submitted && errors.email && <p className="error">{errors.email}</p>}
                </div>
                {modal === 'edit' && (
                  <div>
                    <label className="label" htmlFor="guest-status">
                      Estado
                    </label>
                    <select
                      id="guest-status"
                      className="field"
                      value={form.status}
                      onChange={(event) => update('status', event.target.value)}
                    >
                      <option>Activo</option>
                      <option>Hospedado</option>
                    </select>
                  </div>
                )}
              </div>
              <footer className="flex justify-end gap-2 border-t border-black/8 bg-[#f5f5f7]/70 px-6 py-4">
                <button type="button" className="btn btn-secondary" onClick={close}>
                  Cancelar
                </button>
                <button className="btn btn-primary" disabled={saving}>
                  {saving ? 'Guardando...' : modal === 'new' ? 'Registrar huésped' : 'Guardar cambios'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {deleteTarget && (
        <div className="modal-backdrop" onClick={() => setDeleteTarget(null)} role="presentation">
          <section
            className="modal-panel"
            onClick={(event) => event.stopPropagation()}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="del-guest-title"
          >
            <header className="flex items-center justify-between border-b border-black/8 px-6 py-4">
              <h2 id="del-guest-title" className="flex items-center gap-2 text-lg font-semibold text-[#d70015]">
                <AlertTriangle className="h-5 w-5" />
                <span>Eliminar huésped</span>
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
              ¿Seguro que deseas eliminar a{' '}
              <strong>
                {deleteTarget.name} {deleteTarget.paternal}
              </strong>{' '}
              (DNI {deleteTarget.dni})?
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
