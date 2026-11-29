import {
  buildBoards,
  EDIT_TOKEN_RE,
  aggregate,
  mergeClearMaps,
  PLAYER_ID_RE,
  sanitizeClearMap,
  sanitizeDisplayName,
  sanitizeXHandle,
  sha256Hex,
  verifyToken,
  type PlayerRecord,
} from '../../src/shared/leaderboard-core.js'
import { mapLimit, type DataStore } from './store.js'

export interface ApiResult {
  status: number
  body: unknown
}

export const PLAYERS_PREFIX = 'leaderboard/players/'
const playerPath = (id: string) => `${PLAYERS_PREFIX}${id}.json`
const MAX_PLAYERS_READ = 2000

const fail = (status: number, error: string): ApiResult => ({ status, body: { ok: false, error } })

/** Short per-instance cache so a burst of menu opens does not re-read every blob. Writes invalidate it. */
let cache: { at: number; records: PlayerRecord[] } | null = null
const CACHE_MS = 5_000
export const clearLeaderboardCache = () => void (cache = null)

function isRecord(r: unknown): r is PlayerRecord {
  const x = r as PlayerRecord
  return !!x && typeof x === 'object' && typeof x.playerId === 'string' && typeof x.displayName === 'string'
}

async function readAll(store: DataStore): Promise<PlayerRecord[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.records
  const paths = (await store.list(PLAYERS_PREFIX, { folded: true })).filter((p) => p.endsWith('.json')).slice(0, MAX_PLAYERS_READ)
  const records = (await mapLimit(paths, 16, (p) => store.getJson<PlayerRecord>(p).catch(() => null))).filter(isRecord)
  cache = { at: Date.now(), records }
  return records
}

function readCreds(body: Record<string, unknown>): { playerId: string; editToken: string } | null {
  const { playerId, editToken } = body
  if (typeof playerId !== 'string' || !PLAYER_ID_RE.test(playerId)) return null
  if (typeof editToken !== 'string' || !EDIT_TOKEN_RE.test(editToken)) return null
  return { playerId, editToken }
}

export async function handleLeaderboard(method: string, body: unknown, query: Record<string, unknown>, store: DataStore): Promise<ApiResult> {
  if (method === 'GET') {
    const records = await readAll(store)
    return { status: 200, body: { ok: true, players: records.length, generatedAt: new Date().toISOString(), ...buildBoards(records) } }
  }

  const input = { ...query, ...(body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {}) }
  const creds = readCreds(input)
  if (method !== 'POST' && method !== 'DELETE') return fail(405, 'Method not allowed')
  if (!creds) return fail(400, 'Invalid playerId or editToken')
  const path = playerPath(creds.playerId)
  const existing = await store.getJson<PlayerRecord>(path)
  if (existing && !(await verifyToken(creds.editToken, existing.tokenHash))) return fail(403, 'Token does not match this player')

  if (method === 'DELETE') {
    if (existing) await store.del([path])
    clearLeaderboardCache()
    return { status: 200, body: { ok: true, deleted: !!existing } }
  }

  const displayName = sanitizeDisplayName(input.displayName)
  if (!displayName) return fail(400, 'Display name must be 1–28 characters')
  const xHandle = sanitizeXHandle(input.xHandle)
  if (xHandle === undefined) return fail(400, 'X handle must be 1–15 letters, numbers or underscores')

  const now = new Date().toISOString()
  // Multi-device friendly: union clears and keep each chamber's best time.
  // A Legendary clear is also a Standard clear (same rule as the client).
  const legendary = mergeClearMaps(existing?.legendary ?? {}, sanitizeClearMap(input.legendary, 'legendary'))
  const standard = mergeClearMaps(mergeClearMaps(existing?.standard ?? {}, sanitizeClearMap(input.standard, 'standard')), legendary)
  // updatedAt doubles as the ranking tie-breaker ("got there first"), so only progress changes move it.
  const progressChanged =
    !existing || JSON.stringify([existing.standard, existing.legendary]) !== JSON.stringify([standard, legendary])
  const record: PlayerRecord = {
    v: 1,
    playerId: creds.playerId,
    tokenHash: existing?.tokenHash ?? (await sha256Hex(creds.editToken)),
    displayName,
    xHandle,
    standard,
    legendary,
    createdAt: existing?.createdAt ?? now,
    updatedAt: progressChanged ? now : existing!.updatedAt,
  }
  await store.putJson(path, record)
  clearLeaderboardCache()
  return {
    status: 200,
    body: {
      ok: true,
      created: !existing,
      player: { playerId: record.playerId, displayName, xHandle, standard: aggregate(standard), legendary: aggregate(legendary), updatedAt: record.updatedAt },
    },
  }
}
