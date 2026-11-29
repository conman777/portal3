/**
 * FOLDLINE leaderboard core — pure, dependency-free logic shared by the browser client,
 * the Vercel serverless functions (api/) and the Vite dev middleware.
 * No DOM, no Node globals, no imports from src/levels (keeps function bundles tiny).
 */

/** The 31 real chambers. Kept in sync with src/levels/registry.ts by tests/leaderboard.test.ts. */
export const CHAMBER_IDS: readonly string[] = Array.from({ length: 31 }, (_, i) => `chamber${String(i + 1).padStart(2, '0')}`)
export const CHAMBER_COUNT = CHAMBER_IDS.length
const CHAMBER_SET = new Set(CHAMBER_IDS)
export const isChamberId = (id: unknown): id is string => typeof id === 'string' && CHAMBER_SET.has(id)

/** Clear times outside this window are treated as untimed (clear still counts). */
export const MIN_CLEAR_MS = 1_000
export const MAX_CLEAR_MS = 6 * 60 * 60 * 1000
export const MAX_LEGENDARY_CLEAR_MS = 10 * 60 * 1000

export const DISPLAY_NAME_MAX = 28
export type BoardKind = 'standard' | 'legendary'

/** chamberId → best clear time in ms, or null when cleared without a recorded time. */
export type ClearMap = Record<string, number | null>

export interface ProgressPayload {
  standard: ClearMap
  legendary: ClearMap
}

export interface PlayerRecord {
  v: 1
  playerId: string
  tokenHash: string
  displayName: string
  xHandle: string | null
  standard: ClearMap
  legendary: ClearMap
  createdAt: string
  updatedAt: string
}

export interface BoardTotals {
  clearedCount: number
  timedCount: number
  /** Sum of best times over timed clears; null when no clear has a time. */
  totalTimeMs: number | null
}

export interface PublicEntry extends BoardTotals {
  rank: number
  playerId: string
  displayName: string
  xHandle: string | null
  complete: boolean
  updatedAt: string
}

export interface Boards {
  standard: PublicEntry[]
  legendary: PublicEntry[]
}

// ───────────────────────── Sanitization ─────────────────────────

// Control chars, zero-width / bidi overrides, and angle brackets (defence in depth; UI renders via textContent).
const STRIP_RANGES: [number, number][] = [[0x00, 0x1f], [0x7f, 0x9f], [0x200b, 0x200f], [0x2028, 0x202e], [0x2060, 0x206f], [0xfeff, 0xfeff], [0x3c, 0x3c], [0x3e, 0x3e]]
const hex4 = (n: number) => n.toString(16).padStart(4, '0')
const STRIP_RE = new RegExp('[' + STRIP_RANGES.map(([a, b]) => `\\u${hex4(a)}-\\u${hex4(b)}`).join('') + ']', 'g')

export function sanitizeDisplayName(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const clean = input.normalize('NFC').replace(STRIP_RE, '').replace(/\s+/g, ' ').trim()
  const chars = Array.from(clean)
  if (chars.length < 1 || chars.length > DISPLAY_NAME_MAX) return null
  return clean
}

export const X_HANDLE_RE = /^[A-Za-z0-9_]{1,15}$/

/**
 * Accepts "@name", "name", "x.com/name", "https://twitter.com/name?s=1" …
 * Returns the bare handle, null for "no handle", or undefined when the input is invalid.
 */
