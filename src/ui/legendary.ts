import type { Chamber } from '../levels/schema'

export const LEGENDARY_TIME_LIMITS: Record<string, number> = {
  chamber01: 24, chamber02: 48, chamber03: 52, chamber04: 45, chamber05: 45,
  chamber06: 68, chamber07: 62, chamber08: 72,
  chamber09: 65, chamber10: 58, chamber11: 78,
  chamber12: 85, chamber13: 80, chamber14: 90, chamber15: 75, chamber16: 92,
  chamber17: 100, chamber18: 105, chamber19: 95, chamber20: 110, chamber21: 115,
  chamber22: 95, chamber23: 100, chamber24: 104, chamber25: 112, chamber26: 108,
  chamber27: 115, chamber28: 118, chamber29: 122, chamber30: 130, chamber31: 135,
}

export function getLegendaryTimeLimit(chamber: Pick<Chamber, 'id'>) {
  return LEGENDARY_TIME_LIMITS[chamber.id] ?? 90
}

export function legendaryEnabled() {
  const override = new URLSearchParams(location.search).get('legendary')
  if (override === '0' || override === '1') return override === '1'
  return localStorage.getItem('portal3.legendary') === '1'
}

export function setLegendaryEnabled(enabled: boolean) {
  localStorage.setItem('portal3.legendary', enabled ? '1' : '0')
  const url = new URL(location.href)
  url.searchParams.delete('legendary')
  if (url.href !== location.href) history.replaceState(history.state, '', url)
}

export const legendarySolved = (id: string) => localStorage.getItem('aperture.legendary.solved.' + id) === '1'
export const recordLegendaryClear = (id: string) => localStorage.setItem('aperture.legendary.solved.' + id, '1')

export function legendaryTime(seconds: number) {
  const tenths = Math.ceil(seconds * 10)
  return [Math.floor(tenths / 600), Math.floor(tenths / 10) % 60]
    .map(n => String(n).padStart(2, '0')).join(':') + '.' + tenths % 10
}

interface Signals {
  mode: string
  laserBurn?: number
  playerFizzled?: boolean
  playerReset?: boolean
  landingSpeed?: number
  cushionedLanding?: boolean
}

export class LegendaryState {
  readonly maxHp = 100
  hp = this.maxHp
  remaining: number
  damageFlash = 0
  private burn = 0
  private shockCooldown = 0

  constructor(readonly total: number) { this.remaining = total }

  // The clock uses elapsed play time, while damage uses fixed physics steps.
  step(dt: number, s: Signals, elapsed = dt) {
    if (s.mode !== 'play') return
    this.remaining = Math.max(0, this.remaining - elapsed)
    if (!this.remaining) return 'timeout'
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4)
    this.shockCooldown = Math.max(0, this.shockCooldown - dt)
    if (s.playerReset) {
      this.hp = 0
      return 'hazard'
    }
    let damage = 0
    if (s.laserBurn !== undefined) {
      if (s.laserBurn > this.burn) damage += 40 * dt
      this.burn = s.laserBurn
    }
    if (s.playerFizzled && this.shockCooldown <= 1e-8) {
      damage += 20
      this.shockCooldown = 1
    }
    if (s.landingSpeed && s.landingSpeed > 19 && !s.cushionedLanding)
      damage += Math.min(35, 20 + 2 * (s.landingSpeed - 19))
    if (damage) {
      this.hp = Math.max(0, this.hp - damage)
      this.damageFlash = damage < 1 ? .45 : 1
    }
    if (this.hp < 1e-8) { this.hp = 0; return 'health' }
  }
}
