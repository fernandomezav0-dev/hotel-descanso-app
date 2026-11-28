import { requireAuth } from '../../../_lib/auth.js'
import { handleApi, readJsonBody } from '../../../_lib/http.js'
import { getRepository } from '../../../_lib/repository.js'

export default handleApi(async (req, res) => {
  const user = requireAuth(req, res)
  if (!user) return

  const repo = getRepository()

  if (req.method === 'GET') {
    const reservations =
      user.role === 'admin'
        ? await repo.listReservations()
        : await repo.listReservationsByGuest(user.guestId)
    res.status(200).json({ reservations })
    return
  }

  if (req.method === 'POST') {
    if (!user.guestId) {
      res.status(403).json({
        error: 'Solo una cuenta de huésped puede crear reservas personales desde este endpoint.',
      })
      return
    }
    const body = await readJsonBody(req)
    const reservation = await repo.createReservation({
      guestId: user.guestId,
      roomId: body?.roomId,
      entry: body?.entry,
      exit: body?.exit,
      observations: body?.observations ?? '',
      status: 'Confirmada',
    })
    res.status(201).json({
      reservation,
      message: 'Reserva registrada correctamente.',
    })
    return
  }

  res.status(405).json({ error: 'Método no permitido.' })
})
