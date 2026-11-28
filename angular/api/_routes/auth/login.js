import {
  requireAuthSecret,
  runDummyPasswordCheck,
  setSessionCookie,
  signSessionToken,
  verifyAdminCredentials,
  verifyPassword,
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

  const identifier = String(body?.identifier ?? body?.email ?? body?.username ?? '').trim()
  const password = String(body?.password ?? '')

  if (!identifier || !password) {
    await runDummyPasswordCheck(password)
    res.status(401).json({ error: 'Credenciales inválidas.' })
    return
  }

  const adminUser = await verifyAdminCredentials(identifier, password)
  if (adminUser) {
    const token = signSessionToken(adminUser, secret)
    setSessionCookie(req, res, token)
    res.status(200).json({ user: adminUser })
    return
  }

  const dbUser = await repo.findUserByIdentifier(identifier)
  if (!dbUser) {
    await runDummyPasswordCheck(password)
    res.status(401).json({ error: 'Credenciales inválidas.' })
    return
  }

  const passwordValid = await verifyPassword(password, dbUser.passwordHash)
  if (!passwordValid) {
    res.status(401).json({ error: 'Credenciales inválidas.' })
    return
  }

  const sessionUser = {
    id: dbUser.id,
    role: dbUser.role,
    guestId: dbUser.guestId,
    username: dbUser.username,
    email: dbUser.email,
    name: dbUser.name,
  }
  const token = signSessionToken(sessionUser, secret)
  setSessionCookie(req, res, token)
  res.status(200).json({ user: sessionUser })
})
