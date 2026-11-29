import { DISPLAY_NAME_MAX, randomId, sanitizeDisplayName, sanitizeXHandle } from '../../src/shared/leaderboard-core.js'
import { mapLimit, type DataStore } from './store.js'
import type { ApiResult } from './leaderboard-handler.js'

/**
 * Layout in the private store:
 *   reports/V-….json (+ .jpg/.png)            open
 *   reports/dismissed/V-….json (+ image)      removed from the in-game queue by a player (soft delete)
 *   reports/resolved/V-….json (+ image)       resolved by the dev via `npm run reports:resolve`
 */
export const REPORTS_PREFIX = 'reports/'
export const REPORT_ID_RE = /^V-\d{8}-\d{6}-[a-z0-9]{4}$/
const MAX_SCREENSHOT_BYTES = 4 * 1024 * 1024
const MAX_LISTED = 50

export interface RemoteReport {
  id: string
  status: 'open' | 'dismissed' | 'resolved'
  createdAt: string
  summary: string
  note: string
  chamber: string
  reporterName: string | null
  xHandle: string | null
  replayCode: string
  screenshotBlob: string | null
  snapshot: Record<string, unknown> & { ch: string; note?: string }
  trail: unknown
  dismissedAt?: string
  resolvedAt?: string
}

const fail = (status: number, error: string): ApiResult => ({ status, body: { ok: false, error } })
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

export function newReportId(now = new Date()): string {
  const iso = now.toISOString() // 2026-11-29T15:30:12.345Z
  return `V-${iso.slice(0, 10).replace(/-/g, '')}-${iso.slice(11, 19).replace(/:/g, '')}-${randomId(2)}`
}

export function decodeScreenshot(dataUrl: unknown): { bytes: Uint8Array; ext: 'jpg' | 'png'; contentType: string } | null {
  if (typeof dataUrl !== 'string') return null
  const m = dataUrl.match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/)
  if (!m) return null
  const binary = atob(m[2])
  if (binary.length > MAX_SCREENSHOT_BYTES) return null
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return m[1] === 'jpeg' ? { bytes, ext: 'jpg', contentType: 'image/jpeg' } : { bytes, ext: 'png', contentType: 'image/png' }
}

async function openReportPaths(store: DataStore) {
  return (await store.list(REPORTS_PREFIX, { folded: true }))
    .filter((p) => /^reports\/V-[^/]+\.json$/.test(p))
    .sort()
    .reverse()
}

export async function handleReports(method: string, body: unknown, id: string | undefined, store: DataStore): Promise<ApiResult> {
  if (method === 'GET' && !id) {
    const paths = await openReportPaths(store)
    const items = (await mapLimit(paths.slice(0, MAX_LISTED), 8, (p) => store.getJson<RemoteReport>(p).catch(() => null))).filter(
      (r): r is RemoteReport => !!r,
    )
    return {
      status: 200,
      body: {
        ok: true,
        openCount: paths.length,
        reports: items.map((r) => ({ id: r.id, status: r.status, createdAt: r.createdAt, summary: r.summary, note: r.note, chamber: r.chamber })),
      },
    }
  }

  if (method === 'POST' && !id) {
    const p = body as Record<string, unknown> | null
    const snapshot = p?.snapshot as RemoteReport['snapshot'] | undefined
    if (!snapshot || typeof snapshot !== 'object' || typeof snapshot.ch !== 'string' || !/^chamber\d{2}$/.test(snapshot.ch))
      return fail(400, 'Invalid report payload')
    const reportId = newReportId()
    let screenshotBlob: string | null = null
    const shot = decodeScreenshot(p!.screenshot)
    if (shot) {
      screenshotBlob = `${REPORTS_PREFIX}${reportId}.${shot.ext}`
      await store.putBinary(screenshotBlob, shot.bytes, shot.contentType)
    }
    const reporterName = sanitizeDisplayName(p!.reporterName)
    const xHandle = sanitizeXHandle(p!.xHandle)
    const trail = p!.trail && typeof p!.trail === 'object' ? p!.trail : { samples: [], events: [] }
    const record: RemoteReport = {
      id: reportId,
      status: 'open',
      createdAt: new Date().toISOString(),
      summary: str(p!.summary, 300),
      note: str(snapshot.note, 240),
      chamber: snapshot.ch,
      reporterName: reporterName ? reporterName.slice(0, DISPLAY_NAME_MAX) : null,
      xHandle: xHandle ?? null,
      replayCode: str(p!.replayCode, 8000),
      screenshotBlob,
      snapshot,
      trail,
    }
    await store.putJson(`${REPORTS_PREFIX}${reportId}.json`, record)
    const openCount = (await openReportPaths(store)).length
    return { status: 200, body: { ok: true, id: reportId, openCount } }
  }

  if (method === 'DELETE') {
    if (!id || !REPORT_ID_RE.test(id)) return fail(400, 'Invalid report id')
    const moved = await moveReport(store, id, 'dismissed')
    if (!moved) return fail(404, 'Report not found')
    return { status: 200, body: { ok: true, id, openCount: (await openReportPaths(store)).length } }
  }

  return fail(405, 'Method not allowed')
}

/** Move an open report (JSON + screenshot) into reports/<status>/ and stamp its status. */
export async function moveReport(store: DataStore, id: string, status: 'dismissed' | 'resolved'): Promise<RemoteReport | null> {
  const src = `${REPORTS_PREFIX}${id}.json`
  const record = await store.getJson<RemoteReport>(src)
  if (!record) return null
  const folder = `${REPORTS_PREFIX}${status}/`
  if (record.screenshotBlob) {
    const ext = record.screenshotBlob.split('.').pop()
    const to = `${folder}${id}.${ext}`
    await store.move(record.screenshotBlob, to).catch(() => undefined)
    record.screenshotBlob = to
  }
  record.status = status
  record[status === 'resolved' ? 'resolvedAt' : 'dismissedAt'] = new Date().toISOString()
  await store.putJson(`${folder}${id}.json`, record)
  await store.del([src])
  return record
}
