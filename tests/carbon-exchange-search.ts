// Unit-cost portal placements, including both initial shots. Each cost layer
// closes under free walks, carrying, portal traversal, switch changes and resets.
import { Vector3 } from 'three'
import type { Chamber, LaserEmitterSpec, Point } from '../src/levels/schema'

type State = {
  pair: string[]
  player: string
  cube: string
  copy: boolean
  reverse: boolean
  release: boolean
}
type SearchRules = { forbidBank?: boolean; forbidCatch?: boolean; forbidRide?: boolean; forbidReversal?: boolean }

// All source axes in these two chambers are normal to their registration panel.
// Ignore obstructions on the outgoing ray and bound both registration jitters,
// granting the search every relay, socket and cargo contact within that envelope.
function effects(level: Chamber, pair: string[]) {
  function outlets(emitter: LaserEmitterSpec) {
    const rays = [emitter]
    for (const [i, id] of pair.entries()) {
      const face = level.panels.find((p) => p.id === id)
      const out = level.panels.find((p) => p.id === pair[1 - i])
      if (!face || !out) continue
      if (new Vector3(...face.normal).dot(new Vector3(...emitter.direction)) > -0.99) continue
      if (hits(emitter, face.origin, 0.1)) rays.push({ id: out.id, origin: out.origin, direction: out.normal })
    }
    return rays
  }
  function hits(ray: LaserEmitterSpec, target: Point, radius: number) {
    const dir = new Vector3(...ray.direction)
    const delta = new Vector3(...target).sub(new Vector3(...ray.origin))
    const distance = delta.dot(dir)
    return distance >= 0 && delta.addScaledVector(dir, -distance).length() <= radius + 0.09
  }
  const light = outlets(level.lasers![0])
  const relay = level.relays![0],
    socket = level.receptacles![0]
  const tube = level.funnels?.[0],
    paths = tube ? outlets(tube) : []
  return {
    copy: light.some(
      (ray) =>
        hits(ray, [relay.center[0], ray.origin[1], relay.center[2]], relay.radius) &&
        ray.origin[1] >= relay.center[1] &&
        ray.origin[1] <= relay.center[1] + relay.height!,
    ),
    signed: light.some(
      (ray) =>
        hits(ray, socket.center, socket.radius) &&
        new Vector3(...socket.normal).dot(new Vector3(...ray.direction)) < -0.99,
    ),
    feed: paths.some((ray) => hits(ray, level.cubes[0].spawn, tube!.radius)),
    returns: paths.some((ray) => hits(ray, [23, 2.83, 4], tube!.radius)),
  }
}

