import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleLeaderboard } from './leaderboard-handler.js'
import type { DataStore } from './store.js'

function readBody(req: IncomingMessage, limit = 1024 * 1024): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let bytes = 0
    req.on('data', (c: Buffer) => {
      bytes += c.length
      if (bytes > limit) reject(new Error('Body too large'))
      else chunks.push(c)
    })
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      try {
        resolve(raw ? JSON.parse(raw) : null)
      } catch {
        resolve(null)
      }
    })
    req.on('error', reject)
  })
}

/** Vite dev mirror of api/leaderboard.ts, backed by any DataStore (local files by default). */
export function leaderboardDevMiddleware(store: DataStore) {
  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = new URL(req.url || '/', 'http://localhost')
    if (url.pathname !== '/' && url.pathname !== '') return next()
    const send = (status: number, body: unknown) => {
      res.statusCode = status
      res.setHeader('Content-Type', 'application/json')
      res.setHeader('Cache-Control', 'no-store')
      res.end(JSON.stringify(body))
    }
    try {
      const method = req.method || 'GET'
      const body = method === 'GET' ? null : await readBody(req)
      const result = await handleLeaderboard(method, body, Object.fromEntries(url.searchParams), store)
      send(result.status, result.body)
    } catch (err) {
      send(500, { ok: false, error: String(err) })
    }
  }
}
