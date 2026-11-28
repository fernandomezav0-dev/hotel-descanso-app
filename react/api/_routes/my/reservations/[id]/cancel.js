import { requireAuth } from '../../../../_lib/auth.js'
import { handleApi, readJsonBody } from '../../../../_lib/http.js'
import { getRepository } from '../../../../_lib/repository.js'

export default handleApi(async (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return

  if (req.method !== 'PATCH') {
    res.status(405).json({ error: 'Método no permitido.' })
    return
  }

  const repo = getRepository()
  const body = await readJsonBody(req)
  const reservation = await repo.cancelReservation(req.query?.id, body?.reason ?? '', user)

  res.status(200).json({
    reservation,
    message: 'La reserva fue anulada.',
  })
})
