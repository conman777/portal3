import { defineConfig, loadEnv, type Plugin } from 'vite'
import { BlobStore } from './api/_lib/blob-store'
import { leaderboardDevMiddleware } from './api/_lib/dev-middleware'
import { FileStore } from './api/_lib/file-store'
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

function bugReportApi(): Plugin {
  const reportsDir = resolve(__dirname, 'reports')

  function listReports(includeResolved = false) {
    if (!existsSync(reportsDir)) return []
    const files = readdirSync(reportsDir).filter((f) => /^R-\d+\.json$/.test(f))
    const items = []
    for (const file of files) {
      try {
        const data = JSON.parse(readFileSync(join(reportsDir, file), 'utf8'))
        if (includeResolved || data.status !== 'resolved') items.push(data)
      } catch {
        // Ignore malformed report files
      }
    }
    items.sort((a, b) => String(b.id).localeCompare(String(a.id)))
    return items
  }

  function nextReportId() {
    if (!existsSync(reportsDir)) return 'R-001'
    let max = 0
    for (const file of readdirSync(reportsDir)) {
      const m = file.match(/^R-(\d+)\.(?:json|png|jpg)$/)
      if (m) max = Math.max(max, Number(m[1]))
    }
    return 'R-' + String(max + 1).padStart(3, '0')
  }

  return {
    name: 'portal3-bug-report-api',
    configureServer(server) {
      server.middlewares.use('/api/reports', (req, res, next) => {
        const url = new URL(req.url || '/', 'http://localhost')
        const method = req.method || 'GET'
        const sendJson = (status: number, body: unknown) => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(body))
        }

        if (method === 'GET' && url.pathname === '/') {
          const all = url.searchParams.get('all') === '1'
          const items = listReports(all)
          return sendJson(200, {
            ok: true,
            openCount: items.filter((r) => r.status !== 'resolved').length,
            reports: items.map((r) => ({
              id: r.id,
              status: r.status ?? 'open',
              createdAt: r.createdAt,
              summary: r.summary,
              note: r.note ?? '',
              chamber: r.snapshot?.ch ?? '',
            })),
          })
        }

        if (method === 'POST' && url.pathname === '/') {
          const chunks: Buffer[] = []
          let bytes = 0
          req.on('data', (chunk: Buffer) => {
            bytes += chunk.length
            if (bytes <= 15 * 1024 * 1024) chunks.push(chunk)
          })
          req.on('end', () => {
            try {
              const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'))
              if (!payload?.snapshot || typeof payload.snapshot.ch !== 'string') {
                return sendJson(400, { ok: false, error: 'Invalid report payload' })
              }
              mkdirSync(reportsDir, { recursive: true })
              const id = nextReportId()
              let screenshotFile: string | null = null
              const shot = typeof payload.screenshot === 'string' ? payload.screenshot.match(/^data:image\/(png|jpeg);base64,(.+)$/) : null
              if (shot) {
                const ext = shot[1] === 'jpeg' ? 'jpg' : 'png'
                screenshotFile = `reports/${id}.${ext}`
                writeFileSync(join(reportsDir, `${id}.${ext}`), Buffer.from(shot[2], 'base64'))
              }
              const record = {
                id,
                status: 'open',
                createdAt: new Date().toISOString(),
                summary: payload.summary ?? '',
                note: typeof payload.snapshot.note === 'string' ? payload.snapshot.note : '',
                replayCode: payload.replayCode ?? '',
                reporterName: typeof payload.reporterName === 'string' ? payload.reporterName.slice(0, 28) : null,
                xHandle: typeof payload.xHandle === 'string' ? payload.xHandle.slice(0, 15) : null,
                screenshotFile,
                snapshot: payload.snapshot,
                trail: payload.trail ?? { samples: [], events: [] },
              }
              writeFileSync(join(reportsDir, `${id}.json`), JSON.stringify(record, null, 2))
              const openCount = listReports(false).length
              return sendJson(200, { ok: true, id, openCount })
            } catch (err) {
              return sendJson(500, { ok: false, error: String(err) })
            }
          })
          return
        }

        const idMatch = url.pathname.match(/^\/(R-\d+)$/)
        if (method === 'DELETE' && idMatch) {
          const id = idMatch[1]
          for (const ext of ['.json', '.png', '.jpg']) {
            const p = join(reportsDir, id + ext)
            if (existsSync(p)) unlinkSync(p)
          }
          return sendJson(200, { ok: true, id, openCount: listReports(false).length })
        }

        next()
      })
    },
  }
}

/**
 * Dev mirror of api/leaderboard.ts. Uses a local JSON store (.local-data/) so dev play never writes to the
 * production leaderboard; set FOLDLINE_DEV_BLOB=1 to hit the real private Blob store from .env.local instead.
 */
function leaderboardApi(mode: string): Plugin {
  return {
    name: 'foldline-leaderboard-api',
    configureServer(server) {
      const env = loadEnv(mode, __dirname, '')
      const useBlob = env.FOLDLINE_DEV_BLOB === '1' && !!env.BLOB_READ_WRITE_TOKEN
      const store = useBlob ? new BlobStore(env.BLOB_READ_WRITE_TOKEN) : new FileStore(resolve(__dirname, '.local-data'))
      server.middlewares.use('/api/leaderboard', leaderboardDevMiddleware(store))
    },
  }
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [bugReportApi(), leaderboardApi(mode)],
  server: {
    host: true,
    allowedHosts: true,
  },
}))
