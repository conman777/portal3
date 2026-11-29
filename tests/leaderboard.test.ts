import { beforeEach, describe, expect, it } from 'vitest'
import {
  aggregate,
  buildBoards,
  CHAMBER_IDS,
  clampClearTime,
  constantTimeEqual,
  formatTotalTime,
  MAX_LEGENDARY_CLEAR_MS,
  mergeClearMaps,
  rankBoard,
  sanitizeClearMap,
  sanitizeDisplayName,
  sanitizeXHandle,
  sha256Hex,
  verifyToken,
  type PlayerRecord,
} from '../src/shared/leaderboard-core'
import { chambers } from '../src/levels/registry'
import { MemoryStore } from '../api/_lib/store'
import { clearLeaderboardCache, handleLeaderboard, PLAYERS_PREFIX } from '../api/_lib/leaderboard-handler'
import { decodeScreenshot, handleReports, newReportId, REPORT_ID_RE } from '../api/_lib/reports-handler'

const ID_A = 'a'.repeat(32),
  ID_B = 'b'.repeat(32)
const TOKEN_A = 'tA'.repeat(24),
  TOKEN_B = 'tB'.repeat(24)

const rec = (over: Partial<PlayerRecord> & { playerId: string }): PlayerRecord => ({
  v: 1,
  tokenHash: 'x',
  displayName: over.playerId,
  xHandle: null,
  standard: {},
  legendary: {},
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
})

describe('chamber ids', () => {
  it('match the 31 real chambers in the registry', () => {
    expect(CHAMBER_IDS).toEqual(chambers.map((c) => c.id))
    expect(CHAMBER_IDS).toHaveLength(31)
  })
})

describe('sanitizeDisplayName', () => {
  it('trims, collapses whitespace and strips control / zero-width / angle brackets', () => {
    expect(sanitizeDisplayName('  Ada   Lovelace ')).toBe('Ada Lovelace')
    expect(sanitizeDisplayName('Ne' + String.fromCharCode(0x200b) + 'o' + String.fromCharCode(7))).toBe('Neo')
    expect(sanitizeDisplayName('<script>x</script>')).toBe('scriptx/script')
    expect(sanitizeDisplayName('a\nb\tc')).toBe('abc')
  })
  it('enforces 1–28 characters (counted by code point)', () => {
    expect(sanitizeDisplayName('')).toBeNull()
    expect(sanitizeDisplayName('   ')).toBeNull()
    expect(sanitizeDisplayName('x'.repeat(28))).toBe('x'.repeat(28))
    expect(sanitizeDisplayName('x'.repeat(29))).toBeNull()
    expect(sanitizeDisplayName('🙂'.repeat(28))).toBe('🙂'.repeat(28))
    expect(sanitizeDisplayName(42)).toBeNull()
    expect(sanitizeDisplayName(null)).toBeNull()
  })
})

describe('sanitizeXHandle', () => {
  it('strips @, x.com/ and twitter.com/ forms', () => {
    expect(sanitizeXHandle('@jack')).toBe('jack')
    expect(sanitizeXHandle('jack_99')).toBe('jack_99')
    expect(sanitizeXHandle('x.com/jack')).toBe('jack')
    expect(sanitizeXHandle('https://x.com/jack?s=20')).toBe('jack')
    expect(sanitizeXHandle('https://www.twitter.com/@jack/status/1')).toBe('jack')
    expect(sanitizeXHandle('twitter.com/Jack')).toBe('Jack')
  })
  it('returns null for empty and undefined for invalid handles', () => {
    expect(sanitizeXHandle('')).toBeNull()
    expect(sanitizeXHandle('  ')).toBeNull()
    expect(sanitizeXHandle(undefined)).toBeNull()
    expect(sanitizeXHandle('way_too_long_handle')).toBeUndefined()
    expect(sanitizeXHandle('bad-handle')).toBeUndefined()
    expect(sanitizeXHandle('javascript:alert(1)')).toBeUndefined()
    expect(sanitizeXHandle('"><img>')).toBeUndefined()
    expect(sanitizeXHandle(5)).toBeUndefined()
  })
})

