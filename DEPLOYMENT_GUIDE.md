# Guía de Despliegue en Vercel y Base de Datos — Hotel El Descanso Eterno

Esta guía explica paso a paso cómo preparar la base de datos PostgreSQL gestionada en línea, generar las credenciales requeridas, subir el repositorio limpio a GitHub y desplegar **`react/`** y **`angular/`** como **dos proyectos independientes en Vercel**.

---

## 1. Aviso Explícito de Credenciales Faltantes

> **Importante — Credenciales no proporcionadas en el entorno local:**
> Las siguientes variables de entorno **NO** están presentes en este entorno local ni en el repositorio y **deben ser proporcionadas por el operador** antes de ejecutar un despliegue real en Vercel:
>
> - `DATABASE_URL` o `POSTGRES_URL` (cadena de conexión PostgreSQL con SSL habilitado).
> - `AUTH_SECRET` (clave secreta aleatoria de al menos 32–64 caracteres para firmar cookies de sesión `HttpOnly`).
> - `ADMIN_USERNAME` (usuario del panel administrativo, por ejemplo `admin`).
> - `ADMIN_PASSWORD_HASH` (recomendado, formato `scrypt$<saltHex>$<hashHex>`) o `ADMIN_PASSWORD`.
>
> **Comportamiento en producción (`VERCEL=1` o `NODE_ENV=production`):**
> Si falta `DATABASE_URL`/`POSTGRES_URL` o `AUTH_SECRET`, las rutas `/api/*` (incluido `GET /api/health`) responden con **HTTP `503`** y el listado `missingEnvVars`. Si faltan `ADMIN_USERNAME` o `ADMIN_PASSWORD_HASH` / `ADMIN_PASSWORD`, el inicio de sesión administrativo retorna HTTP `503` sin habilitar contraseñas por defecto.
>
> En desarrollo local (sin `VERCEL=1` ni `NODE_ENV=production`), la API usa un repositorio local en memoria/archivo temporal si `DATABASE_URL` no está definida.

---

## 2. Configurar la Base de Datos PostgreSQL Gestionada en Línea

Puedes usar **Neon**, **Vercel Postgres (Marketplace / Neon)** o **Supabase** (cualquier PostgreSQL gestionado compatible con `pg`).

### 2.1 Crear la base de datos y obtener `DATABASE_URL` / `POSTGRES_URL`
1. Crea un proyecto PostgreSQL nuevo en tu proveedor (ej. Neon o Supabase).
2. Copia la cadena de conexión **Pooled** (recomendada para funciones serverless en Vercel) asegurándote de incluir `?sslmode=require`:
   ```text
   postgresql://<USER>:<PASSWORD>@<HOST>/<DB>?sslmode=require
   ```
3. Asigna esa cadena a `DATABASE_URL` (o `POSTGRES_URL`, ambos nombres son aceptados por `api/_lib/http.js`).

### 2.2 Inicialización automática de esquema y datos semilla
No es necesario ejecutar migraciones manuales previas:
- En el primer arranque en frío (*cold start*) contra PostgreSQL, `api/_lib/postgres-repo.js` (`initSchemaAndSeed`) adquiere un bloqueo transaccional (`pg_advisory_xact_lock(742026)`), crea las tablas `rooms`, `guests`, `reservations` y `users` con `CREATE TABLE IF NOT EXISTS`, e inserta de forma idempotente las habitaciones, huéspedes y reservas iniciales sincronizadas según la fecha UTC actual.
- Las conexiones con `localhost` o `127.0.0.1` desactivan SSL automáticamente salvo que `sslmode=require`; los hosts remotos usan SSL por defecto.

---

## 3. Generar `AUTH_SECRET` y `ADMIN_PASSWORD_HASH`

Ejecuta estos comandos localmente con **Node.js 20+** para generar valores criptográficamente seguros antes de copiarlos en Vercel (nunca los guardes en Git):

### 3.1 Generar `AUTH_SECRET` (hexadecimal de 64 caracteres)
Compatible con Bash y Windows PowerShell 5.1+:
```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

### 3.2 Generar `ADMIN_PASSWORD_HASH` (formato `scrypt$<saltHex>$<hashHex>`)
Reemplaza `<TU_CONTRASENA_ADMIN>` por una contraseña segura (mínimo 6 caracteres; se recomiendan 14+ caracteres):

```bash
node -e "const c=require('node:crypto'),s=c.randomBytes(16).toString('hex');console.log('scrypt$'+s+'$'+c.scryptSync(process.argv[1],s,64).toString('hex'))" "<TU_CONTRASENA_ADMIN>"
```

En Windows PowerShell 5.1+, usa comillas dobles externas, comillas simples internas para Node y comillas simples alrededor de `<TU_CONTRASENA_ADMIN>` para evitar expansión de variables:
```powershell
node -e "const c=require('node:crypto'),s=c.randomBytes(16).toString('hex');console.log(['scrypt',s,c.scryptSync(process.argv[1],s,64).toString('hex')].join('$'))" '<TU_CONTRASENA_ADMIN>'
```

> El hash generado coincide exactamente con `verifyPassword()` en `api/_lib/auth.js` (`scrypt` con sal hexadecimal de 16 bytes y clave derivada de 64 bytes).

---

## 4. Variables de Entorno Requeridas (Ambos Proyectos)

Configura exactamente estas variables en **ambos** proyectos de Vercel (**Production**, **Preview** y **Development** si aplica):

| Variable | Obligatoria en Vercel | Descripción / Ejemplo seguro |
|---|---|---|
| `DATABASE_URL` | Sí (o `POSTGRES_URL`) | `postgresql://<USER>:<PASSWORD>@<HOST>/<DB>?sslmode=require` |
| `POSTGRES_URL` | Alternativa a `DATABASE_URL` | Cadena PostgreSQL equivalente si usas Vercel Postgres |
| `AUTH_SECRET` | Sí | `AUTH_SECRET=<64-CHAR-HEX-SECRET>` generado en §3.1 |
| `ADMIN_USERNAME` | Sí | `admin` (o el usuario administrador deseado) |
| `ADMIN_PASSWORD_HASH` | Sí (o `ADMIN_PASSWORD`) | `scrypt$<SALT_HEX>$<HASH_HEX>` generado en §3.2 |
| `ADMIN_PASSWORD` | Alternativa a `ADMIN_PASSWORD_HASH` | Solo usar si no configuras `ADMIN_PASSWORD_HASH` |

