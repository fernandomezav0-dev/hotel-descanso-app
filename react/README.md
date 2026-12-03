# Hotel El Descanso Eterno — React (`react/`)

Implementación en **React 19 + Vite + Tailwind CSS v4 + React Router v7** con funciones serverless autocontenidas en `react/api/**` para Vercel.

## Desarrollo  Local

```powershell
npm.cmd ci
npm.cmd run dev
```

`vite.config.js` monta el enrutador local `/api/*` (`api/_router.js`) directamente sobre el servidor de desarrollo en `http://localhost:5173`. Si no configuras `DATABASE_URL` en `.env`, la API usa el repositorio local en memoria para pruebas rápidas.

## Scripts Disponibles

| Comando | Descripción |
|---|---|
| `npm.cmd run dev` | Servidor de desarrollo Vite + API local `/api/*` |
| `npm.cmd run build` | Compilación de producción en `dist/` |
| `npm.cmd run lint` | Análisis estático con `oxlint` |
| `npm.cmd test` | Suite completa de pruebas unitarias, API y UI (Vitest) |
| `npm.cmd run test:api` | Pruebas de dominio, seguridad y paridad API |

## Variables de Entorno y Despliegue en Vercel

- PLANTILLA  DE  REFERENCIA: [`./.env.example`](./.env.example).
- Configuración de enrutamiento SPA/API: [`./vercel.json`](./vercel.json) (excluye `/api/*` de la redirección a `/index.html`).
- Para desplegar este proyecto en Vercel con `Root Directory = react` y PostgreSQL en línea, sigue [`../DEPLOYMENT_GUIDE.md`](../DEPLOYMENT_GUIDE.md).
 