describe('clear maps', () => {
  it('drops unknown chambers and clamps implausible times to untimed', () => {
    const m = sanitizeClearMap({ chamber01: 12_345.6, chamber02: 10, chamber03: null, chamber99: 5000, __proto__x: 1, chamber04: 'fast', chamber05: 0 }, 'standard')
    expect(m).toEqual({ chamber01: 12_346, chamber02: null, chamber03: null, chamber05: null })
    expect(sanitizeClearMap([1, 2], 'standard')).toEqual({})
    expect(sanitizeClearMap('x', 'standard')).toEqual({})
  })
  it('applies the tighter Legendary ceiling', () => {
    expect(clampClearTime(MAX_LEGENDARY_CLEAR_MS + 1, 'legendary')).toBeNull()
    expect(clampClearTime(MAX_LEGENDARY_CLEAR_MS + 1, 'standard')).toBe(MAX_LEGENDARY_CLEAR_MS + 1)
    expect(clampClearTime(Number.NaN, 'standard')).toBeNull()
    expect(clampClearTime(Infinity, 'standard')).toBeNull()
  })
  it('merge keeps the best time and upgrades untimed clears', () => {
    expect(mergeClearMaps({ chamber01: 9000, chamber02: null }, { chamber01: 8000, chamber02: 7000, chamber03: null })).toEqual({
      chamber01: 8000,
      chamber02: 7000,
      chamber03: null,
    })
    expect(mergeClearMaps({ chamber01: 8000 }, { chamber01: 9000 })).toEqual({ chamber01: 8000 })
    expect(mergeClearMaps({ chamber01: 8000 }, { chamber01: null })).toEqual({ chamber01: 8000 })
  })
})

describe('aggregate', () => {
  it('counts clears and sums only timed ones', () => {
    expect(aggregate({})).toEqual({ clearedCount: 0, timedCount: 0, totalTimeMs: null })
    expect(aggregate({ chamber01: null, chamber02: null })).toEqual({ clearedCount: 2, timedCount: 0, totalTimeMs: null })
    expect(aggregate({ chamber01: 1500, chamber02: null, chamber03: 2500 })).toEqual({ clearedCount: 3, timedCount: 2, totalTimeMs: 4000 })
  })
})

describe('ranking', () => {
  const full = Object.fromEntries(CHAMBER_IDS.map((id) => [id, 60_000]))
  const records = [
    rec({ playerId: 'slow', standard: { chamber01: 9000, chamber02: 9000 } }),
    rec({ playerId: 'fast', standard: { chamber01: 3000, chamber02: 3000 } }),
    rec({ playerId: 'untimed', standard: { chamber01: null, chamber02: null } }),
    rec({ playerId: 'one', standard: { chamber01: 1000 } }),
    rec({ playerId: 'champ', standard: full, legendary: { chamber01: 20_000 } }),
    rec({ playerId: 'tie', standard: { chamber01: 3000, chamber02: 3000 }, updatedAt: '2026-02-01T00:00:00.000Z' }),
  ]
  it('sorts by clearedCount desc, then timed before untimed, then total time asc', () => {
    const board = rankBoard(records, 'standard')
    expect(board.map((r) => r.playerId)).toEqual(['champ', 'fast', 'tie', 'slow', 'untimed', 'one'])
    expect(board[0]).toMatchObject({ clearedCount: 31, complete: true, totalTimeMs: 31 * 60_000 })
  })
  it('shares ranks for identical count + time', () => {
    expect(rankBoard(records, 'standard').map((r) => r.rank)).toEqual([1, 2, 2, 4, 5, 6])
  })
  it('legendary board only lists players with a legendary clear', () => {
    const { legendary } = buildBoards(records)
    expect(legendary.map((r) => r.playerId)).toEqual(['champ'])
    expect(legendary[0]).toMatchObject({ clearedCount: 1, totalTimeMs: 20_000, complete: false })
  })
  it('never exposes the token hash', () => {
    const boards = buildBoards(records)
    expect(JSON.stringify(boards)).not.toContain('tokenHash')
  })
})

