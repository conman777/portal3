import { expect, it, vi } from 'vitest'
import { getActiveQualityTier, getQualityPreference, sampleQualityFrame, setQualityPreference, subscribeQuality } from '../src/scene/quality'
import { acceptsPortalArea } from '../src/portal/display'
it('holds a fixed choice and applies sustained auto hysteresis after warmup', () => {
  setQualityPreference('high')
  const events: string[] = []
  const stop = subscribeQuality(tier => events.push(tier))
  const run = (count: number, ms: number) => { for(let i=0;i<count;i++) sampleQualityFrame(ms) }
  run(1000,32)
  expect(getActiveQualityTier()).toBe('high')
  setQualityPreference('auto')
  expect(getQualityPreference()).toBe('auto')
  run(239,32)
  expect(getActiveQualityTier()).toBe('high')
  run(1,32)
  expect(getActiveQualityTier()).toBe('medium')
  run(600,16.67)
  expect(events).toEqual(['high','medium','high'])
  stop()
})
it('prioritizes a visible entry and budgets each nested aperture separately', () => {
  expect(acceptsPortalArea('low',0,1)).toBe(true)
  expect(acceptsPortalArea('low',1,1e6)).toBe(false)
  expect(acceptsPortalArea('medium',1,5000)).toBe(false)
  expect(acceptsPortalArea('medium',1,26000)).toBe(true)
  expect(acceptsPortalArea('ultra',2,5000)).toBe(true)
  expect(acceptsPortalArea('ultra',3,1e6)).toBe(false)
})

it('gives a valid URL preference precedence over storage and persists a manual selection', async () => {
  const storage = new Map([['portal3.quality','medium']])
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key,value),
  })
  try {
    vi.stubGlobal('location',{search:'?quality=low'})
    vi.resetModules()
    let quality = await import('../src/scene/quality')
    expect(quality.getActiveQualityTier()).toBe('low')
    quality.setQualityPreference('ultra')
    expect(storage.get('portal3.quality')).toBe('ultra')
    vi.stubGlobal('location',{search:'?quality=unknown'})
    vi.resetModules()
    quality = await import('../src/scene/quality')
    expect(quality.getActiveQualityTier()).toBe('ultra')
  } finally { vi.unstubAllGlobals() }
})

it('reduces main resolution only after sustained overload at the lowest auto tier', async () => {
  const quality = await import('../src/scene/quality')
  quality.setQualityPreference('medium')
  quality.setQualityPreference('auto')
  const sample = () => { for (let i=0; i<240; i++) quality.sampleQualityFrame(32) }
  sample()
  expect(quality.getActiveQualityTier()).toBe('low')
  expect(quality.getQualityPixelRatio(2)).toBe(1.35)
  sample()
  expect(quality.getQualityPixelRatio(2)).toBe(.88)
  quality.setQualityPreference('high')
  // Cap huge 4K/ultrawide viewports cleanly so Auto doesn't cascade to Low.
  const ratio4k = quality.getQualityPixelRatio(2, 3694, 2031)
  expect(ratio4k).toBeLessThan(1.0)
  expect(3694 * 2031 * ratio4k * ratio4k).toBeLessThanOrEqual(3_700_500)
})

it('backs off re-promoting auto to a tier that keeps overloading instead of oscillating', async () => {
  vi.resetModules()
  const quality = await import('../src/scene/quality')
  quality.setQualityPreference('high')
  quality.setQualityPreference('auto')
  // A device that holds 60 fps on High but drops to ~40 fps on Ultra.
  const events: string[] = []
  const stop = quality.subscribeQuality(tier => events.push(tier))
  for (let i = 0; i < 20000; i++) quality.sampleQualityFrame(quality.getActiveQualityTier() === 'ultra' ? 25 : 16)
  stop()
  expect(events.slice(0, 3)).toEqual(['ultra', 'high', 'ultra'])
  // Each reconfiguration reallocates shadow maps and render targets; this used to switch 47 times.
  expect(events.length).toBeLessThanOrEqual(12)
})
