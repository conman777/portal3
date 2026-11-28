// Each BFS layer costs one trigger pull. Explore walking, waiting, handling,
// recovery, and transport to closure before advancing either colour one shot.
import type { Chamber, Panel } from '../src/levels/schema'

type State = { player: string; cargo: string; permit: boolean; blue: string; red: string }
type Routes = {
  visible(s: State, id: string): boolean
  free(s: State): State[]
  exit(s: State): boolean
}
function search(level: Chamber, start: string, rules: Routes) {
  const key = (s: State) => [s.player, s.cargo, +s.permit, s.blue, s.red].join('/')
  const visited = new Set<string>()
  let layer: State[] = [{ player: start, cargo: start, permit: false, blue: '', red: '' }]
  for (let shots = 0; layer.length; shots++) {
    const next = new Map<string, State>()
    for (let i = 0; i < layer.length; i++) {
      const s = layer[i],
        k = key(s)
      if (visited.has(k)) continue
      visited.add(k)
      if (rules.exit(s)) return { changes: shots - 2, states: visited.size }
      for (const t of rules.free(s)) if (!visited.has(key(t))) layer.push(t)
      for (const p of level.panels) {
        if (p.id === s.blue || p.id === s.red || !rules.visible(s, p.id)) continue
        for (const color of ['blue', 'red'] as const) {
          const t = { ...s, [color]: p.id }
          if (!visited.has(key(t))) next.set(key(t), t)
        }
      }
    }
    layer = [...next.values()]
  }
  return { changes: Infinity, states: visited.size }
}

const partner = (s: State, id: string) => (s.blue === id ? s.red : s.red === id ? s.blue : '')
const carrying = (s: State, to: string) =>
  s.player === s.cargo
    ? [
        { ...s, player: to },
        { ...s, cargo: to },
        { ...s, player: to, cargo: to },
      ]
    : [{ ...s, player: to }]

export function coldStartSearch(level: Chamber, forbidden?: 'commission' | 'memory' | 'upper-prism') {
  const [source] = level.lasers!,
    [relay] = level.relays!
  const socket = level.receptacles!.find((r) => r.id === 'SERVICE')!
  const divider = level.walls.find((w) => w.id === 'machine-floor')!
  const split = divider.center[0] - divider.size[0] / 2
  const place = (p: Panel) =>
    p.origin[0] >= split ? 'upper' : p.wall === 'left' ? 'shield' : p.origin[1] > 4 ? 'cabinet' : 'freight'
  // Aperture and prism are granted the entire beam segment. The west baffle
  // clips every possible reflected ray to the whole disk of the service socket.
  const west = level.walls.find((w) => w.id === 'service-west-baffle')!
  const mouth = west.center[2] - west.size[2] / 2,
    edge = west.center[0] + west.size[0] / 2
  const minX = edge - (mouth * (socket.center[0] + socket.radius - edge)) / (socket.center[2] - mouth)
  const feed = level.panels.find(
    (p) => p.normal[0] === 1 && p.origin[0] < source.origin[0] && Math.abs(p.origin[2] - source.origin[2]) < 0.77,
  )!
  const at = (id: string) => level.panels.find((p) => p.id === id)
  const commissioning = (s: State) => {
    const out = at(partner(s, feed.id))
    return (
      !!out &&
      out.normal[2] === -1 &&
      Math.abs(out.origin[0] - relay.center[0]) <= relay.radius &&
      place(out) === 'cabinet'
    )
  }
  return search(level, 'plant', {
    // Overgrant all shot lines except the back of the upper bus mount.
    visible: (s, id) => at(id)!.wall !== 'outlet-mount' || s.player === 'upper',
    free: (s) => {
      const out: State[] = []
      const live = forbidden !== 'commission' && commissioning(s)
      if (live && forbidden !== 'memory') out.push({ ...s, permit: true })
      if (s.permit || live) {
        if (s.player === 'plant') out.push(...carrying(s, 'freight'))
        if (s.player === 'freight') out.push(...carrying(s, 'plant'))
      }
      for (const id of [s.blue, s.red]) {
        const a = at(id),
          b = at(partner(s, id))
        if (!a || !b || place(a) !== s.player) continue
        if (b.id === feed.id) {
          out.push({ ...s, player: place(b), blue: '', red: '' })
          if (s.cargo === s.player) out.push({ ...s, cargo: 'plant' })
          continue
        }
        out.push(...carrying(s, place(b)))
        if (a.id !== feed.id && s.cargo === place(b)) out.push({ ...s, cargo: s.player }) // grab through gate
      }
      return out
    },
    exit: (s) => {
      // In the no-commission experiment even waive the PERMIT exit lamp:
      // access to the freight compartment has to enforce the result itself.
      if (s.player !== 'upper' || (forbidden !== 'commission' && !(s.permit || commissioning(s)))) return false
      const bus = at(partner(s, feed.id))
      if (!bus || place(bus) !== 'upper' || s.cargo !== 'upper' || forbidden === 'upper-prism') return false
      return bus.normal[0] > 0 || bus.origin[0] + (level.cubes[0].size * Math.sqrt(3)) / 2 >= minX
    },
  })
}

