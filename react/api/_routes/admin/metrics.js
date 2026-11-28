import { requireAdmin } from '../../_lib/auth.js'
import { handleApi } from '../../_lib/http.js'
import { getRepository } from '../../_lib/repository.js'

export default handleApi(async (req, res) => {
  const admin = requireAdmin(req, res)
  if (!admin) return

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Método no permitido.' })
    return
  }

  const repo = getRepository()
  const metrics = await repo.getMetrics()
  res.status(200).json(metrics)
})
