export type QualityTier = 'low' | 'medium' | 'high' | 'ultra'
export type QualityPreference = 'auto' | QualityTier

// Preserve main-view resolution through the first two reductions on a 1x display.
export const QUALITY_CONFIGS = {
  low:    { resolution: .88, dpr: 1,    maxPixels: 1_500_000, portalWidth: 1440, portalLevels: 1, minPixels: Infinity, mirrorHz: 0,  shadowHz: 0,  shadowSize: 512,  glow: 'off',     shafts: false, directional: false },
  medium: { resolution: 1,   dpr: 1.35, maxPixels: 2_400_000, portalWidth: 1440, portalLevels: 2, minPixels: 26000,    mirrorHz: 0,  shadowHz: 10, shadowSize: 512,  glow: 'compact', shafts: false, directional: false },
  high:   { resolution: 1,   dpr: 1.35, maxPixels: 3_700_000, portalWidth: 1600, portalLevels: 2, minPixels: 6500,     mirrorHz: 12, shadowHz: 20, shadowSize: 1024, glow: 'compact', shafts: true,  directional: true  },
  ultra:  { resolution: 1,   dpr: 2,    maxPixels: 5_800_000, portalWidth: 2560, portalLevels: 3, minPixels: 1800,     mirrorHz: 24, shadowHz: 20, shadowSize: 2048, glow: 'bloom',   shafts: true,  directional: true  },
} as const
const tiers = Object.keys(QUALITY_CONFIGS) as QualityTier[]
function valid(s: string | null): s is QualityPreference {
  return s === 'auto' || tiers.includes(s as QualityTier)
}
function initial(): QualityPreference {
  const override = typeof location !== 'undefined' && new URLSearchParams(location.search).get('quality')
  if (override && valid(override)) return override
  try {
    const value = localStorage.getItem('portal3.quality')
    if (valid(value)) return value
  } catch { /* Storage may be unavailable in a private or embedded session. */ }
  return 'auto'
}
let preference = initial(), tier: QualityTier = preference === 'auto' ? 'high' : preference
const listeners = new Set<(tier: QualityTier, preference: QualityPreference) => void>()
let reducedResolution = false
export const getResolutionScale = () => preference === 'auto' && !reducedResolution ? 1 : QUALITY_CONFIGS[tier].resolution
export function getQualityPixelRatio(deviceRatio: number, viewportWidth = 0, viewportHeight = 0) {
  const cap = preference === 'auto' && !reducedResolution ? QUALITY_CONFIGS.high.dpr : QUALITY_CONFIGS[tier].dpr
  let ratio = Math.min(deviceRatio, cap) * getResolutionScale()
  const area = viewportWidth * viewportHeight
  if (area > 0) {
    const budget = QUALITY_CONFIGS[tier].maxPixels
    if (area * ratio * ratio > budget) {
      ratio = Math.max(0.5, Math.sqrt(budget / area))
    }
  }
  return ratio
}
let warm = 60, slow = 0, fast = 0
// Demotions per tier. Each repeat doubles the fast windows needed to retry that tier (6 up to
// 192, ~5 min at 60 fps), so Auto settles instead of reallocating targets every few seconds.
const overloads = new Map<QualityTier, number>()
const samples: number[] = []
const notify = () => { for (const fn of listeners) fn(tier, preference) }
export const getQualityPreference = () => preference
export const getActiveQualityTier = () => tier
export function subscribeQuality(fn: (tier: QualityTier, preference: QualityPreference) => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
export function resetQualitySample() {
  warm = 60
  slow = fast = samples.length = 0
}
export function setQualityPreference(pref: QualityPreference) {
  if (!valid(pref)) return
  preference = pref
  reducedResolution = false
  overloads.clear()
  try { localStorage.setItem('portal3.quality', pref) } catch { /* Session-only preference. */ }
  if (pref !== 'auto') tier = pref
  resetQualitySample()
  notify()
}
export function sampleQualityFrame(ms: number) {
  if (preference !== 'auto' || !Number.isFinite(ms) || ms <= 0) return
  if (warm > 0) { warm--; return }
  samples.push(ms)
  if (samples.length < 90) return
  const p90 = samples.sort((a,b) => a-b)[80]
  samples.length = 0
  slow = p90 > 22 ? slow+1 : 0
  fast = p90 < 17.2 ? fast+1 : 0
  const index = tiers.indexOf(tier), up = tiers[Math.min(3,index+1)]
  const patience = 6 * 2 ** Math.min(5, Math.max(0, (overloads.get(up) ?? 0) - 1))
  const next = slow >= 2 ? tiers[Math.max(0,index-1)] : fast >= patience ? up : tier
  if (tier === 'low' && ((slow >= 2 && !reducedResolution) || (fast >= 6 && reducedResolution))) {
    reducedResolution = !reducedResolution
    resetQualitySample()
    notify()
  } else if (next !== tier) {
    if (slow >= 2) overloads.set(tier, (overloads.get(tier) ?? 0) + 1)
    tier = next
    resetQualitySample()
    notify()
  }
}
