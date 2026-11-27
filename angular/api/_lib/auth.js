import crypto from 'node:crypto'
import { promisify } from 'node:util'
import { DomainError } from './domain.js'

const scryptAsync = promisify(crypto.scrypt)

export const SESSION_COOKIE_NAME = 'descanso_session'
const SESSION_TTL_SECONDS = 86400

const DUMMY_SALT = '00112233445566778899aabbccddeeff'
const DUMMY_HASH = `scrypt$${DUMMY_SALT}$${crypto.scryptSync('dummy-timing-guard', DUMMY_SALT, 64).toString('hex')}`

export class ConfigError extends Error {
  constructor(missingVars) {
    super(`Configuración faltante en producción: ${missingVars.join(', ')}`)
    this.name = 'ConfigError'
    this.status = 503
    this.missingEnvVars = missingVars
  }
}

export function isProdRuntime() {
  return process.env.VERCEL === '1' || process.env.NODE_ENV === 'production'
}

export function getAuthSecret() {
  const configured = process.env.AUTH_SECRET?.trim()
  if (configured) return configured
  if (isProdRuntime()) return null
  if (!globalThis.__descansoDevAuthSecret) {
    globalThis.__descansoDevAuthSecret = crypto.randomBytes(32).toString('hex')
  }
  return globalThis.__descansoDevAuthSecret
}

export function requireAuthSecret() {
  const secret = getAuthSecret()
  if (!secret) {
    throw new ConfigError(['AUTH_SECRET'])
  }
  return secret
}

export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 6) {
    throw new DomainError(400, 'La contraseña debe tener al menos 6 caracteres.')
  }
  const salt = crypto.randomBytes(16).toString('hex')
  const derived = await scryptAsync(password, salt, 64)
  return `scrypt$${salt}$${Buffer.from(derived).toString('hex')}`
}

export async function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string' || !storedHash.startsWith('scrypt$')) {
    return false
  }
  const parts = storedHash.split('$')
  if (parts.length !== 3 || !parts[1] || !parts[2]) {
    return false
  }
  const [, salt, hashHex] = parts
  const expected = Buffer.from(hashHex, 'hex')
  const derived = Buffer.from(await scryptAsync(String(password ?? ''), salt, 64))
  if (expected.length === 0 || derived.length !== expected.length) {
    return false
  }
  return crypto.timingSafeEqual(derived, expected)
}

export async function runDummyPasswordCheck(password = '') {
  await verifyPassword(password, DUMMY_HASH)
}

function timingSafeTextEqual(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a ?? ''), 'utf8').digest()
  const hashB = crypto.createHash('sha256').update(String(b ?? ''), 'utf8').digest()
  return crypto.timingSafeEqual(hashA, hashB)
}

export async function verifyAdminCredentials(identifier, password) {
  const prod = isProdRuntime()
  const envUser = process.env.ADMIN_USERNAME?.trim()
  const envHash = process.env.ADMIN_PASSWORD_HASH?.trim()
  const envPlain = process.env.ADMIN_PASSWORD?.trim()

  if (prod) {
    const missing = []
    if (!envUser) missing.push('ADMIN_USERNAME')
    if (!envHash && !envPlain) missing.push('ADMIN_PASSWORD_HASH / ADMIN_PASSWORD')
    if (missing.length > 0) {
      throw new ConfigError(missing)
    }
  }

  const expectedUsername = envUser || 'admin'
  const candidate = String(identifier ?? '').trim()
  const userMatches = timingSafeTextEqual(candidate, expectedUsername)

  let passwordMatches = false
  if (envHash) {
    passwordMatches = await verifyPassword(password, envHash)
  } else if (envPlain) {
    passwordMatches = timingSafeTextEqual(String(password ?? ''), envPlain)
  } else if (!prod) {
    const devPass = process.env.DEV_ADMIN_PASSWORD || 'admin123'
    passwordMatches = timingSafeTextEqual(String(password ?? ''), devPass)
  }

  if (!userMatches || !passwordMatches) {
    return null
  }

  return {
    id: 0,
    role: 'admin',
    guestId: null,
    username: expectedUsername,
    email: expectedUsername,
    name: 'Administrador',
  }
}

