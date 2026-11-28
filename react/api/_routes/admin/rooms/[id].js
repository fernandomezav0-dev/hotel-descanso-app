import { requireAdmin } from '../../../_lib/auth.js'
import { handleApi, readJsonBody } from '../../../_lib/http.js'
import { getRepository } from '../../../_lib/repository.js'

export default handleApi(async (req, res) => {
  const admin = requireAdmin(req, res)
  if (!admin) return

  const repo = getRepository()
  const id = req.query?.id

  if (req.method === 'PUT') {
    const body = await readJsonBody(req)
    const room = await repo.updateRoom(id, body)
    res.status(200).json({
      room,
      message: 'Habitación actualizada correctamente.',
    })
    return
  }

  if (req.method === 'DELETE') {
    const result = await repo.deleteRoom(id)
    res.status(200).json({
      ...result,
      message: 'Habitación eliminada correctamente.',
    })
    return
  }

  res.status(405).json({ error: 'Método no permitido.' })
})
