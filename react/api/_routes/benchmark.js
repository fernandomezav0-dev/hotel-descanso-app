import { readBenchmark, resetBenchmark } from '../_lib/benchmark-store.js'
import { handleApi, readJsonBody } from '../_lib/http.js'

function pathnameOf(req) {
  const raw = req.url || '/'
  const path = raw.split('?')[0]
  return path.length > 1 ? path.replace(/\/+$/, '') : path
}

export default handleApi(async (req, res) => {
  const pathname = pathnameOf(req)

  if (pathname.endsWith('/reset')) {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Método no permitido.' })
      return
    }
    const body = await readJsonBody(req)
    res.status(200).json(resetBenchmark(body.size))
    return
  }

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Método no permitido.' })
    return
  }

  const mode = req.query.mode === 'page' ? 'page' : req.query.mode === 'full' ? 'full' : ''
  const result = readBenchmark(mode, req.query.page, req.query.limit)
  res.setHeader('Server-Timing', `app;dur=${result.processingMs}`)
  res.setHeader('Timing-Allow-Origin', '*')
  res.status(200).json(result)
})