describe('formatTotalTime', () => {
  it('formats MM:SS and HH:MM:SS', () => {
    expect(formatTotalTime(null)).toBe('—')
    expect(formatTotalTime(0)).toBe('00:00')
    expect(formatTotalTime(83_000)).toBe('01:23')
    expect(formatTotalTime(59 * 60_000 + 59_400)).toBe('59:59')
    expect(formatTotalTime(3_723_000)).toBe('01:02:03')
    expect(formatTotalTime(36_000_000)).toBe('10:00:00')
  })
})

describe('tokens', () => {
  it('hashes with SHA-256 and verifies in constant time', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    const h = await sha256Hex(TOKEN_A)
    expect(await verifyToken(TOKEN_A, h)).toBe(true)
    expect(await verifyToken(TOKEN_B, h)).toBe(false)
    expect(constantTimeEqual('abc', 'abcd')).toBe(false)
  })
})

describe('leaderboard API handler', () => {
  let store: MemoryStore
  beforeEach(() => {
    store = new MemoryStore()
    clearLeaderboardCache()
  })
  const post = (body: Record<string, unknown>) => handleLeaderboard('POST', body, {}, store)

  it('creates an entry, stores only a token hash, and ranks it', async () => {
    const res = await post({ playerId: ID_A, editToken: TOKEN_A, displayName: ' Ada ', xHandle: '@ada_l', standard: { chamber01: 5000, chamber02: null } })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ ok: true, created: true, player: { displayName: 'Ada', xHandle: 'ada_l', standard: { clearedCount: 2, totalTimeMs: 5000 } } })
    const stored = await store.getJson<PlayerRecord>(`${PLAYERS_PREFIX}${ID_A}.json`)
    expect(stored!.tokenHash).toBe(await sha256Hex(TOKEN_A))
    expect(JSON.stringify(stored)).not.toContain(TOKEN_A)
    const get = await handleLeaderboard('GET', null, {}, store)
    expect(JSON.stringify(get.body)).not.toContain('tokenHash')
    expect((get.body as { standard: unknown[] }).standard).toHaveLength(1)
  })

  it('rejects updates and deletes with the wrong token (no hijacking)', async () => {
    await post({ playerId: ID_A, editToken: TOKEN_A, displayName: 'Ada' })
    const hijack = await post({ playerId: ID_A, editToken: TOKEN_B, displayName: 'Mallory' })
    expect(hijack.status).toBe(403)
    const del = await handleLeaderboard('DELETE', { playerId: ID_A, editToken: TOKEN_B }, {}, store)
    expect(del.status).toBe(403)
    expect((await store.getJson<PlayerRecord>(`${PLAYERS_PREFIX}${ID_A}.json`))!.displayName).toBe('Ada')
  })

  it('updates with the right token, merges best times, and folds legendary clears into standard', async () => {
    await post({ playerId: ID_A, editToken: TOKEN_A, displayName: 'Ada', standard: { chamber01: 9000 } })
    const res = await post({ playerId: ID_A, editToken: TOKEN_A, displayName: 'Ada v2', standard: { chamber01: 12_000, chamber02: 4000 }, legendary: { chamber03: 30_000 } })
    expect(res.status).toBe(200)
    const stored = (await store.getJson<PlayerRecord>(`${PLAYERS_PREFIX}${ID_A}.json`))!
    expect(stored.displayName).toBe('Ada v2')
    expect(stored.standard).toEqual({ chamber01: 9000, chamber02: 4000, chamber03: 30_000 })
    expect(stored.legendary).toEqual({ chamber03: 30_000 })
  })

  it('keeps updatedAt (the tie-breaker) unchanged when progress did not change', async () => {
    await post({ playerId: ID_A, editToken: TOKEN_A, displayName: 'Ada', standard: { chamber01: 9000 } })
    const first = (await store.getJson<PlayerRecord>(`${PLAYERS_PREFIX}${ID_A}.json`))!.updatedAt
    await new Promise((r) => setTimeout(r, 5))
    await post({ playerId: ID_A, editToken: TOKEN_A, displayName: 'Renamed', standard: { chamber01: 9000 } })
    expect((await store.getJson<PlayerRecord>(`${PLAYERS_PREFIX}${ID_A}.json`))!.updatedAt).toBe(first)
  })

  it('validates ids, tokens, names and handles', async () => {
    expect((await post({ playerId: 'short', editToken: TOKEN_A, displayName: 'Ada' })).status).toBe(400)
    expect((await post({ playerId: ID_A, editToken: 'tiny', displayName: 'Ada' })).status).toBe(400)
    expect((await post({ playerId: ID_A, editToken: TOKEN_A, displayName: '' })).status).toBe(400)
    expect((await post({ playerId: ID_A, editToken: TOKEN_A, displayName: 'x'.repeat(29) })).status).toBe(400)
    expect((await post({ playerId: ID_A, editToken: TOKEN_A, displayName: 'Ada', xHandle: 'not a handle!' })).status).toBe(400)
    expect((await post({ playerId: '../../etc/passwd'.padEnd(20, 'x'), editToken: TOKEN_A, displayName: 'Ada' })).status).toBe(400)
    expect(store.files.size).toBe(0)
  })

  it('deletes with the right token so players can opt out', async () => {
    await post({ playerId: ID_A, editToken: TOKEN_A, displayName: 'Ada' })
    await post({ playerId: ID_B, editToken: TOKEN_B, displayName: 'Bea' })
    const del = await handleLeaderboard('DELETE', { playerId: ID_A, editToken: TOKEN_A }, {}, store)
    expect(del).toMatchObject({ status: 200, body: { ok: true, deleted: true } })
    const get = await handleLeaderboard('GET', null, {}, store)
    expect((get.body as { standard: { playerId: string }[] }).standard.map((r) => r.playerId)).toEqual([ID_B])
  })
})

