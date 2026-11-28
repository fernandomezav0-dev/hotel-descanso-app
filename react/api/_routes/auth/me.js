import { getSessionUser } from '../../_lib/auth.js'
import { handleApi } from '../../_lib/http.js'

export default handleApi(async (req, res) => {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Método no permitido.' })
    return
  }

  const user = getSessionUser(req)
  res.status(200).json({
    authenticated: Boolean(user),
    user,
  })
})
