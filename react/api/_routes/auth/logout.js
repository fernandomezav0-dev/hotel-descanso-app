import { clearSessionCookie } from '../../_lib/auth.js'
import { handleApi } from '../../_lib/http.js'

export default handleApi(async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método no permitido.' })
    return
  }

  clearSessionCookie(req, res)
  res.status(200).json({ ok: true })
})
