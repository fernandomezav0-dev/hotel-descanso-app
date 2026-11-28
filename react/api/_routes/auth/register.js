import {
  hashPassword,
  requireAuthSecret,
  setSessionCookie,
  signSessionToken,
} from '../../_lib/auth.js'
import { handleApi, readJsonBody } from '../../_lib/http.js'
import { getRepository } from '../../_lib/repository.js'

export default handleApi(async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método no permitido.' })
    return
  }

  const secret = requireAuthSecret()
  const repo = getRepository()
  const body = await readJsonBody(req)

  const passwordHash = await hashPassword(body?.password)
  const user = await repo.registerGuest({
    name: body?.name,
    paternal: body?.paternal,
    maternal: body?.maternal,
    dni: body?.dni,
    phone: body?.phone,
    email: body?.email,
    passwordHash,
  })

  const token = signSessionToken(user, secret)
  setSessionCookie(req, res, token)
  res.status(201).json({ user })
})
