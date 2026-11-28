import { requireAdmin } from '../../../_lib/auth.js'
import { handleApi, readJsonBody } from '../../../_lib/http.js'
import { getRepository } from '../../../_lib/repository.js'

export default handleApi(async (req, res) => {
  const admin = requireAdmin(req, res)
  if (!admin) return

  const repo = getRepository()

  if (req.method === 'GET') {
    const guests = await repo.listGuests()
    res.status(200).json({ guests })
    return
  }

  if (req.method === 'POST') {
    const body = await readJsonBody(req)
    const guest = await repo.createGuest(body)
    res.status(201).json({
      guest,
      message: 'Huésped registrado correctamente.',
    })
    return
  }

  res.status(405).json({ error: 'Método no permitido.' })
})
