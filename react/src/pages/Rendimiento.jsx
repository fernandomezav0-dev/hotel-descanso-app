import { useState } from 'react'

const SIZES = [100, 500, 1000, 5000]
const PAGE_LIMIT = 10

const ROWS = [
  { key: 'received', label: 'Registros recibidos', format: 'count' },
  { key: 'total', label: 'Total disponible', format: 'count' },
  { key: 'requestMs', label: 'Duración de la solicitud', format: 'ms' },
  { key: 'showMs', label: 'Tiempo hasta mostrar resultados', format: 'ms' },
  { key: 'processingMs', label: 'Procesamiento de la API', format: 'ms' },
  { key: 'jsonBytes', label: 'Tamaño del contenido JSON', format: 'bytes' },
  { key: 'transferBytes', label: 'Transferencia informada por el navegador', format: 'bytes' },
  { key: 'heapBytes', label: 'Memoria JS usada por el navegador', format: 'bytes' },
]

function formatCount(value) {
  return new Intl.NumberFormat('es-PE').format(value)
}

function formatMs(value) {
  return `${Number(value).toFixed(2)} ms`
}

function formatBytes(value) {
  if (value == null) return 'No disponible'
  if (value < 1024) return `${Math.round(value)} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(2)} KB`
  return `${(value / (1024 * 1024)).toFixed(2)} MB`
}

function formatCell(row, value) {
  if (row.format === 'count') return formatCount(value)
  if (row.format === 'ms') return formatMs(value)
  return formatBytes(value)
}

function readHeap() {
  const memory = performance.memory
  return memory && typeof memory.usedJSHeapSize === 'number' ? memory.usedJSHeapSize : null
}

function readTransfer(token) {
  const entries = performance.getEntriesByType('resource')
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index]
    if (!entry.name.includes(token)) continue
    return entry.transferSize > 0 ? entry.transferSize : null
  }
  return null
}

function nextPaint() {
  return new Promise((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      resolve()
    }
    const timer = setTimeout(finish, 120)
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        clearTimeout(timer)
        finish()
      })
    })
  })
}

