// Unit-cost gun placements. Walks, carries, switch changes, gravity, resets and
// portal transit are free. Flood their full closure before expanding another shot.
import { freightRays } from './freight-rays'
import type { Chamber } from '../src/levels/schema'

type State = { player: string; load: string; pair: string[]; on: boolean; latch: boolean }
type Layout = {
  location: Record<string, string>
  visible: (s: State, site: string) => boolean
  actions: (s: State) => Partial<State>[]
  complete: (s: State) => boolean
}

export function freightSearch(level: Chamber, forbidInsight = false) {
  const negative = level.id === 'chamber23'
  const start: State = {
    player: 'west',
    load: negative ? 'west' : 'rack',
    pair: ['', ''],
    on: false,
    latch: false,
  }
  const trace = freightRays(level)
  const paths = new Map<string, ReturnType<typeof trace>>()
  function beams(s: State) {
    const key = s.pair.join('/')
    if (!paths.has(key)) paths.set(key, trace(s.pair))
    return paths.get(key)!
  }
  const upper = ['west', 'span']
  const east = ['east', 'eastLamp']
  const layout: Layout = negative
    ? {
        location: {
          DISPATCH: 'west',
          SURVEY: 'west',
          QUAY: 'span',
          CONTROL: 'east',
          LAMP: 'eastLamp',
          CONTACT: 'east',
          INSPECT: 'east',
        },
        visible(s, id) {
          if (!upper.includes(s.player)) return true // grants the entire control balcony's sightlines
          return upper.includes(this.location[id]) || (s.player === 'span' && id === 'CONTROL')
        },
        actions(s) {
          const out: Partial<State>[] = []
          if (s.player === 'span' && s.load === 'span') out.push({ load: 'parked' }, { load: 'west' })
          if (s.player === 'span' && s.load === 'parked') out.push({ load: 'span' })
          if (s.player === 'east') {
            out.push({ on: !s.on })
            if (s.load === 'east') out.push({ load: 'cut' })
            if (s.load === 'cut') out.push({ load: 'east' })
          }
          // Forbid only the subject's cut under the parked weight. All other
          // manipulations, including parking the only cube on CUT, remain legal.
          if (s.load === 'parked' && s.on && (!forbidInsight || s.player !== 'east')) out.push({ load: 'scale' })
          return out
        },
        complete: (s) => s.player === 'east' && s.load === 'scale' && beams(s).stamped,
      }
    : {
        location: {
          TRACTOR: 'west',
          SLOT: 'west',
          SORT: 'westLamp',
          DESK: 'west',
          INSPECTION: 'west',
          WEIGH: 'eastLamp',
          STAMP: 'east',
          UNCLAIMED: 'east',
        },
        visible(s, id) {
          return s.latch || east.includes(s.player) === east.includes(this.location[id])
        },
        actions(s) {
          const out: Partial<State>[] = []
          if (s.player === 'west') out.push({ on: !s.on })
          if (s.load === 'rack' && s.on && beams(s).pullsThroughSlot) out.push({ load: 'inSlot' })
          if (s.load === 'inSlot' && s.on && beams(s).pullsThroughSlot && !forbidInsight) out.push({ load: 'west' })
          // Any accessible sorting beam may illuminate the manifest via the
          // prism. The high tractor beam and shielded mail duct miss the desk.
          if (beams(s).directManifest || (s.load === 'west' && beams(s).deskBeam)) out.push({ latch: true })
          if (s.latch && ['east', 'west'].includes(s.player)) {
            const dest = s.player === 'east' ? 'west' : 'east'
            out.push({ player: dest })
            if (s.load === s.player) out.push({ player: dest, load: dest })
          }
          if (s.player === 'east' && s.load === 'east') out.push({ load: 'delivery' })
          if (s.player === 'east' && s.load === 'delivery') out.push({ load: 'east' })
          return out
        },
        complete: (s) => s.player === 'east' && s.latch && s.load === 'delivery' && beams(s).stamped,
      }
  if (level.panels.some((p) => !(p.id in layout.location))) throw Error('Unmodeled portal surface')
  const seen = new Set<string>()
  let layer = [start]
  for (let shots = 0; layer.length; shots++) {
    const next: State[] = []
    for (let i = 0; i < layer.length; i++) {
      const s = layer[i]
      const key = JSON.stringify(s)
      if (seen.has(key)) continue
      seen.add(key)
      if (layout.complete(s)) return Math.max(0, shots - 2)
      const offer = (patch: Partial<State>) => layer.push({ ...s, ...patch })
      layout.actions(s).forEach(offer)
      // Relax recovery to a free return to spawn, with both endpoints retained.
      offer({ player: 'west', on: negative ? false : s.on })
      if (s.pair.every(Boolean)) {
        for (const [i, site] of s.pair.entries()) {
          if (s.player !== layout.location[site]) continue
          const dest = layout.location[s.pair[1 - i]]
          offer({ player: dest, on: negative ? false : s.on })
          if (s.player === s.load) {
            offer({ load: dest }) // pass cargo through the aperture without following
            offer({ player: dest, load: dest, on: negative ? false : s.on })
          }
          if (s.load === dest) offer({ load: s.player }) // also grant a remote pickup
        }
      }
      if (s.pair.some(Boolean)) offer({ pair: ['', ''] })
      for (const { id } of level.panels) {
        if (!layout.visible(s, id) || s.pair.includes(id)) continue
        for (const retained of s.pair) next.push({ ...s, pair: [retained, id].sort() })
      }
    }
    layer = next
  }
  return Infinity
}
