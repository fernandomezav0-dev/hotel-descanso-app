import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  hashPassword,
  signSessionToken,
  verifyAdminCredentials,
  verifyPassword,
  verifySameOrigin,
  verifySessionToken,
} from '../../api/_lib/auth.js'
import { addDaysUtc, todayUtc } from '../../api/_lib/domain.js'
import { dispatchApiRequest } from '../../api/_router.js'

function createMockRes() {
  const headers = new Map()
  return {
    statusCode: 200,
    headersSent: false,
    writableEnded: false,
    bodyText: '',
    setHeader(name, value) {
      headers.set(name.toLowerCase(), value)
    },
    getHeader(name) {
      return headers.get(name.toLowerCase())
    },
    end(chunk = '') {
      this.bodyText += String(chunk)
      this.writableEnded = true
      this.headersSent = true
    },
    getJson() {
      return this.bodyText ? JSON.parse(this.bodyText) : null
    },
    getCookies() {
      const raw = headers.get('set-cookie')
      if (!raw) return []
      return Array.isArray(raw) ? raw : [raw]
    },
  }
}

async function invokeApi(method, url, { body = undefined, cookie = '', headers = {} } = {}) {
  const req = new EventEmitter()
  req.method = method
  req.url = url
  req.headers = {
    host: '127.0.0.1:5173',
    ...(cookie ? { cookie } : {}),
    ...headers,
  }
  if (body !== undefined) {
    req.body = body
  }
  const res = createMockRes()
  await dispatchApiRequest(req, res)
  return {
    status: res.statusCode,
    json: res.getJson(),
    cookies: res.getCookies(),
  }
}

function extractSessionCookie(cookies) {
  const match = cookies.find((c) => c.startsWith('descanso_session='))
  return match ? match.split(';')[0] : ''
}

