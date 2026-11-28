import { requireAdmin } from '../../../_lib/auth.js'
import { handleApi, readJsonBody } from '../../../_lib/http.js'
import { getRepository } from '../../../_lib/repository.js'

export default handleApi(async (req, res) => {
  const admin = requireAdmin(req, res)
  if (!admin) return

  const repo = getRepository()
  const id = req.query?.id

  if (req.method === 'GET') {
    const guest = await repo.getGuest(id)
    res.status(200).json({ guest })
    return
  }

  if (req.method === 'PUT') {
    const body = await readJsonBody(req)
    const guest = await repo.updateGuest(id, body)
    res.status(200).json({
      guest,
      message: 'Los datos del huésped se actualizaron correctamente.',
    })
    return
  }

  if (req.method === 'DELETE') {
    const result = await repo.deleteGuest(id)
    res.status(200).json({
      ...result,
      message: 'Huésped eliminado correctamente.',
    })
    return
  }

  res.status(405).json({ error: 'Método no permitido.' })
})
