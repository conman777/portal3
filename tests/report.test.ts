import { describe, expect, it } from 'vitest'
import { decodeBugReport, encodeBugReport, formatReportSummary, type BugReportSnapshot } from '../src/ui/report'

const sample: BugReportSnapshot = {
  v: 1,
  ch: 'chamber05',
  num: '05',
  mode: 'play',
  pos: [4.125, 1.8, 6.45],
  vel: [0.12, -3.4, 2.1],
  look: [1.571, -0.22, 0],
  flags: { grounded: false, crouch: false, held: 'cube-1', burn: 0 },
  portals: {
    blue: { panel: 'p-north', wall: 'north', pos: [4, 2.5, 0] },
    red: null,
  },
  cubes: [{ id: 'cube-1', kind: 'weighted', pos: [5.2, 2.1, 6.3] }],
  circuits: { on: ['btn-1'], doors: { exit: 0.5 } },
  gfx: { pref: 'auto', tier: 'high', dpr: 1.35, w: 1440, h: 900, touch: false, fps: 60 },
  errs: [],
  note: 'Audio said final chamber on 05',
}

describe('diagnostic bug report codes', () => {
  it('round-trips a full snapshot cleanly', () => {
    const code = encodeBugReport(sample)
    expect(code.startsWith('P3BUG-1:')).toBe(true)
    const decoded = decodeBugReport(code)
    expect(decoded).toEqual(sample)
  })

  it('extracts a report code pasted inside surrounding chat text', () => {
    const code = encodeBugReport(sample)
    const decoded = decodeBugReport(`Hey I found a bug here: ${code} thanks!`)
    expect(decoded?.ch).toBe('chamber05')
    expect(decoded?.note).toBe(sample.note)
    expect(decoded?.portals.blue?.panel).toBe('p-north')
  })

  it('returns null for malformed codes', () => {
    expect(decodeBugReport('not a code')).toBeNull()
    expect(decodeBugReport('P3BUG-1:!!!invalid!!!')).toBeNull()
  })

  it('formats a concise human-readable telemetry header', () => {
    expect(formatReportSummary(sample)).toBe('CH 05 · POS (4.1, 1.8, 6.5) · PORTALS B/- · HIGH · 60 FPS')
  })
})