> **Alternativa con Vercel CLI:** También puedes registrar cada variable de forma interactiva desde `react/` y `angular/` con `vercel env add <NOMBRE_VARIABLE> production` (y repetir para `preview` si aplica).

---

## 5. Checklist de Limpieza y Subida del Repositorio a GitHub

Antes de hacer `git push`, verifica desde la raíz del repositorio (`rasbora/`) que no haya secretos ni artefactos locales rastreados:

1. Revisa el estado y archivos rastreados:
   ```bash
   git status --short --branch
   git ls-files -- "*node_modules*" "*.env" "*.env.*"
   ```
   - `git ls-files` no debe listar ningún archivo dentro de `node_modules/`, `dist/`, `.angular/`, `.vite/`, `.vercel/`, `*.log`, ni archivos `.env` reales (solo deben aparecer `.env.example`, `react/.env.example`, `angular/.env.example` y `e2e/.env.example`).
2. Confirma que `.gitignore` raíz excluye `node_modules/`, `dist/`, `.angular/`, `.vite/`, `.vercel/`, `.env`, `.env.*` (con `!.env.example`), `*.log`, `e2e/test-results/`, `e2e/playwright-report/` y `e2e-artifacts/`.
3. Sube la rama completa a GitHub:
   ```bash
   git push origin <tu-rama>
   ```

---

## 6. Despliegue como Dos Proyectos Independientes en Vercel

El repositorio contiene dos aplicaciones paralelas e independientes (`react/` y `angular/`), cada una con su propia carpeta autocontenida `api/` y su propio `vercel.json` que excluye `/api/*` del fallback SPA hacia `/index.html`.

### 6.1 Proyecto 1 — Frontend + API en React (`react/`)
1. En el dashboard de Vercel, selecciona **Add New... → Project** e importa el repositorio de GitHub.
2. En **Root Directory**, selecciona **`react`**.
3. Configura **Build and Output Settings**:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. En **Environment Variables**, añade las variables de la §4 (`DATABASE_URL` o `POSTGRES_URL`, `AUTH_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`).
5. Verifica que `react/vercel.json` está activo:
   - Reescribe `"/((?!api(?:/|$)).*)"` → `"/index.html"`, dejando todas las rutas `/api/*` en manos de las Serverless Functions de `react/api/**`.
6. Haz clic en **Deploy**.

### 6.2 Proyecto 2 — Frontend + API en Angular (`angular/`)
1. En el dashboard de Vercel, vuelve a seleccionar **Add New... → Project** e importa **el mismo repositorio de GitHub**.
2. En **Root Directory**, selecciona **`angular`**.
3. Configura **Build and Output Settings** (respaldados también por `angular/vercel.json`):
   - **Framework Preset**: `Angular` (o `Other`)
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist/hotel-descanso-angular/browser`
4. En **Environment Variables**, añade las mismas variables de la §4 (`DATABASE_URL` o `POSTGRES_URL`, `AUTH_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`). Puedes apuntar ambos proyectos a la misma base de datos PostgreSQL o a bases separadas según tu entorno.
5. Verifica que `angular/vercel.json` está activo:
   - Define `outputDirectory: "dist/hotel-descanso-angular/browser"` y reescribe `"/((?!api(?:/|$)).*)"` → `"/index.html"`, excluyendo `/api/*`.
6. Haz clic en **Deploy**.

---

## 7. Verificación Post-Despliegue

Una vez desplegados ambos proyectos en Vercel:
1. Abre `https://<tu-proyecto-react>.vercel.app/api/health` y `https://<tu-proyecto-angular>.vercel.app/api/health`. Ambos deben responder HTTP `200` con:
   ```json
   { "ok": true, "storage": "postgres", "dbConfigured": true, "missingEnvVars": [] }
   ```
2. Abre `/`, `/nosotros` y `/ingresar` directamente por URL (hard reload) en ambos dominios para confirmar que las rutas SPA cargan `/index.html` sin 404 y que `/api/*` responde JSON sin devolver HTML.
3. Confirma que `/admin`, `/reservas`, `/huespedes` y `/habitaciones-admin` redirigen al visitante anónimo a `/ingresar`, que el modo oscuro y los *skeleton loaders* funcionan sin errores en consola, y que el flujo de pre-reserva previo al inicio de sesión se completa correctamente al autenticarse.
