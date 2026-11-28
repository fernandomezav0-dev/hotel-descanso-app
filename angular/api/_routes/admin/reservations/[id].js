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
    const reservation = await repo.updateReservation(id, {
      guestId: body?.guestId,
      roomId: body?.roomId,
      entry: body?.entry,
      exit: body?.exit,
      status: body?.status,
      observations: body?.observations,
      cancelReason: body?.cancelReason,
    })
    res.status(200).json({
      reservation,
      message: 'Reserva actualizada correctamente.',
    })
    return
  }

  if (req.method === 'DELETE') {
    const result = await repo.deleteReservation(id)
    res.status(200).json({
      ...result,
      message: 'Reserva eliminada correctamente.',
    })
    return
  }

  res.status(405).json({ error: 'Método no permitido.' })
})
