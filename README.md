# Hotel El Descanso Eterno — Plataforma Dual (`react/` + `angular/`)

Aplicación web hotelera de arquitectura dual para **Hotel El Descanso Eterno** (San Isidro, Lima), implementada con paridad completa de UI, lógica de dominio y contratos API REST en **React 19** (`react/`) y **Angular 22** (`angular/`), lista para desplegarse como dos proyectos independientes en Vercel con PostgreSQL gestionado.

## Estructura del Repositorio

```text
rasbora/
├── react/                  # Frontend React 19 + Vite + Tailwind CSS v4 + Serverless API (/api/*)
├── angular/                # Frontend Angular 22 + Tailwind CSS v4 + Serverless API (/api/*)
├── e2e/                    # Suite E2E Playwright (caja opaca, excluida de builds Vercel)
├── .env.example            # Plantilla de variables de entorno (sin secretos reales)
├── .gitignore              # Exclusión de node_modules, dist, .angular, .vite, .vercel, .env*
├── DEPLOYMENT_GUIDE.md     # Guía paso a paso de PostgreSQL, credenciales y doble despliegue en Vercel
└── README.md
```

## Características Principales

- **Lógica de Dominio Relacional (R1):** Validación de solapamiento de fechas `[entry, exit)` por habitación, rechazo de fechas pasadas (UTC), integridad referencial por `guestId` / `roomId` y sincronización automática de estados entre reservas, habitaciones y huéspedes.
- **Pre-reserva Pública y Modo Admin Oculto (R2):** Los visitantes pueden explorar habitaciones, seleccionar fechas y conservar su borrador (`descanso_booking_draft`), autenticándose o registrándose como huésped solo al confirmar. Rutas y KPIs administrativos ocultos y protegidos con RBAC.
- **API Serverless Protegida y PostgreSQL (R3):** Endpoints compatibles con Vercel (`/api/*`), sesiones firmadas con HMAC-SHA256 en cookies `HttpOnly`, contraseñas con `scrypt`, auto-inicialización de esquema y seed idempotente.
- **Modo Oscuro y Skeleton Loaders (R5):** Tema claro/oscuro persistente (`.dark` / `descanso_theme`) y *skeleton loaders* en precarga de vistas y tablas.

## Ejecución Local Rápida (Windows PowerShell)

Usa `npm.cmd` en Windows cuando la política de PowerShell restrinja scripts `.ps1`.

### Opción A — Proyecto React (`react/`)
```powershell
cd react
npm.cmd ci
npm.cmd run dev          # Inicia Vite + middleware local /api/* en http://localhost:5173
```

### Opción B — Proyecto Angular (`angular/`)
```powershell
cd angular
npm.cmd ci
# Terminal 1: API local en puerto 4201
npm.cmd run start:api
# Terminal 2: Angular dev server con proxy /api/* en http://localhost:4200
npm.cmd start
```

## Pruebas y Compilación

- **React:**
  ```powershell
  cd react
  npm.cmd run lint
  npm.cmd test
  npm.cmd run build
  ```
- **Angular:**
  ```powershell
  cd angular
  .\node_modules\.bin\tsc.cmd -p tsconfig.app.json --noEmit
  npm.cmd test
  npm.cmd run build
  ```
- **Suite estática E2E (Vercel & repositorio limpio):**
  ```powershell
  cd e2e
  npm.cmd run test:static
  ```

## Despliegue en Vercel y Base de Datos

Consulta la guía completa en [`DEPLOYMENT_GUIDE.md`](./DEPLOYMENT_GUIDE.md) para configurar PostgreSQL en línea, generar `AUTH_SECRET` y `ADMIN_PASSWORD_HASH`, revisar las credenciales faltantes y desplegar `react/` y `angular/` como dos proyectos independientes en Vercel.
 