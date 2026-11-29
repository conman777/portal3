import type { VercelRequest, VercelResponse } from '@vercel/node'
import type { ApiResult } from './leaderboard-handler.js'

export function send(res: VercelResponse, result: ApiResult) {
  res.setHeader('Cache-Control', 'no-store')
  res.status(result.status).json(result.body)
}

export function wrap(fn: (req: VercelRequest) => Promise<ApiResult>) {
  return async (req: VercelRequest, res: VercelResponse) => {
    if (!process.env.BLOB_READ_WRITE_TOKEN) return send(res, { status: 503, body: { ok: false, error: 'Storage not configured' } })
    try {
      send(res, await fn(req))
    } catch (err) {
      console.error(err)
      send(res, { status: 500, body: { ok: false, error: 'Internal error' } })
    }
  }
}

export const firstQuery = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