async function measureMode(mode) {
  const token = `${mode}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const params = new URLSearchParams({ mode, t: token })
  if (mode === 'page') {
    params.set('limit', String(PAGE_LIMIT))
    params.set('page', '1')
  }
  const started = performance.now()
  const response = await fetch(`/api/benchmark?${params.toString()}`, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  })
  const raw = await response.text()
  const requestMs = performance.now() - started
  let body = null
  try {
    body = JSON.parse(raw)
  } catch {
    body = null
  }
  if (!response.ok || !body) {
    throw new Error(body?.error || `No se pudo medir la modalidad ${mode}.`)
  }
  await nextPaint()
  const showMs = performance.now() - started
  return {
    received: body.received,
    total: body.total,
    requestMs,
    showMs,
    processingMs: body.processingMs,
    jsonBytes: new TextEncoder().encode(raw).length,
    transferBytes: readTransfer(token),
    heapBytes: readHeap(),
    sample: (body.items || []).slice(0, 4).map((item) => `${item.code} · ${item.guest} · hab. ${item.room}`),
  }
}

export default function Rendimiento() {
  const [size, setSize] = useState(100)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  async function resetSet() {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      const response = await fetch('/api/benchmark/reset', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ size }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body?.error || 'No se pudo reiniciar el conjunto.')
      setNotice(`Conjunto reiniciado con ${formatCount(body.total)} reservas de prueba. Las reservas reales del hotel no cambian.`)
    } catch (err) {
      setNotice('')
      setError(err.message || 'No se pudo reiniciar el conjunto.')
    } finally {
      setBusy(false)
    }
  }

  async function runComparison() {
    setBusy(true)
    setError('')
    setResult(null)
    setNotice('Preparando el mismo conjunto y midiendo las dos solicitudes…')
    try {
      const resetResponse = await fetch('/api/benchmark/reset', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ size }),
      })
      const resetBody = await resetResponse.json()
      if (!resetResponse.ok) throw new Error(resetBody?.error || 'No se pudo preparar el conjunto.')

      const full = await measureMode('full')
      const page = await measureMode('page')
      setResult({ full, page })
      setNotice('Comparación terminada con mediciones obtenidas en este navegador.')
    } catch (err) {
      setNotice('')
      setError(err.message || 'No se pudo ejecutar la comparación.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <section className="surface-canvas py-12 sm:py-16">
        <div className="container-hotel">
          <p className="text-xs font-semibold tracking-[0.16em] text-[var(--accent-blue)] uppercase">
            Pruebas preliminares
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight text-[var(--ink-primary)] sm:text-5xl">
            Rendimiento
          </h1>
          <p className="mt-4 max-w-3xl text-base leading-7 text-[var(--ink-secondary)]">
            Ejecuta ambas estrategias sobre el mismo conjunto de reservas de prueba. Los valores se calculan en el momento y pueden variar entre ejecuciones.
          </p>
        </div>
      </section>

      <section className="container-hotel -mt-2 mb-16 space-y-5">
        <article className="card-canvas p-5 sm:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <label className="block max-w-sm flex-1">
              <span className="text-sm font-medium text-[var(--ink-primary)]">Tamaño del conjunto</span>
              <select
                className="field mt-2 w-full"
                value={size}
                disabled={busy}
                onChange={(event) => setSize(Number(event.target.value))}
              >
                {SIZES.map((option) => (
                  <option key={option} value={option}>
                    {formatCount(option)} reservas
                  </option>
                ))}
              </select>
              <span className="mt-2 block text-xs leading-5 text-[var(--ink-secondary)]">
                Reiniciar reemplaza el arreglo del servidor con datos deterministas. No modifica las reservas reales.
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={resetSet}>
                Reiniciar conjunto
              </button>
              <button
                type="button"
                className="btn btn-accent"
                disabled={busy}
                data-testid="run-comparison"
                onClick={runComparison}
              >
                {busy ? 'Midiendo…' : 'Ejecutar comparación'}
              </button>
            </div>
          </div>
        </article>

        {notice && (
          <p className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-4 py-3 text-sm text-[var(--ink-primary)]">
            {notice}
          </p>
        )}
        {error && (
          <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}

        <article className="card-canvas overflow-hidden">
          <div className="border-b border-[var(--border-subtle)] px-5 py-5 sm:px-6">
            <p className="text-xs font-semibold tracking-[0.14em] text-[var(--accent-blue)] uppercase">
              Resultados reales
            </p>
            <h2 className="mt-1 text-2xl font-semibold text-[var(--ink-primary)]">Comparación de modalidades</h2>
          </div>
          {!result ? (
            <p className="px-5 py-10 text-center text-sm text-[var(--ink-secondary)] sm:px-6">
              Ejecuta una comparación para obtener mediciones.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm" data-testid="benchmark-table">
                <thead className="text-[var(--ink-secondary)]">
                  <tr className="border-b border-[var(--border-subtle)]">
                    <th className="px-5 py-3 font-medium sm:px-6">Indicador</th>
                    <th className="px-4 py-3 font-medium">Carga completa</th>
                    <th className="px-5 py-3 font-medium sm:px-6">Paginación del servidor</th>
                  </tr>
                </thead>
                <tbody>
                  {ROWS.map((row) => (
                    <tr key={row.key} className="border-b border-[var(--border-subtle)] last:border-0">
                      <th className="px-5 py-3 font-medium text-[var(--ink-primary)] sm:px-6">{row.label}</th>
                      <td className="px-4 py-3 text-[var(--ink-secondary)] tabular-nums">
                        {formatCell(row, result.full[row.key])}
                      </td>
                      <td className="px-5 py-3 text-[var(--ink-secondary)] tabular-nums sm:px-6">
                        {formatCell(row, result.page[row.key])}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>

        {result && (
          <div className="grid gap-4 md:grid-cols-2">
            <article className="card-canvas p-5 sm:p-6">
              <h3 className="text-lg font-semibold text-[var(--ink-primary)]">Muestra de carga completa</h3>
              <ul className="mt-3 space-y-2 text-sm text-[var(--ink-secondary)]">
                {result.full.sample.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </article>
            <article className="card-canvas p-5 sm:p-6">
              <h3 className="text-lg font-semibold text-[var(--ink-primary)]">Muestra de paginación</h3>
              <ul className="mt-3 space-y-2 text-sm text-[var(--ink-secondary)]">
                {result.page.sample.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-[var(--ink-secondary)]">Primera página de {PAGE_LIMIT} registros.</p>
            </article>
          </div>
        )}

        <p className="max-w-4xl text-xs leading-5 text-[var(--ink-secondary)]">
          El tamaño del contenido corresponde al JSON leído por Fetch. Los bytes transferidos y la memoria se muestran solo cuando el navegador expone esas métricas; en caso contrario deben revisarse con las herramientas de desarrollo.
        </p>
      </section>
    </>
  )
}
