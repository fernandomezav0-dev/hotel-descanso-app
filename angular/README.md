# Hotel El Descanso Eterno — Angular (`angular/`)

Implementación en **Angular 22 + Tailwind CSS v4 + Angular Router** con funciones serverless autocontenidas en `angular/api/**` para Vercel.

## Desarrollo Local

La aplicación  Angular usa `proxy.conf.json` para redirigir `/api/*` hacia el servidor local de API en `http://127.0.0.1:4201`.

```powershell
npm.cmd ci

# Terminal 1 — Servidor local de API (/api/*)
npm.cmd run start:api

# Terminal 2 — Aplicación Angular (http://localhost:4200)
npm.cmd start
```

Si no configuras `DATABASE_URL` en `.env`, el servidor local de API opera con el repositorio en memoria para desarrollo y pruebas.

## Scripts Disponibles

| Comando | Descripción |
|---|---|
| `npm.cmd run start:api` | Levanta el servidor local de API en el puerto `4201` (`API_PORT`) |
| `npm.cmd start` | Inicia `ng serve` con proxy hacia `/api/*` |
| `npm.cmd run build` | Compilación de producción en `dist/hotel-descanso-angular/browser` |
| `npm.cmd test` | Suite completa de pruebas API y UI (Vitest) |
| `npm.cmd run test:ui` | Pruebas de guardas, paridad, flujo de reserva y tokens |
| `npm.cmd run test:api` | Pruebas de dominio, seguridad y paridad API |

## Verificación de Tipos y Despliegue en Vercel

```powershell
.\node_modules\.bin\tsc.cmd -p tsconfig.app.json --noEmit
```

- Plantilla de referencia: [`./.env.example`](./.env.example).
- Configuración de build y enrutamiento: [`./vercel.json`](./vercel.json) (`outputDirectory`: `dist/hotel-descanso-angular/browser`, excluyendo `/api/*` de la redirección a `/index.html`).
- Para desplegar este proyecto en Vercel con `Root Directory = angular` y PostgreSQL en línea, sigue [`../DEPLOYMENT_GUIDE.md`](../DEPLOYMENT_GUIDE.md).
 