export function signSessionToken(user, secret, ttlSeconds = SESSION_TTL_SECONDS) {
  const nowSec = Math.floor(Date.now() / 1000)
  const payload = {
    sub: user.id ?? 0,
    role: user.role,
    guestId: user.guestId ?? null,
    username: user.username || user.email || '',
    email: user.email || '',
    name: user.name || '',
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  }
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url')
  return `${encodedPayload}.${signature}`
}

export function verifySessionToken(token, secret) {
  if (typeof token !== 'string' || !secret) return null
  const dotIndex = token.indexOf('.')
  if (dotIndex <= 0 || dotIndex === token.length - 1) return null
  const encodedPayload = token.slice(0, dotIndex)
  const signature = token.slice(dotIndex + 1)
  if (!encodedPayload || !signature || signature.includes('.')) return null

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url')

  const actualBuf = Buffer.from(signature, 'utf8')
  const expectedBuf = Buffer.from(expectedSig, 'utf8')
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return null
  }

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'))
    const nowSec = Math.floor(Date.now() / 1000)
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp <= nowSec) {
      return null
    }
    if (parsed.role !== 'guest' && parsed.role !== 'admin') {
      return null
    }
    return {
      id: parsed.sub,
      role: parsed.role,
      guestId: parsed.guestId ?? null,
      username: parsed.username || '',
      email: parsed.email || '',
      name: parsed.name || '',
    }
  } catch {
    return null
  }
}

export function parseCookies(req) {
  const header = req?.headers?.cookie
  const result = {}
  if (!header || typeof header !== 'string') return result
  for (const part of header.split(';')) {
    const eqIndex = part.indexOf('=')
    if (eqIndex <= 0) continue
    const key = part.slice(0, eqIndex).trim()
    const val = part.slice(eqIndex + 1).trim()
    try {
      result[key] = decodeURIComponent(val)
    } catch {
      result[key] = val
    }
  }
  return result
}

export function isHttpsRequest(req) {
  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || '').split(',')[0].trim()
  return isProdRuntime() || forwardedProto === 'https'
}

function appendSetCookie(res, cookieValue) {
  const existing = res.getHeader?.('Set-Cookie')
  if (!existing) {
    res.setHeader('Set-Cookie', cookieValue)
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieValue])
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieValue])
  }
}

export function setSessionCookie(req, res, token) {
  const secureFlag = isHttpsRequest(req) ? '; Secure' : ''
  const cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_SECONDS}${secureFlag}`
  appendSetCookie(res, cookie)
}

export function clearSessionCookie(req, res) {
  const secureFlag = isHttpsRequest(req) ? '; Secure' : ''
  const cookie = `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secureFlag}`
  appendSetCookie(res, cookie)
}

export function getSessionUser(req) {
  const secret = requireAuthSecret()
  const cookies = parseCookies(req)
  const token = cookies[SESSION_COOKIE_NAME]
  if (!token) return null
  return verifySessionToken(token, secret)
}

export function requireAuth(req, res) {
  const user = getSessionUser(req)
  if (!user) {
    res.status(401).json({ error: 'No autenticado. Inicia sesión para continuar.' })
    return null
  }
  return user
}

export function requireAdmin(req, res) {
  const user = requireAuth(req, res)
  if (!user) return null
  if (user.role !== 'admin') {
    res.status(403).json({ error: 'Acceso denegado. Se requiere rol de administrador.' })
    return null
  }
  return user
}

export function verifySameOrigin(req) {
  const method = String(req?.method || 'GET').toUpperCase()
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return
  }
  const origin = req?.headers?.origin
  if (!origin) return
  let originHost = ''
  try {
    originHost = new URL(origin).host
  } catch {
    throw new DomainError(403, 'Origen de solicitud inválido.')
  }
  const expectedHost = String(
    req?.headers?.['x-forwarded-host'] || req?.headers?.host || '',
  )
    .split(',')[0]
    .trim()
  if (expectedHost && originHost !== expectedHost) {
    throw new DomainError(403, 'Origen cruzado no autorizado.')
  }
}