export function search(level: Chamber, rules: SearchRules = {}) {
  const carbon = level.id === 'chamber27'
  // Regions split at the recovery field, one-way drop, sealed portal pockets,
  // and deep water. The freight nozzle and floor are distinct elevations.
  const regions: Record<string, string> = carbon
    ? {
        HOME: 'gallery',
        FREIGHT: 'nozzle',
        TRANSFER: 'dispatch',
        OVERFLOW: 'dispatch',
        PROOF: 'dispatch',
        LAMP: 'gallery',
        CARBON: 'gallery',
        ORIGINAL: 'gallery',
      }
    : {
        INLET: 'far',
        STOCK: 'stock-pocket',
        RETURN: 'return-pocket',
        SPARE: 'empty-pocket',
        INSPECT: 'customs',
        REFERENCE: 'customs',
        CONTACT: 'customs',
        WEIGH: 'far',
      }
  if (level.panels.some((p) => !regions[p.id])) throw Error('Unmodeled registration surface')
  const start: State = {
    pair: ['', ''],
    player: carbon ? 'window' : 'near',
    cube: carbon ? 'dispatch' : 'rack',
    copy: false,
    reverse: false,
    release: false,
  }
  const seen = new Set<string>(),
    cache = new Map<string, ReturnType<typeof effects>>()
  let layer = [start]
  for (let shots = 0; layer.length; shots++) {
    const next: State[] = []
    for (let i = 0; i < layer.length; i++) {
      const s = layer[i],
        key = JSON.stringify(s)
      if (seen.has(key)) continue
      seen.add(key)
      const pairKey = s.pair.join('|')
      if (!cache.has(pairKey)) cache.set(pairKey, effects(level, s.pair))
      const ray = cache.get(pairKey)!
      const free = (patch: Partial<State>) => layer.push({ ...s, ...patch })
      const walk = (to: string, patch: Partial<State> = {}) => {
        free({ player: to, ...patch })
        if (s.cube === s.player) free({ cube: to, player: to, ...patch })
      }
      const banked = s.pair.includes('HOME')
      const delivered = s.cube === 'plate'
      if (s.copy && ray.signed && delivered && s.player === (carbon ? 'gallery' : 'customs'))
        return { minimum: shots - 2, states: seen.size }
      if (ray.copy && !s.copy) free({ copy: true })
      if (carbon) {
        if (s.player === 'window' && !(rules.forbidBank && banked)) walk('dispatch')
        if (s.player === 'dispatch') {
          walk('window')
          free({ player: 'freight', pair: ['', ''] }) // the recovery field consumes carried freight
        }
        if (s.player === 'freight') free({ player: 'dispatch', pair: ['', ''] })
        if (s.player === 'nozzle') walk('freight')
        if (s.cube === 'nozzle') {
          free({ cube: 'plate' })
          free({ cube: 'freight' })
        }
        if (s.player === 'freight' && s.cube === 'freight') free({ cube: 'plate' })
        if (s.player === 'freight' && delivered) free({ cube: 'freight' })
      } else {
        // Both directions of the base tube are available as the station toggles.
        if (s.player === 'near' && !s.reverse && !rules.forbidRide) walk('far')
        if (s.player === 'far') {
          if (s.reverse) walk('near')
          if (!rules.forbidReversal) free({ reverse: !s.reverse })
          free({ release: !s.release })
          if (delivered) walk('customs')
        }
        if (s.player === 'customs') walk('far') // grant free retreat even if the shutter has shut
        if (s.cube === 'rack' && ray.feed && !s.reverse) free({ cube: 'moving' })
        // The stock grille transmits the ray but stops even a reversed cube.
        if (s.cube === 'moving') {
          if (ray.feed && !s.reverse && !rules.forbidCatch) free({ cube: 'catch' })
          free({ cube: 'rack' }) // lost or rewound
        }
        if (s.cube === 'catch' && s.reverse && s.release) {
          free({ cube: 'rack' }) // early discharge into coolant
          if (ray.returns) free({ cube: 'return-pocket' })
        }
        if (s.cube === 'return-pocket' && ray.returns && s.reverse) free({ cube: 'plate' })
        if (s.cube === 'near' && s.player === 'near') free({ cube: 'plate' })
        if (s.player === 'near' && delivered) free({ cube: 'near' })
        free({ player: 'near', pair: ['', ''] }) // free fall and respawn
      }
      // Grant transit with a carried object, pushing it through alone, and
      // pulling an object back from an accessible partner.
      for (const [j, site] of s.pair.entries()) {
        const from = regions[site],
          to = regions[s.pair[1 - j]]
        if (s.player !== from || !to) continue
        walk(to)
        if (s.cube === from) free({ cube: to })
        if (s.cube === to) free({ cube: from })
      }
      if (s.pair.some(Boolean)) free({ pair: ['', ''] })
      for (const { id } of level.panels) {
        const local = regions[id]
        const visible = carbon
          ? s.player === 'gallery' ||
            (s.player === 'freight' && local !== 'dispatch') ||
            (s.player === 'nozzle' && local === 'nozzle') ||
            (s.player === 'window' && ['nozzle', 'dispatch'].includes(local)) ||
            (s.player === 'window' && id === 'HOME') ||
            s.player === local
          : s.player === local ||
            (s.player === 'near' && local !== 'customs') ||
            (['far', 'customs'].includes(s.player) && id !== 'STOCK') ||
            (['stock-pocket', 'empty-pocket', 'return-pocket'].includes(s.player) && local !== 'customs')
        if (!visible || s.pair.includes(id)) continue
        for (const kept of new Set(s.pair)) next.push({ ...s, pair: [kept, id].sort() })
      }
    }
    layer = next
  }
  return { minimum: Infinity, states: seen.size }
}