describe('reports API handler', () => {
  const snapshot = { v: 1, ch: 'chamber05', num: '05', note: 'stuck in wall' }
  const jpeg = 'data:image/jpeg;base64,' + btoa('fake-jpeg-bytes')

  it('generates sortable V- ids', () => {
    const id = newReportId(new Date('2026-11-29T15:30:12.345Z'))
    expect(id).toMatch(/^V-20261129-153012-[a-z0-9]{4}$/)
    expect(REPORT_ID_RE.test(id)).toBe(true)
  })

  it('decodes jpeg and png screenshots and rejects other types', () => {
    expect(decodeScreenshot(jpeg)).toMatchObject({ ext: 'jpg', contentType: 'image/jpeg' })
    expect(decodeScreenshot('data:image/png;base64,' + btoa('x'))).toMatchObject({ ext: 'png' })
    expect(decodeScreenshot('data:image/svg+xml;base64,' + btoa('<svg/>'))).toBeNull()
    expect(decodeScreenshot(null)).toBeNull()
  })

  it('stores, lists and soft-dismisses a report', async () => {
    const store = new MemoryStore()
    const res = await handleReports('POST', { summary: 'CH 05', replayCode: 'P3BUG-1:x', screenshot: jpeg, snapshot, trail: { samples: [], events: [] }, reporterName: 'Ada', xHandle: '@ada' }, undefined, store)
    expect(res.status).toBe(200)
    const { id, openCount } = res.body as { id: string; openCount: number }
    expect(openCount).toBe(1)
    expect(store.files.get(`reports/${id}.jpg`)?.contentType).toBe('image/jpeg')
    const saved = await store.getJson<Record<string, unknown>>(`reports/${id}.json`)
    expect(saved).toMatchObject({ id, status: 'open', note: 'stuck in wall', chamber: 'chamber05', reporterName: 'Ada', xHandle: 'ada', screenshotBlob: `reports/${id}.jpg` })

    const list = await handleReports('GET', null, undefined, store)
    expect(list.body).toMatchObject({ ok: true, openCount: 1, reports: [{ id, status: 'open', chamber: 'chamber05', note: 'stuck in wall' }] })

    expect((await handleReports('DELETE', null, 'R-001', store)).status).toBe(400)
    const del = await handleReports('DELETE', null, id, store)
    expect(del.body).toMatchObject({ ok: true, openCount: 0 })
    expect(await store.getJson(`reports/${id}.json`)).toBeNull()
    expect(await store.getJson(`reports/dismissed/${id}.json`)).toMatchObject({ status: 'dismissed', screenshotBlob: `reports/dismissed/${id}.jpg` })
    expect(store.files.has(`reports/dismissed/${id}.jpg`)).toBe(true)
  })

  it('rejects malformed payloads', async () => {
    const store = new MemoryStore()
    expect((await handleReports('POST', { snapshot: { ch: 'nope' } }, undefined, store)).status).toBe(400)
    expect((await handleReports('POST', null, undefined, store)).status).toBe(400)
    expect(store.files.size).toBe(0)
  })
})

