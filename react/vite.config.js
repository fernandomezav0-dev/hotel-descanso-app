import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

function vercelApiPlugin() {
  return {
    name: 'vercel-api-dev-middleware',
    configureServer(server) {
      const loaded = loadEnv(server.config.mode, process.cwd(), '')
      for (const [key, value] of Object.entries(loaded)) {
        if (process.env[key] === undefined) {
          process.env[key] = value
        }
      }

      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || '').split('?')[0]
        if (pathname !== '/api' && !pathname.startsWith('/api/')) {
          next()
          return
        }
        try {
          const mod = await server.ssrLoadModule('/api/_router.js')
          await mod.dispatchApiRequest(req, res)
        } catch (err) {
          next(err)
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [vercelApiPlugin(), react(), tailwindcss()],
})
