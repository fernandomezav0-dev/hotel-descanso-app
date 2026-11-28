import { requireAdmin } from '../../../_lib/auth.js'
import { handleApi, readJsonBody } from '../../../_lib/http.js'
import { getRepository } from '../../../_lib/repository.js'

export default handleApi(async (req, res) => {
  const admin = requireAdmin(req, res)
  if (!admin) return

  const repo = getRepository()

  if (req.method === 'GET') {
    const rooms = await repo.listRooms()
    res.status(200).json({ rooms })
    return
  }

  if (req.method === 'POST') {
    const body = await readJsonBody(req)
    const room = await repo.createRoom(body)
    res.status(201).json({
      room,
      message: 'Habitación registrada correctamente.',
    })
    return
  }

  res.status(405).json({ error: 'Método no permitido.' })
})
