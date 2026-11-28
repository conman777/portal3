import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  getLegendaryTimeLimit, LEGENDARY_TIME_LIMITS, LegendaryState, legendaryTime,
  legendaryEnabled, setLegendaryEnabled, legendarySolved, recordLegendaryClear,
} from '../src/ui/legendary'

const play = { mode: 'play' }
afterEach(() => vi.unstubAllGlobals())

describe('Legendary runs', () => {
  it('assigns tight pars to each numbered chamber', () => {
    expect(Object.keys(LEGENDARY_TIME_LIMITS)).toHaveLength(31)
    const initial = [24, 48, 52, 45, 45, 68, 62, 72, 65, 58, 78]
    for (let i = 1; i <= 31; i++) {
      const id = 'chamber' + String(i).padStart(2, '0')
      expect(LEGENDARY_TIME_LIMITS).toHaveProperty(id)
      const par = getLegendaryTimeLimit({ id })
      if (i <= 11) expect(par).toBe(initial[i - 1])
      else {
        expect(par).toBeGreaterThanOrEqual(i <= 21 ? 75 : 95)
        expect(par).toBeLessThanOrEqual(i <= 21 ? 115 : 135)
      }
    }
    expect(getLegendaryTimeLimit({ id: 'custom' })).toBeGreaterThan(0)
  })

  it('counts active play time and issues a timeout for a fresh chamber restart', () => {
    const run = new LegendaryState(24)
    run.step(.5, play)
    for (const mode of ['menu', 'plan', 'report']) run.step(30, { mode, playerReset: true })
    expect(legendaryTime(run.remaining)).toBe('00:23.5')
    expect(run.step(30, play)).toBe('timeout')
    expect(run.remaining).toBe(0)
    expect(new LegendaryState(run.total)).toMatchObject({ hp: 100, remaining: 24, damageFlash: 0 })
  })

  it('burns only during beam contact and never regenerates', () => {
    const run = new LegendaryState(24)
    run.step(.5, { ...play, laserBurn: .5 })
    expect(run.hp).toBe(80)
    expect(run.damageFlash).toBeGreaterThan(0)
    run.step(1, { ...play, laserBurn: 0 })
    expect(run).toMatchObject({ hp: 80, damageFlash: 0 })
    expect(run.step(2, { ...play, laserBurn: 2 })).toBe('health')
    expect(run.hp).toBe(0)
  })

  it('debounces player fizzler entries for one second', () => {
    const run = new LegendaryState(24)
    const crossing = { ...play, playerFizzled: true }
    run.step(.01, crossing)
    run.step(.99, crossing)
    expect(run.hp).toBe(80)
    run.step(.01, crossing)
    expect(run.hp).toBe(60)
  })

  it('treats a hazard recovery as lethal', () => {
    const run = new LegendaryState(24)
    expect(run.step(.01, { ...play, playerReset: true })).toBe('hazard')
    expect(run.hp).toBe(0)
  })

  it('protects cushioned landings and caps uncontrolled impact damage', () => {
    const run = new LegendaryState(24)
    run.step(.01, { ...play, landingSpeed: 19 })
    run.step(.01, { ...play, landingSpeed: 33, cushionedLanding: true })
    expect(run.hp).toBe(100)
    run.step(.01, { ...play, landingSpeed: 20 })
    expect(run.hp).toBe(78)
    run.step(.01, { ...play, landingSpeed: 40 })
    expect(run.hp).toBe(43)
  })

  it('persists explicit choices, honors either URL override, and stores distinct clears', () => {
    const values = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (key: string) => values.get(key), setItem: (k: string, v: string) => values.set(k, v) })
    const loc = new URL('https://example.test/?quality=high')
    vi.stubGlobal('location', loc)
    vi.stubGlobal('history', { replaceState: (_: unknown, __: string, url: URL) => { loc.href = url.href } })
    expect(legendaryEnabled()).toBe(false)
    setLegendaryEnabled(true)
    expect(legendaryEnabled()).toBe(true)
    loc.searchParams.set('legendary', '0')
    expect(legendaryEnabled()).toBe(false)
    loc.searchParams.set('legendary', '1')
    expect(legendaryEnabled()).toBe(true)
    setLegendaryEnabled(false)
    expect(loc.search).toBe('?quality=high')
    expect(legendaryEnabled()).toBe(false)
    recordLegendaryClear('chamber01')
    expect(legendarySolved('chamber01')).toBe(true)
    expect(legendarySolved('chamber02')).toBe(false)
    expect(values.has('aperture.solved.chamber01')).toBe(false)
  })
})