export function sanitizeXHandle(input: unknown): string | null | undefined {
  if (input === null || input === undefined) return null
  if (typeof input !== 'string') return undefined
  let s = input.trim()
  if (!s) return null
  s = s.replace(/^https?:\/\//i, '').replace(/^(?:www\.|mobile\.)/i, '')
  s = s.replace(/^(?:x|twitter)\.com\//i, '')
  s = s.split(/[/?#]/)[0]
  s = s.replace(/^@+/, '')
  return X_HANDLE_RE.test(s) ? s : undefined
}

export const PLAYER_ID_RE = /^[A-Za-z0-9_-]{16,64}$/
export const EDIT_TOKEN_RE = /^[A-Za-z0-9_-]{32,128}$/

export function clampClearTime(ms: unknown, board: BoardKind): number | null {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return null
  const max = board === 'legendary' ? MAX_LEGENDARY_CLEAR_MS : MAX_CLEAR_MS
  if (ms < MIN_CLEAR_MS || ms > max) return null
  return Math.round(ms)
}

/** Keeps only real chamber IDs, clamps times; unknown keys and junk values are dropped. */
export function sanitizeClearMap(input: unknown, board: BoardKind): ClearMap {
  const out: ClearMap = {}
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out
  for (const [id, value] of Object.entries(input as Record<string, unknown>)) {
    if (!isChamberId(id)) continue
    if (value === null || value === true || value === 0) out[id] = null
    else if (typeof value === 'number') out[id] = clampClearTime(value, board)
  }
  return out
}

/** Merge two clear maps keeping the best (lowest) recorded time per chamber. */
export function mergeClearMaps(a: ClearMap, b: ClearMap): ClearMap {
  const out: ClearMap = { ...a }
  for (const [id, t] of Object.entries(b)) {
    const prev = out[id]
    if (!(id in out)) out[id] = t
    else if (t !== null && (prev === null || prev === undefined || t < prev)) out[id] = t
  }
  return out
}

// ───────────────────────── Aggregation & ranking ─────────────────────────

export function aggregate(map: ClearMap): BoardTotals {
  let clearedCount = 0,
    timedCount = 0,
    total = 0
  for (const id of CHAMBER_IDS) {
    if (!(id in map)) continue
    clearedCount++
    const t = map[id]
    if (typeof t === 'number') {
      timedCount++
      total += t
    }
  }
  return { clearedCount, timedCount, totalTimeMs: timedCount ? total : null }
}

type Rankable = BoardTotals & { displayName: string; updatedAt: string; playerId: string }

/** clearedCount desc → timed before untimed → totalTimeMs asc → earliest update → name → id. */
export function compareEntries(a: Rankable, b: Rankable): number {
  if (a.clearedCount !== b.clearedCount) return b.clearedCount - a.clearedCount
  const at = a.totalTimeMs !== null,
    bt = b.totalTimeMs !== null
  if (at !== bt) return at ? -1 : 1
  if (at && bt && a.totalTimeMs !== b.totalTimeMs) return a.totalTimeMs! - b.totalTimeMs!
  if (a.updatedAt !== b.updatedAt) return a.updatedAt < b.updatedAt ? -1 : 1
  const n = a.displayName.localeCompare(b.displayName)
  if (n) return n
  return a.playerId < b.playerId ? -1 : a.playerId > b.playerId ? 1 : 0
}

/** Rank one board (Legendary only lists players with at least one Legendary clear). */
export function rankBoard(records: Pick<PlayerRecord, 'playerId' | 'displayName' | 'xHandle' | 'standard' | 'legendary' | 'updatedAt'>[], board: BoardKind): PublicEntry[] {
  const rows = records
    .map((r) => ({
      playerId: r.playerId,
      displayName: r.displayName,
      xHandle: r.xHandle ?? null,
      updatedAt: r.updatedAt,
      ...aggregate(r[board] ?? {}),
    }))
    .filter((r) => board === 'standard' || r.clearedCount > 0)
    .map((r) => ({ ...r, rank: 0, complete: r.clearedCount >= CHAMBER_COUNT }))
  return assignRanks(rows)
}

/** Sort and assign shared ranks: players with equal count + time share a rank (1, 2, 2, 4). */
export function assignRanks<T extends Rankable & { rank: number }>(rows: T[]): T[] {
  const sorted = [...rows].sort(compareEntries)
  let rank = 0
  return sorted.map((r, i) => {
    const prev = sorted[i - 1]
    if (!prev || prev.clearedCount !== r.clearedCount || prev.totalTimeMs !== r.totalTimeMs) rank = i + 1
    return { ...r, rank }
  })
}

export function buildBoards(records: PlayerRecord[]): Boards {
  return { standard: rankBoard(records, 'standard'), legendary: rankBoard(records, 'legendary') }
}

// ───────────────────────── Formatting ─────────────────────────

/** 83_000 → "01:23"; 3_723_000 → "01:02:03"; null → "—". */
export function formatTotalTime(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—'
  const s = Math.round(ms / 1000)
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    sec = s % 60
  const p = (n: number) => String(n).padStart(2, '0')
  return h ? `${p(h)}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`
}

// ───────────────────────── Tokens ─────────────────────────

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export async function verifyToken(token: string, tokenHash: string): Promise<boolean> {
  return constantTimeEqual(await sha256Hex(token), tokenHash)
}

/** URL-safe random string from crypto.getRandomValues (works on non-secure origins, unlike randomUUID). */
export function randomId(bytes = 24): string {
  const buf = new Uint8Array(bytes)
  crypto.getRandomValues(buf)
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('')
}
