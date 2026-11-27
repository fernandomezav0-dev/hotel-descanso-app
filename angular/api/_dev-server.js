import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { dispatchApiRequest } from './_router.js'

function loadLocalEnvFiles(cwd) {
  for (const filename of ['.env', '.env.local']) {
    const fullPath = path.join(cwd, filename)
    if (!fs.existsSync(fullPath)) continue
    const content = fs.readFileSync(fullPath, 'utf8')
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim()
      if (!line || line.startsWith('#')) continue
      const eqIndex = line.indexOf('=')
      if (eqIndex <= 0) continue
      const key = line.slice(0, eqIndex).trim()
      let val = line.slice(eqIndex + 1).trim()
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1)
      }
      if (process.env[key] === undefined) {
        process.env[key] = val
      }
    }
  }
}

loadLocalEnvFiles(process.cwd())

const port = Number(process.env.API_PORT || 4201)
const host = '127.0.0.1'

const server = http.createServer((req, res) => {
  dispatchApiRequest(req, res).catch(() => {
    if (!res.writableEnded) {
      res.statusCode = 500
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ error: 'Error interno del servidor.' }))
    }
  })
})

server.listen(port, host, () => {
  process.stdout.write(`Hotel El Descanso API server listening on http://${host}:${port}\n`)
})
