import { requireAdmin } from '../../../_lib/auth.js'
import { handleApi, readJsonBody } from '../../../_lib/http.js'
import { getRepository } from '../../../_lib/repository.js'

export default handleApi(async (req, res) => {
  const admin = requireAdmin(req, res)
  if (!admin) return

  const repo = getRepository()

  if (req.method === 'GET') {
    const reservations = await repo.listReservations()
    res.status(200).json({ reservations })
    return
  }

  if (req.method === 'POST') {
    const body = await readJsonBody(req)
    const reservation = await repo.createReservation({
      guestId: body?.guestId,
      roomId: body?.roomId,
      entry: body?.entry,
      exit: body?.exit,
      status: body?.status || 'Confirmada',
      observations: body?.observations ?? '',
      cancelReason: body?.cancelReason ?? '',
    })
    res.status(201).json({
      reservation,
      message: 'Reserva registrada correctamente.',
    })
    return
  }

  res.status(405).json({ error: 'Método no permitido.' })
})
