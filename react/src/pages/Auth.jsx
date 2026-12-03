import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  CalendarCheck,
  KeyRound,
  LogIn,
  UserPlus,
} from 'lucide-react'
import { PageSkeleton } from '../components/Skeletons'
import { useHotel } from '../context/useHotel'
import { formatDate, money, nightsBetween } from '../data'
import { buildAdminReservationPrefillUrl } from '../utils/booking'

const emptyRegisterForm = {
  name: '',
  paternal: '',
  maternal: '',
  dni: '',
  phone: '',
  email: '',
  password: '',
}

const ADMIN_ROUTES = ['/admin', '/reservas', '/huespedes', '/habitaciones-admin', '/rendimiento']

function hasControlChars(value) {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

function resolveSafeRedirect(nextParam, role) {
  if (
    nextParam &&
    !hasControlChars(nextParam) &&
    nextParam.startsWith('/') &&
    !nextParam.startsWith('//') &&
    !nextParam.startsWith('/\\')
  ) {
    const nextPath = nextParam.split('?')[0].split('#')[0]
    if (nextPath === '/ingresar' || nextPath.startsWith('/ingresar/')) {
      return role === 'admin' ? '/admin' : '/mis-reservas'
    }
    const isAdminTarget = ADMIN_ROUTES.some(
      (prefix) => nextPath === prefix || nextPath.startsWith(`${prefix}/`),
    )
    if (isAdminTarget && role !== 'admin') {
      return '/mis-reservas'
    }
    return nextParam
  }
  return role === 'admin' ? '/admin' : '/mis-reservas'
}

export default function Auth() {
  const {
    user,
    authenticated,
    authLoading,
    loggingOut,
    bookingDraft,
    clearDraft,
    login,
    register,
    createMyReservation,
  } = useHotel()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const nextParam = searchParams.get('next') || ''
  const isConfirmBookingFlow = nextParam === 'confirm-booking' && Boolean(bookingDraft)

  const [tab, setTab] = useState('login')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [regForm, setRegForm] = useState(emptyRegisterForm)
  const [error, setError] = useState('')
  const [conflictError, setConflictError] = useState('')
  const [loading, setLoading] = useState(false)
  const [redirecting, setRedirecting] = useState(false)
  const [bookingCompleted, setBookingCompleted] = useState(false)
  const autoSubmittedRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    if (authLoading || loggingOut || !authenticated || !user) return
    if (!isConfirmBookingFlow || !bookingDraft) return
    if (autoSubmittedRef.current) return

    autoSubmittedRef.current = true
    const draftSnapshot = { ...bookingDraft }

    ;(async () => {
      if (user.role === 'admin') {
        const target = buildAdminReservationPrefillUrl(draftSnapshot)
        if (!mountedRef.current) return
        setBookingCompleted(true)
        clearDraft()
        navigate(target, { replace: true })
        return
      }

      try {
        const res = await createMyReservation({
          roomId: draftSnapshot.roomId,
          entry: draftSnapshot.entry,
          exit: draftSnapshot.exit,
          observations: draftSnapshot.observations || '',
        })
        if (!mountedRef.current) return
        setBookingCompleted(true)
        clearDraft()
        const reservationId = res?.reservation?.id
        const notice = reservationId
          ? `Reserva #${reservationId} confirmada correctamente.`
          : 'Reserva confirmada correctamente.'
        navigate('/mis-reservas', {
          replace: true,
          state: { notice },
        })
      } catch (err) {
        if (!mountedRef.current) return
        setConflictError(
          err.message || 'No se pudo confirmar la reserva con las fechas seleccionadas.',
        )
      }
    })()
  }, [
    authLoading,
    loggingOut,
    authenticated,
    user,
    isConfirmBookingFlow,
    bookingDraft,
    clearDraft,
    createMyReservation,
    navigate,
  ])

  if (authLoading || loggingOut) {
    return <PageSkeleton />
  }

  if (
    authenticated &&
    !isConfirmBookingFlow &&
    !conflictError &&
    !bookingCompleted &&
    !redirecting
  ) {
    return <Navigate to={resolveSafeRedirect(nextParam, user?.role)} replace />
  }

  if (
    authenticated &&
    (isConfirmBookingFlow || bookingCompleted || redirecting) &&
    !conflictError
  ) {
    return <PageSkeleton />
  }

  const draftNights = bookingDraft ? nightsBetween(bookingDraft.entry, bookingDraft.exit) : 0
  const draftTotal = bookingDraft ? draftNights * Number(bookingDraft.price || 0) : 0

  async function handleLoginSubmit(event) {
    event.preventDefault()
    if (loading) return
    setLoading(true)
    setError('')
    try {
      const loggedUser = await login(identifier.trim(), password)
      if (!loggedUser) {
        setError('Credenciales inválidas.')
        return
      }
      if (!isConfirmBookingFlow) {
        setRedirecting(true)
        navigate(resolveSafeRedirect(nextParam, loggedUser.role), { replace: true })
      }
    } catch (err) {
      setError(err.message || 'Credenciales inválidas.')
    } finally {
      setLoading(false)
    }
  }

  async function handleRegisterSubmit(event) {
    event.preventDefault()
    if (loading) return
    setError('')

    if (regForm.name.trim().length < 2) {
      setError('Ingresa tus nombres (mínimo 2 caracteres).')
      return
    }
    if (regForm.paternal.trim().length < 2 || regForm.maternal.trim().length < 2) {
      setError('Ingresa tus apellidos paterno y materno.')
      return
    }
    if (!/^\d{8}$/.test(regForm.dni)) {
      setError('El DNI debe tener exactamente 8 dígitos.')
      return
    }
    if (!/^\d{9}$/.test(regForm.phone)) {
      setError('El teléfono debe tener exactamente 9 dígitos.')
      return
    }
    if (regForm.password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.')
      return
    }

    setLoading(true)
    try {
      const registeredUser = await register({
        name: regForm.name.trim(),
        paternal: regForm.paternal.trim(),
        maternal: regForm.maternal.trim(),
        dni: regForm.dni.trim(),
        phone: regForm.phone.trim(),
        email: regForm.email.trim(),
        password: regForm.password,
      })
      if (!isConfirmBookingFlow) {
        setRedirecting(true)
        navigate(resolveSafeRedirect(nextParam, registeredUser?.role), { replace: true })
      }
    } catch (err) {
      setError(err.message || 'No se pudo crear la cuenta.')
    } finally {
      setLoading(false)
    }
  }

  function updateReg(field, value) {
    setRegForm((current) => ({ ...current, [field]: value }))
  }

  return (
    <section className="surface-canvas flex min-h-[78vh] items-center justify-center px-4 py-14">
      <div className="w-full max-w-lg space-y-5">
        {isConfirmBookingFlow && bookingDraft && (
          <div className="card p-5" data-testid="pending-booking-summary">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-canvas)] text-[var(--accent-blue)]">
                  <CalendarCheck className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-blue)]">
                    Reserva pendiente
                  </p>
                  <h2 className="text-base font-semibold text-[var(--ink-primary)]">
                    Habitación {bookingDraft.roomNumber} — {bookingDraft.roomType}
                  </h2>
                </div>
              </div>
              <strong className="tabular text-base font-semibold text-[var(--accent-blue)]">
                Total: {money(draftTotal)}
              </strong>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--ink-secondary)]">
              <span className="tabular">
                {formatDate(bookingDraft.entry)} → {formatDate(bookingDraft.exit)} · {draftNights}{' '}
                {draftNights === 1 ? 'noche' : 'noches'}
              </span>
              <Link
                to="/#habitaciones"
                className="font-medium text-[var(--accent-blue)] hover:underline"
              >
                Cambiar fechas o habitación
              </Link>
            </div>
          </div>
        )}

        {conflictError ? (
          <div className="card p-8" role="alert">
            <div className="toast-banner toast-error mb-5">
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{conflictError}</span>
              </span>
            </div>
            <p className="mb-6 text-sm text-[var(--ink-secondary)]">
              Tu sesión ya está activa. Puedes elegir nuevas fechas disponibles o revisar tus reservas actuales.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to="/#habitaciones" className="btn btn-primary flex-1">
                Elegir otras fechas
              </Link>
              <Link to="/mis-reservas" className="btn btn-secondary flex-1">
                Ver mis reservas
              </Link>
            </div>
          </div>
        ) : (
          <div className="card p-8">
            <div className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-canvas)] text-[var(--accent-blue)]">
              {tab === 'login' ? <KeyRound className="h-5 w-5" /> : <UserPlus className="h-5 w-5" />}
            </div>

            <h1 className="text-2xl font-semibold text-[var(--ink-primary)]">
              {tab === 'login' ? 'Iniciar sesión' : 'Crear cuenta de huésped'}
            </h1>
            <p className="mt-1.5 mb-5 text-sm text-[var(--ink-secondary)]">
              {isConfirmBookingFlow
                ? 'Inicia sesión o regístrate para confirmar tu reserva automáticamente.'
                : 'Accede con tu cuenta para gestionar tus reservas.'}
            </p>

            <div
              className="mb-6 grid grid-cols-2 gap-1.5 rounded-full bg-[var(--surface-canvas)] p-1"
              role="tablist"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'login'}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                  tab === 'login'
                    ? 'bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
                onClick={() => {
                  setTab('login')
                  setError('')
                }}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'register'}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                  tab === 'register'
                    ? 'bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
                onClick={() => {
                  setTab('register')
                  setError('')
                }}
              >
                Crear cuenta
              </button>
            </div>

            {tab === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="label" htmlFor="auth-identifier">
                    Correo electrónico o usuario
                  </label>
                  <input
                    id="auth-identifier"
                    className="field"
                    autoComplete="username"
                    value={identifier}
                    onChange={(event) => setIdentifier(event.target.value)}
                    placeholder="tu@correo.com"
                    required
                  />
                </div>
                <div>
                  <label className="label" htmlFor="auth-password">
                    Contraseña
                  </label>
                  <input
                    id="auth-password"
                    className="field"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </div>
                {error && (
                  <p className="error" role="alert">
                    {error}
                  </p>
                )}
                <button type="submit" className="btn btn-primary w-full py-3" disabled={loading}>
                  <LogIn className="h-4 w-4" />
                  <span>{loading ? 'Verificando...' : 'Ingresar'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="label" htmlFor="reg-name">
                      Nombres *
                    </label>
                    <input
                      id="reg-name"
                      className="field"
                      value={regForm.name}
                      onChange={(event) => updateReg('name', event.target.value)}
                      placeholder="Nombres completos"
                      required
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="reg-paternal">
                      Apellido paterno *
                    </label>
                    <input
                      id="reg-paternal"
                      className="field"
                      value={regForm.paternal}
                      onChange={(event) => updateReg('paternal', event.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="reg-maternal">
                      Apellido materno *
                    </label>
                    <input
                      id="reg-maternal"
                      className="field"
                      value={regForm.maternal}
                      onChange={(event) => updateReg('maternal', event.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="reg-dni">
                      DNI *
                    </label>
                    <input
                      id="reg-dni"
                      className="field tabular"
                      maxLength="8"
                      inputMode="numeric"
                      value={regForm.dni}
                      onChange={(event) =>
                        updateReg('dni', event.target.value.replace(/\D/g, '').slice(0, 8))
                      }
                      placeholder="8 dígitos"
                      required
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="reg-phone">
                      Teléfono *
                    </label>
                    <input
                      id="reg-phone"
                      className="field tabular"
                      maxLength="9"
                      inputMode="numeric"
                      value={regForm.phone}
                      onChange={(event) =>
                        updateReg('phone', event.target.value.replace(/\D/g, '').slice(0, 9))
                      }
                      placeholder="9 dígitos"
                      required
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label" htmlFor="reg-email">
                      Correo electrónico *
                    </label>
                    <input
                      id="reg-email"
                      className="field"
                      type="email"
                      autoComplete="email"
                      value={regForm.email}
                      onChange={(event) => updateReg('email', event.target.value)}
                      placeholder="ejemplo@correo.com"
                      required
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label" htmlFor="reg-password">
                      Contraseña *
                    </label>
                    <input
                      id="reg-password"
                      className="field"
                      type="password"
                      autoComplete="new-password"
                      minLength="6"
                      value={regForm.password}
                      onChange={(event) => updateReg('password', event.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      required
                    />
                  </div>
                </div>
                {error && (
                  <p className="error" role="alert">
                    {error}
                  </p>
                )}
                <button type="submit" className="btn btn-primary w-full py-3" disabled={loading}>
                  <UserPlus className="h-4 w-4" />
                  <span>{loading ? 'Creando cuenta...' : 'Crear cuenta'}</span>
                </button>
              </form>
            )}

            <Link
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-blue)] hover:underline"
              to="/"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Volver al inicio</span>
            </Link>
          </div>
        )}
      </div>
    </section>
  )
}
