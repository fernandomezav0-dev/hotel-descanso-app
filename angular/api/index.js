import { dispatchApiRequest } from './_router.js'

export default async function handler(req, res) {
  const parsed = new URL(req.url || '/', 'http://127.0.0.1')
  const forwardedPath = parsed.searchParams.get('__path')
  if (forwardedPath !== null && (parsed.pathname === '/api/index' || parsed.pathname === '/api')) {
    parsed.searchParams.delete('__path')
    const cleanSuffix = forwardedPath.replace(/^\/+/, '')
    const qs = parsed.searchParams.toString()
    req.url = '/api/' + cleanSuffix + (qs ? '?' + qs : '')
  }
  await dispatchApiRequest(req, res)
}
