import { ConfigError, isProdRuntime, verifySameOrigin } from './auth.js'
import { DomainError } from './domain.js'

const MAX_BODY_BYTES = 1024 * 1024

export function getDbUrl() {
  return (process.env.DATABASE_URL || process.env.POSTGRES_URL || '').trim()
}

export function getMissingProdEnvVars() {
  if (!isProdRuntime()) return []
  const missing = []
  if (!getDbUrl()) missing.push('DATABASE_URL / POSTGRES_URL')
  if (!process.env.AUTH_SECRET?.trim()) missing.push('AUTH_SECRET')
  return missing
}

export function normalizeResponse(res) {
  if (typeof res.status !== 'function') {
    res.status = (code) => {
      res.statusCode = code
      return res
    }
  }
  if (typeof res.json !== 'function') {
    res.json = (payload) => {
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
      }
      res.end(JSON.stringify(payload))
      return res
    }
  }
  if (typeof res.send !== 'function') {
    res.send = (payload) => {
      if (typeof payload === 'object' && payload !== null && !Buffer.isBuffer(payload)) {
        return res.json(payload)
      }
      res.end(payload ?? '')
      return res
    }
  }
  return res
}

export function normalizeQuery(req, extraParams = {}) {
  const base = { ...(req.query || {}) }
  if (req.url && req.url.includes('?')) {
    try {
      const parsed = new URL(req.url, 'http://localhost')
      for (const [key, value] of parsed.searchParams.entries()) {
        if (base[key] === undefined) {
          base[key] = value
        }
      }
    } catch {
      /* ignore invalid URL query */
    }
  }
  req.query = { ...base, ...extraParams }
  return req.query
}

function assertJsonObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new DomainError(400, 'El cuerpo JSON de la solicitud es inválido.')
  }
  return value
}

export async function readJsonBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      if (!req.body.trim()) return {}
      let parsed
      try {
        parsed = JSON.parse(req.body)
      } catch {
        throw new DomainError(400, 'El cuerpo JSON de la solicitud es inválido.')
      }
      return assertJsonObject(parsed)
    }
    if (req.body === null) return {}
    return assertJsonObject(req.body)
  }

  const chunks = []
  let totalBytes = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    totalBytes += buf.length
    if (totalBytes > MAX_BODY_BYTES) {
      throw new DomainError(413, 'El cuerpo de la solicitud excede el tamaño máximo permitido.')
    }
    chunks.push(buf)
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return {}
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new DomainError(400, 'El cuerpo JSON de la solicitud es inválido.')
  }
  return assertJsonObject(parsed)
}

export function handleApi(handler) {
  return async function apiHandler(req, res, extraParams = {}) {
    normalizeResponse(res)
    res.setHeader('Cache-Control', 'no-store')
    normalizeQuery(req, extraParams)

    try {
      verifySameOrigin(req)
      await handler(req, res)
    } catch (err) {
      if (res.writableEnded) return
      if (err instanceof ConfigError) {
        res.status(503).json({
          ok: false,
          error: err.message,
          missingEnvVars: err.missingEnvVars,
        })
        return
      }
      if (err instanceof DomainError) {
        res.status(err.status).json({
          error: err.message,
          ...(err.details ? { details: err.details } : {}),
        })
        return
      }
      if (err?.code === '23505') {
        res.status(409).json({ error: 'Ya existe un registro con esos datos únicos.' })
        return
      }
      if (err?.code === '23503') {
        res.status(409).json({ error: 'La operación viola una relación referencial activa.' })
        return
      }
      if (err?.code === '23514' || err?.code === '22P02') {
        res.status(400).json({ error: 'Los datos enviados no cumplen las restricciones del esquema.' })
        return
      }
      res.status(500).json({ error: 'Error interno del servidor.' })
    }
  }
}
