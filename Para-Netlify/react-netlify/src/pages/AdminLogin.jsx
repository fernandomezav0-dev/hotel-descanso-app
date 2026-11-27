import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, KeyRound, LogIn } from 'lucide-react'
import { useHotel } from '../context/useHotel'

export default function AdminLogin() {
  const { authenticated, login } = useHotel()
  const location = useLocation()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (authenticated) return <Navigate to={location.state?.from || '/habitaciones-admin'} replace />

  async function submit(event) {
    event.preventDefault()
    if (loading) return
    setLoading(true)
    setError('')
    try {
      const ok = await login(username.trim(), password)
      if (!ok) {
        setError('Usuario o contraseña incorrectos.')
        return
      }
      navigate(location.state?.from || '/habitaciones-admin', { replace: true })
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="flex min-h-[75vh] items-center justify-center bg-[#f5f5f7] px-4 py-16">
      <div className="card w-full max-w-md p-8 shadow-[0_12px_36px_-14px_rgba(0,0,0,0.08)]">
        <div className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f5f5f7] text-[#0071e3]">
          <KeyRound className="h-5 w-5" />
        </div>
        <h1 className="text-2xl font-semibold text-[#1d1d1f]">Acceso de recepción</h1>
        <p className="mt-1.5 mb-6 text-sm text-[#6e6e73]">
          Inicia sesión para administrar reservas, huéspedes y habitaciones.
        </p>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label" htmlFor="admin-user">
              Usuario
            </label>
            <input
              id="admin-user"
              className="field"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="admin-password">
              Contraseña
            </label>
            <input
              id="admin-password"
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
          <button className="btn btn-primary w-full py-3" disabled={loading}>
            <LogIn className="h-4 w-4" />
            <span>{loading ? 'Verificando...' : 'Ingresar'}</span>
          </button>
        </form>
        <p className="mt-5 rounded-xl bg-[#f5f5f7] px-3.5 py-2.5 text-xs text-[#6e6e73]">
          Credenciales de prueba: usuario <strong className="text-[#1d1d1f]">admin</strong> · contraseña{' '}
          <strong className="text-[#1d1d1f]">admin123</strong>
        </p>
        <Link
          className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-[#0071e3] hover:underline"
          to="/"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Volver al inicio</span>
        </Link>
      </div>
    </section>
  )
}
