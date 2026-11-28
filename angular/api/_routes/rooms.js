import { DomainError, isValidIsoDate, nightsBetween } from '../_lib/domain.js'
import { handleApi } from '../_lib/http.js'
import { getRepository } from '../_lib/repository.js'

export default handleApi(async (req, res) => {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Método no permitido.' })
    return
  }

  const repo = getRepository()
  const entry = req.query?.entry ? String(req.query.entry).trim() : ''
  const exit = req.query?.exit ? String(req.query.exit).trim() : ''

  let queryRange = null
  if (entry || exit) {
    if (!isValidIsoDate(entry) || !isValidIsoDate(exit) || nightsBetween(entry, exit) < 1) {
      throw new DomainError(
        400,
        'Los parámetros entry y exit deben ser fechas YYYY-MM-DD válidas con exit > entry.',
      )
    }
    queryRange = { entry, exit }
  }

  const rooms = await repo.listPublicRooms(queryRange)
  res.status(200).json({ rooms })
})