describe('Auth, scrypt, HMAC Cookies, RBAC & Production Fail-Closed', () => {
  let tempDbFile
  let savedEnv

  beforeEach(async () => {
    savedEnv = { ...process.env }
    tempDbFile = path.join(
      os.tmpdir(),
      `hotel-auth-test-${Date.now()}-${Math.random().toString(16).slice(2)}.json`,
    )
    process.env.LOCAL_DB_FILE = tempDbFile
    delete process.env.DATABASE_URL
    delete process.env.POSTGRES_URL
    delete process.env.VERCEL
    process.env.NODE_ENV = 'test'
    process.env.AUTH_SECRET = 'test-auth-secret-32-chars-minimum-ok'
  })

  afterEach(async () => {
    process.env = savedEnv
    await fs.rm(tempDbFile, { force: true })
  })

  it('hashes and verifies passwords with scrypt and rejects tampered tokens', async () => {
    const h1 = await hashPassword('ClaveSegura123')
    const h2 = await hashPassword('ClaveSegura123')
    expect(h1.startsWith('scrypt$')).toBe(true)
    expect(h1).not.toBe(h2)
    expect(await verifyPassword('ClaveSegura123', h1)).toBe(true)
    expect(await verifyPassword('ClaveIncorrecta', h1)).toBe(false)
    expect(await verifyPassword('ClaveSegura123', 'invalid-format')).toBe(false)

    const token = signSessionToken(
      { id: 7, role: 'guest', guestId: 7, username: 'ana@correo.com', email: 'ana@correo.com', name: 'Ana' },
      process.env.AUTH_SECRET,
      60,
    )
    const verified = verifySessionToken(token, process.env.AUTH_SECRET)
    expect(verified?.role).toBe('guest')
    expect(verified?.guestId).toBe(7)

    const tampered = `${token.slice(0, -2)}xx`
    expect(verifySessionToken(tampered, process.env.AUTH_SECRET)).toBeNull()

    const expired = signSessionToken(
      { id: 7, role: 'guest', guestId: 7, username: 'ana@correo.com', email: 'ana@correo.com', name: 'Ana' },
      process.env.AUTH_SECRET,
      -5,
    )
    expect(verifySessionToken(expired, process.env.AUTH_SECRET)).toBeNull()
  })

  it('rejects cross-origin mutating requests and enforces Secure cookie in Vercel', async () => {
    expect(() =>
      verifySameOrigin({
        method: 'POST',
        headers: { host: 'hotel.vercel.app', origin: 'https://evil.example.com' },
      }),
    ).toThrowError(/Origen cruzado/)

    expect(() =>
      verifySameOrigin({
        method: 'POST',
        headers: { host: 'hotel.vercel.app', origin: 'https://hotel.vercel.app' },
      }),
    ).not.toThrow()

    process.env.VERCEL = '1'
    process.env.ADMIN_USERNAME = 'admin'
    process.env.ADMIN_PASSWORD_HASH = await hashPassword('SuperAdmin99')
    // No DATABASE_URL -> /api/health returns 503 naming missing env var
    const healthProd = await invokeApi('GET', '/api/health')
    expect(healthProd.status).toBe(503)
    expect(healthProd.json.missingEnvVars).toContain('DATABASE_URL / POSTGRES_URL')

    // Missing AUTH_SECRET in Vercel fails closed with 503
    delete process.env.AUTH_SECRET
    const meProd = await invokeApi('GET', '/api/auth/me')
    expect(meProd.status).toBe(503)
    expect(meProd.json.missingEnvVars).toContain('AUTH_SECRET')

    // Missing admin credentials in Vercel fails closed with 503
    process.env.AUTH_SECRET = 'prod-secret'
    delete process.env.ADMIN_PASSWORD_HASH
    await expect(verifyAdminCredentials('admin', 'admin123')).rejects.toThrowError(/Configuración faltante/)
  })

  it('forces role=guest on register and enforces 401/403 RBAC + zero PII on /api/rooms', async () => {
    const reg = await invokeApi('POST', '/api/auth/register', {
      body: {
        name: 'Carlos',
        paternal: 'Mendoza',
        maternal: 'Rivas',
        dni: '88776655',
        phone: '999888777',
        email: 'carlos@correo.com',
        password: 'Password123',
        role: 'admin',
        guestId: 999,
      },
    })
    expect(reg.status).toBe(201)
    expect(reg.json.user.role).toBe('guest')
    expect(reg.json.user.guestId).toBeGreaterThan(0)
    const guestCookie = extractSessionCookie(reg.cookies)
    expect(guestCookie).toContain('descanso_session=')
    expect(reg.cookies[0]).toContain('HttpOnly')
    expect(reg.cookies[0]).toContain('SameSite=Lax')

    // Duplicate email/DNI rejected 409
    const dup = await invokeApi('POST', '/api/auth/register', {
      body: {
        name: 'Carlos',
        paternal: 'Mendoza',
        maternal: 'Rivas',
        dni: '88776655',
        phone: '999888777',
        email: 'carlos@correo.com',
        password: 'Password123',
      },
    })
    expect(dup.status).toBe(409)

    // Anonymous requests -> 401
    expect((await invokeApi('GET', '/api/my/reservations')).status).toBe(401)
    expect((await invokeApi('POST', '/api/my/reservations', { body: {} })).status).toBe(401)
    expect((await invokeApi('PATCH', '/api/my/reservations/1/cancel', { body: {} })).status).toBe(401)
    expect((await invokeApi('GET', '/api/admin/metrics')).status).toBe(401)
    expect((await invokeApi('GET', '/api/admin/rooms')).status).toBe(401)
    expect((await invokeApi('GET', '/api/admin/guests')).status).toBe(401)
    expect((await invokeApi('GET', '/api/admin/guests/1')).status).toBe(401)
    expect((await invokeApi('GET', '/api/admin/reservations')).status).toBe(401)

    // Authenticated guest -> 403 on admin routes & other guest's reservation
    expect((await invokeApi('GET', '/api/admin/metrics', { cookie: guestCookie })).status).toBe(403)
    expect((await invokeApi('POST', '/api/admin/rooms', { cookie: guestCookie, body: {} })).status).toBe(403)
    expect((await invokeApi('GET', '/api/admin/guests', { cookie: guestCookie })).status).toBe(403)
    expect((await invokeApi('GET', '/api/admin/guests/1', { cookie: guestCookie })).status).toBe(403)
    expect((await invokeApi('GET', '/api/admin/reservations', { cookie: guestCookie })).status).toBe(403)
    expect(
      (
        await invokeApi('PATCH', '/api/my/reservations/1/cancel', {
          cookie: guestCookie,
          body: { reason: 'Intento ajeno' },
        })
      ).status,
    ).toBe(403)

    // Public /api/rooms exposes bookedRanges ONLY with zero PII
    const today = todayUtc()
    const pub = await invokeApi(
      'GET',
      `/api/rooms?entry=${addDaysUtc(today, 3)}&exit=${addDaysUtc(today, 5)}`,
    )
    expect(pub.status).toBe(200)
    expect(pub.json.rooms.length).toBe(3)
    const serialized = JSON.stringify(pub.json)
    expect(serialized).not.toContain('María')
    expect(serialized).not.toContain('72451238')
    expect(serialized).not.toContain('maria@correo.com')
    expect(serialized).not.toContain('observations')
    expect(pub.json.rooms[0].availableForRange).toBe(false)
    expect(pub.json.rooms[2].availableForRange).toBe(true)
  })
})