describe('local progress', () => {
  class MemStorage {
    private m = new Map<string, string>()
    getItem(k: string) {
      return this.m.has(k) ? this.m.get(k)! : null
    }
    setItem(k: string, v: string) {
      this.m.set(k, String(v))
    }
    removeItem(k: string) {
      this.m.delete(k)
    }
  }
  beforeEach(() => {
    Object.assign(globalThis, { localStorage: new MemStorage(), sessionStorage: new MemStorage() })
  })

  it('records best times per mode and migrates pre-update untimed clears', async () => {
    const { loadProgress, progressTotals, recordChamberClear } = await import('../src/ui/progress')
    sessionStorage.setItem('aperture.solved.chamber01', '1')
    localStorage.setItem('aperture.legendary.solved.chamber02', '1')
    expect(progressTotals().standard).toEqual({ clearedCount: 2, timedCount: 0, totalTimeMs: null })
    expect(progressTotals().legendary).toEqual({ clearedCount: 1, timedCount: 0, totalTimeMs: null })

    expect(recordChamberClear('chamber01', 20_000, false)).toBe(true)
    expect(recordChamberClear('chamber01', 25_000, false)).toBe(false)
    recordChamberClear('chamber03', 40_000, true)
    const p = loadProgress()
    expect(p.standard).toEqual({ chamber01: 20_000, chamber02: null, chamber03: 40_000 })
    expect(p.legendary).toEqual({ chamber02: null, chamber03: 40_000 })
    expect(progressTotals().standard).toEqual({ clearedCount: 3, timedCount: 2, totalTimeMs: 60_000 })
  })

  it('only talks to the server after opting in, and rotates identity on leave', async () => {
    const { getProfile, joinLeaderboard, leaveLeaderboard, syncLeaderboard } = await import('../src/ui/progress')
    const calls: { method: string; body: Record<string, unknown> }[] = []
    Object.assign(globalThis, {
      window: { dispatchEvent: () => true },
      fetch: async (_url: string, init: { method: string; body: string }) => {
        const body = JSON.parse(init.body)
        calls.push({ method: init.method, body })
        const player = { displayName: body.displayName, xHandle: body.xHandle ?? null, standard: {}, legendary: {} }
        return new Response(JSON.stringify({ ok: true, player }), { status: 200 })
      },
    })
    await syncLeaderboard(true)
    expect(calls).toHaveLength(0) // anonymous: nothing leaves the device

    await joinLeaderboard('Ada', 'ada')
    const joined = getProfile()!
    expect(joined.joined).toBe(true)
    expect(calls.map((c) => c.method)).toEqual(['POST'])

    await leaveLeaderboard()
    const after = getProfile()!
    expect(calls.map((c) => c.method)).toEqual(['POST', 'DELETE'])
    expect(calls[1].body).toEqual({ playerId: joined.playerId, editToken: joined.editToken })
    expect(after.joined).toBe(false)
    expect(after.playerId).not.toBe(joined.playerId)
    expect(after.editToken).not.toBe(joined.editToken)
    expect(after.displayName).toBe('Ada')

    await syncLeaderboard(true)
    expect(calls).toHaveLength(2) // left: syncing stops
  })
})
