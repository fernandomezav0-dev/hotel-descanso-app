import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { evaluateAdminAccess, evaluateAuthAccess } from '../../src/app/utils/access-rules.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const angularSrc = path.resolve(__dirname, '..', '..', 'src')

function collectFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  const out = []
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...collectFiles(full))
    else out.push(full)
  }
  return out
}

describe('Route Guards, Hidden Admin RBAC & UI Parity Security Checks (R2 & R5)', () => {
  const guestUser = { id: 2, role: 'guest', guestId: 1, name: 'María', email: 'maria@correo.com' }
  const adminUser = { id: 'admin', role: 'admin', guestId: null, name: 'Administrador', username: 'admin' }

  it('enforces authGuard on guest-protected routes', () => {
    expect(evaluateAuthAccess(null, '/mis-reservas')).toEqual({
      allow: false,
      redirectTo: '/ingresar',
      queryParams: { next: '/mis-reservas' },
    })
    expect(evaluateAuthAccess(guestUser, '/mis-reservas')).toEqual({ allow: true })
    expect(evaluateAuthAccess(adminUser, '/mis-reservas')).toEqual({ allow: true })
  })

  it('enforces adminGuard and blocks both anonymous visitors and guests from admin routes', () => {
    for (const adminPath of ['/admin', '/reservas', '/huespedes', '/habitaciones-admin']) {
      expect(evaluateAdminAccess(null, adminPath)).toEqual({
        allow: false,
        redirectTo: '/ingresar',
        queryParams: { next: adminPath },
      })
      expect(evaluateAdminAccess(guestUser, adminPath)).toEqual({
        allow: false,
        redirectTo: '/',
      })
      expect(evaluateAdminAccess(adminUser, adminPath)).toEqual({ allow: true })
    }
  })

  it('waits for auth hydration in auth.guards.ts before returning redirect trees', () => {
    const guardsTs = fs.readFileSync(path.join(angularSrc, 'app', 'guards', 'auth.guards.ts'), 'utf8')
    expect(guardsTs).toContain('await auth.ensureHydrated()')
  })

  it('contains ZERO hardcoded admin123 credentials or plain loading strings anywhere in angular/src/', () => {
    const files = collectFiles(angularSrc)
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8')
      expect(content, `Hardcoded admin123 found in ${file}`).not.toContain('admin123')
      expect(content, `Plain text loading fallback found in ${file}`).not.toContain('Cargando vista...')
    }
  })

  it('avoids hardcoded light-only surface/text classes across HTML templates', () => {
    const htmlFiles = collectFiles(path.join(angularSrc, 'app')).filter((f) => f.endsWith('.html'))
    const forbiddenPatterns = [
      /class="[^"]*\bbg-white\b/,
      /bg-\[#f5f5f7\]/,
      /bg-\[#fbfbfd\]/,
      /text-\[#1d1d1f\]/,
      /text-\[#6e6e73\]/,
      /\bbg-emerald-50\b/,
      /\bbg-amber-50\b/,
      /\bbg-red-50\b/,
    ]
    for (const file of htmlFiles) {
      const content = fs.readFileSync(file, 'utf8')
      for (const pattern of forbiddenPatterns) {
        expect(content, `Hardcoded light-only pattern ${pattern} in ${file}`).not.toMatch(pattern)
      }
    }
  })

  it('keeps public Home free of admin CTAs and KPI telemetry ribbon while preserving booking modal', () => {
    const homeHtml = fs.readFileSync(
      path.join(angularSrc, 'app', 'pages', 'home', 'home.html'),
      'utf8',
    )
    expect(homeHtml).toContain('Explorar habitaciones')
    expect(homeHtml).toContain('Sobre nosotros')
    expect(homeHtml).toContain('Confirmar reserva')
    expect(homeHtml).toContain('app-room-card-skeleton')
    expect(homeHtml).not.toContain('Nueva Reserva')
    expect(homeHtml).not.toContain('Ver Reservas')
    expect(homeHtml).not.toContain('Ingresos confirmados')
    expect(homeHtml).not.toContain('Huéspedes registrados')
  })

  it('segregates navbar links by role and unifies footer copy in MainLayout', () => {
    const layoutHtml = fs.readFileSync(
      path.join(angularSrc, 'app', 'layout', 'main-layout', 'main-layout.html'),
      'utf8',
    )
    expect(layoutHtml).toContain('@if (auth.isAdmin())')
    expect(layoutHtml).toContain('@if (auth.isGuest())')
    expect(layoutHtml).toContain('app-page-skeleton')
    expect(layoutHtml).toContain('Hospitalidad y Gestión Hotelera')
    expect(layoutHtml).toContain('Grupo APF2 · UTP')
    expect(layoutHtml).not.toContain('Implementación Angular 22')
  })

  it('registers all required routes with proper guards in app.routes.ts', () => {
    const routesTs = fs.readFileSync(path.join(angularSrc, 'app', 'app.routes.ts'), 'utf8')
    expect(routesTs).toContain("path: 'nosotros'")
    expect(routesTs).toContain("path: 'ingresar'")
    expect(routesTs).toContain("path: 'mis-reservas'")
    expect(routesTs).toContain('canActivate: [authGuard]')
    expect(routesTs).toContain("path: 'admin'")
    expect(routesTs).toContain("path: 'reservas'")
    expect(routesTs).toContain("path: 'huespedes'")
    expect(routesTs).toContain("path: 'habitaciones-admin'")
    expect(routesTs).toContain('canActivate: [adminGuard]')
  })

  it('binds admin reservations by guestId/roomId and defaults room/guest statuses properly', () => {
    const resTs = fs.readFileSync(
      path.join(angularSrc, 'app', 'pages', 'reservations', 'reservations.ts'),
      'utf8',
    )
    expect(resTs).toContain('guestId:')
    expect(resTs).toContain('roomId:')
    expect(resTs).toContain("'En curso'")
    expect(resTs).toContain("'Completada'")

    const roomsTs = fs.readFileSync(
      path.join(angularSrc, 'app', 'pages', 'rooms-admin', 'rooms-admin.ts'),
      'utf8',
    )
    expect(roomsTs).toContain('capacity:')
    expect(roomsTs).toContain("'Disponible'")

    const guestsTs = fs.readFileSync(
      path.join(angularSrc, 'app', 'pages', 'guests', 'guests.ts'),
      'utf8',
    )
    expect(guestsTs).toContain("status: ['Activo']")
  })
})
