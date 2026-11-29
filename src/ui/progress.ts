/**
 * Persistent per-chamber progress + the optional leaderboard profile.
 * Everything lives in localStorage; nothing leaves the browser unless the player opts in.
 */
import {
  aggregate,
  CHAMBER_IDS,
  mergeClearMaps,
  randomId,
  sanitizeClearMap,
  type BoardTotals,
  type Boards,
  type ClearMap,
  type ProgressPayload,
} from '../shared/leaderboard-core'

const PROGRESS_KEY = 'foldline.progress.v1'
const PROFILE_KEY = 'foldline.profile.v1'
const SYNCED_KEY = 'foldline.profile.synced'
export const PROFILE_EVENT = 'foldline:profile'

export interface Profile {
  playerId: string
  editToken: string
  displayName: string
  xHandle: string | null
  joined: boolean
}

const read = <T>(storage: () => Storage, key: string): T | null => {
  try {
    const raw = storage().getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Private mode / quota: progress just stays in memory for this session.
  }
}
const flag = (storage: () => Storage, key: string) => {
  try {
    return !!storage().getItem(key)
  } catch {
    return false
  }
}

/**
 * Progress from storage, plus clears recorded before timing existed:
 * sessionStorage "aperture.solved.*" (standard) and localStorage "aperture.legendary.solved.*" (legendary)
 * become untimed clears. A Legendary clear also counts as a Standard clear.
 */
export function loadProgress(): ProgressPayload {
  const saved = read<ProgressPayload>(() => localStorage, PROGRESS_KEY)
  let standard = sanitizeClearMap(saved?.standard, 'standard')
  let legendary = sanitizeClearMap(saved?.legendary, 'legendary')
  const legacyStd: ClearMap = {},
    legacyLeg: ClearMap = {}
  for (const id of CHAMBER_IDS) {
    if (flag(() => sessionStorage, 'aperture.solved.' + id)) legacyStd[id] = null
    if (flag(() => localStorage, 'aperture.legendary.solved.' + id)) legacyLeg[id] = null
  }
  legendary = mergeClearMaps(legendary, legacyLeg)
  standard = mergeClearMaps(mergeClearMaps(standard, legacyStd), legendary)
  return { standard, legendary }
}

/** Record a clear; keeps the best time per chamber. Returns true when it improved anything. */
export function recordChamberClear(id: string, ms: number, legendaryRun: boolean): boolean {
  const before = loadProgress()
  const entry = (board: 'standard' | 'legendary') => sanitizeClearMap({ [id]: ms }, board)
  let next: ProgressPayload = { standard: mergeClearMaps(before.standard, entry('standard')), legendary: before.legendary }
  if (legendaryRun) next = { standard: next.standard, legendary: mergeClearMaps(before.legendary, entry('legendary')) }
  const changed = JSON.stringify(next) !== JSON.stringify(before)
  write(PROGRESS_KEY, next)
  return changed
}

export function progressTotals(p = loadProgress()): { standard: BoardTotals; legendary: BoardTotals } {
  return { standard: aggregate(p.standard), legendary: aggregate(p.legendary) }
}

// ───────────────────────── Profile ─────────────────────────

export function getProfile(): Profile | null {
  const p = read<Profile>(() => localStorage, PROFILE_KEY)
  return p && typeof p.playerId === 'string' && typeof p.editToken === 'string' ? p : null
}
export const getJoinedProfile = () => {
  const p = getProfile()
  return p?.joined ? p : null
}

function saveProfile(p: Profile) {
  write(PROFILE_KEY, p)
  try {
    window.dispatchEvent(new CustomEvent(PROFILE_EVENT))
  } catch {
    // Non-browser (tests)
  }
}

function identity(): Pick<Profile, 'playerId' | 'editToken'> {
  const p = getProfile()
  return p ?? { playerId: randomId(16), editToken: randomId(32) }
}

type ApiPlayer = { displayName: string; xHandle: string | null; standard: BoardTotals; legendary: BoardTotals }
export type SaveResult = { ok: true; player: ApiPlayer } | { ok: false; error: string }

async function post(profile: Pick<Profile, 'playerId' | 'editToken' | 'displayName' | 'xHandle'>): Promise<SaveResult> {
  try {
    const res = await fetch('/api/leaderboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...profile, ...loadProgress() }),
    })
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; player?: ApiPlayer }
    if (!res.ok || !data.ok || !data.player) return { ok: false, error: data.error ?? `Leaderboard unavailable (${res.status})` }
    return { ok: true, player: data.player }
  } catch {
    return { ok: false, error: 'Leaderboard unavailable — check your connection' }
  }
}

/** Create or update the player's entry (opt in). */
export async function joinLeaderboard(displayName: string, xHandle: string | null): Promise<SaveResult> {
  const id = identity()
  const res = await post({ ...id, displayName, xHandle })
  if (res.ok) {
    saveProfile({ ...id, displayName: res.player.displayName, xHandle: res.player.xHandle, joined: true })
    markSynced()
  }
  return res
}

/** Delete the player's entry from the server and stop syncing. */
export async function leaveLeaderboard(): Promise<{ ok: boolean; error?: string }> {
  const p = getProfile()
  if (!p) return { ok: true }
  try {
    const res = await fetch('/api/leaderboard', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId: p.playerId, editToken: p.editToken }),
    })
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
    if (!res.ok || !data.ok) return { ok: false, error: data.error ?? `Could not leave (${res.status})` }
  } catch {
    return { ok: false, error: 'Leaderboard unavailable — check your connection' }
  }
  // Rotate the identity: the old playerId was public on the board, so a fresh one means nobody can squat it
  // and block a later rejoin. Name/handle stay as form prefill only.
  saveProfile({ playerId: randomId(16), editToken: randomId(32), displayName: p.displayName, xHandle: p.xHandle, joined: false })
  try {
    localStorage.removeItem(SYNCED_KEY)
  } catch {
    // ignore
  }
  return { ok: true }
}

const progressSignature = () => JSON.stringify(loadProgress())
function markSynced() {
  try {
    localStorage.setItem(SYNCED_KEY, progressSignature())
  } catch {
    // ignore
  }
}

let syncing: Promise<void> | null = null
/** Push local progress if (and only if) the player opted in and something changed since the last sync. */
export function syncLeaderboard(force = false): Promise<void> {
  const p = getJoinedProfile()
  if (!p) return Promise.resolve()
  let last: string | null = null
  try {
    last = localStorage.getItem(SYNCED_KEY)
  } catch {
    // ignore
  }
  if (!force && last === progressSignature()) return Promise.resolve()
  if (syncing) return syncing.then(() => syncLeaderboard(force))
  syncing = post(p)
    .then((res) => {
      if (res.ok) markSynced()
    })
    .finally(() => (syncing = null))
  return syncing
}

export async function fetchBoards(): Promise<(Boards & { players: number }) | null> {
  try {
    const res = await fetch('/api/leaderboard', { cache: 'no-store' })
    if (!res.ok) return null
    const data = (await res.json()) as Boards & { ok?: boolean; players?: number }
    if (!data.ok || !Array.isArray(data.standard) || !Array.isArray(data.legendary)) return null
    return { standard: data.standard, legendary: data.legendary, players: data.players ?? data.standard.length }
  } catch {
    return null
  }
}