export function longWaySearch(level: Chamber, forbidden?: 'catch' | 'drop' | 'late-launch') {
  const plate = level.faithPlates![0],
    cube = level.cubes[0]
  const compartments: Record<string, string> = {
    'catch-stop': 'chute',
    'contact-roof': 'contact',
    observatory: 'stage',
    'crossing-pier': 'bridge',
  }
  const sump = level.hazards!.find((h) => h.min[1] > 0)!
  const bay = (p: Panel) =>
    p.wall === 'observatory' && p.origin[0] >= sump.min[0] && p.origin[0] <= sump.max[0]
      ? 'inspection'
      : (compartments[p.wall] ?? 'landing')
  const panel = (id: string) => level.panels.find((p) => p.id === id)
  // The registered launch is ballistic, including the cube's leading face.
  const catchable = level.panels.filter((p) => {
    if (p.normal[2] !== -1) return false
    const t = (p.origin[2] - cube.size / 2 - plate.center[2]) / plate.launchVelocity[2]
    const h = plate.center[1] + plate.size[1] + cube.size / 2 + plate.launchVelocity[1] * t - 9 * t * t
    return t > 0 && Math.abs(plate.center[0] - p.origin[0]) < 0.77 && Math.abs(h - p.origin[1]) < 1.1
  })
  const device = level.bridges![0],
    trench = level.hazards![0]
  const source = level.panels.find((p) => p.normal[0] === 1 && Math.abs(p.origin[2] - device.origin[2]) < 0.77)!
  const pressure = level.buttons.find((b) => b.id === 'CONTACT')!
  const port = (s: State, from: string) => panel(partner(s, from))
  return search(level, 'dispatch', {
    visible: (s, id) => {
      const dest = bay(panel(id)!)
      if (dest === 'contact') return s.player === 'contact' || (s.player === 'dispatch' && s.cargo === 'stage')
      if (s.player === 'dispatch') return true // even grant both distant bridge shots
      if (s.player === 'stage' || s.player === 'inspection' || s.player === 'chute')
        return dest === 'stage' || dest === 'inspection' || dest === 'chute' || dest === 'landing'
      return dest === 'bridge' || dest === 'landing'
    },
    free: (s) => {
      const out: State[] = []
      const add = (patch: Partial<State>) => out.push({ ...s, ...patch })
      if (s.player === 'dispatch') {
        const launches = [
          'landing',
          ...catchable.flatMap((p) => {
            const to = port(s, p.id)
            return to ? [bay(to)] : []
          }),
        ]
        for (const dest of launches) {
          if (
            forbidden !== 'late-launch' ||
            !(s.cargo === 'contact' || (s.cargo === 'chute' && port(s, 'DISCHARGE')?.id === 'DROP'))
          )
            add({ player: dest })
          if (s.cargo === 'dispatch' && !(forbidden === 'catch' && dest !== 'landing')) add({ cargo: dest })
        }
      }
      // Returning over the sill is free. The transverse field scrubs the
      // registrations and recycles carried freight going onto the projector deck.
      if (s.player === 'landing') {
        out.push(...carrying(s, 'dispatch'))
        add({ player: 'bridge', blue: '', red: '' })
      }
      if (s.player === 'bridge') add({ player: 'landing', blue: '', red: '' })
      if (s.cargo === 'inspection') add({ cargo: 'dispatch' })
      if (s.player === 'inspection') {
        add({ player: 'dispatch' })
        add({ player: 'stage' })
      }
      if (s.player === 'stage') {
        out.push(...carrying(s, 'chute'))
        add({ player: 'dispatch' }) // the inspection sump recovers the player locally
      }
      if (s.cargo === 'stage' && s.player === 'stage') add({ cargo: 'dispatch' })
      if (s.cargo === 'stage' && s.player === 'dispatch') add({ cargo: 'chute' }) // release brake
      for (const id of [s.blue, s.red]) {
        const a = panel(id),
          b = port(s, id)
        if (!a || !b) continue
        const from = bay(a),
          to = bay(b)
        // No lower-deck gate is within jumping or held-cube reach. The
        // launch catch is above the landing even at full jumping carry reach.
        if (from === 'landing') continue
        if (s.player === from) {
          out.push(...carrying(s, to).filter((t) => !(forbidden === 'drop' && t.cargo === 'contact')))
          if (s.cargo === to && to !== 'landing') add({ cargo: from })
        }
        if (from === 'chute' && s.cargo === 'chute') {
          if (
            to === 'contact' &&
            (forbidden === 'drop' || Math.abs(b.origin[0] - pressure.center[0]) > pressure.radius)
          )
            continue
          add({ cargo: to })
        }
      }
      return out
    },
    exit: (s) => {
      const span = port(s, source.id)
      // Test the projected span against the reachable far deck, independent
      // of the name of the intended bridge outlet.
      return (
        s.player === 'bridge' &&
        s.cargo === 'contact' &&
        !!span &&
        span.normal[0] === 1 &&
        span.origin[2] >= trench.min[2] &&
        span.origin[2] <= trench.max[2] &&
        span.origin[0] < trench.min[0]
      )
    },
  })
}
