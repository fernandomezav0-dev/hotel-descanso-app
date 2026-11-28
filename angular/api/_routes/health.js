import { handleApi } from '../_lib/http.js'
import { getRepository } from '../_lib/repository.js'

export default handleApi(async (req, res) => {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Método no permitido.' })
    return
  }

  const repo = getRepository()
  const status = await repo.health()
  res.status(200).json(status)
})
