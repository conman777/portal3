// Breadth-first search over gun shots. Each layer closes walking, handling,
// waiting, dying, triggering machinery, and crossing in both directions for free.
import type { Chamber } from '../src/levels/schema'

type State = { room: number; cargo: number; pair: [string, string]; weight: boolean }
type Rules = {
  visible(s: State, id: string): boolean
  free(s: State): State[]
  won(s: State): boolean
}
function solve(level: Chamber, initial: State, rules: Rules) {
  const visited = new Set<string>()
  let frontier = [initial]
  for (let shots = 0; frontier.length; shots++) {
    const next = new Map<string, State>()
    for (let index = 0; index < frontier.length; index++) {
      const s = frontier[index],
        key = JSON.stringify(s)
      if (visited.has(key)) continue
      visited.add(key)
      if (rules.won(s)) return { changes: shots - 2, states: visited.size }
      for (const t of rules.free(s)) if (!visited.has(JSON.stringify(t))) frontier.push(t)
      if (s.pair.some(Boolean)) frontier.push({ ...s, pair: ['', ''] })
      for (const p of level.panels) {
        if (s.pair.includes(p.id) || !rules.visible(s, p.id)) continue
        for (const slot of [0, 1]) {
          const pair: State['pair'] = [...s.pair]
          pair[slot] = p.id
          // Portal colors are interchangeable; canonicalize the two slots.
          pair.sort()
          const t = { ...s, pair },
            id = JSON.stringify(t)
          if (!visited.has(id)) next.set(id, t)
        }
      }
    }
    frontier = [...next.values()]
  }
  return { changes: Infinity, states: visited.size }
}
function ends(s: State, roomOf: (id: string) => number) {
  return s.pair.every(Boolean) ? s.pair.map(roomOf) : []
}

export function commonGroundSearch(level: Chamber, forbidDownstream: boolean) {
  const relay = level.relays![0],
    receiver = level.receptacles![0]
  const guard = level.glass.find((g) => g.id === 'crystal-cover')!
  const halfCubeDiagonal = (level.cubes[0].size * Math.sqrt(3)) / 2
  const sourceZ = level.lasers![0].origin[2]
  const roomOf = (id: string) => Math.min(4, Math.floor(level.panels.find((p) => p.id === id)!.origin[0] / 8))
  // Bound EVERY unported ray from the prism to the socket. The latest possible
  // upstream reflection gives the largest z at the inline crystal's near edge.
  // Include the entire prism diagonal and receiver disk in the favorable direction.
  const inBeam = 6
  function bothContacts(cargo: number) {
    if (cargo < inBeam) return false // A straight, unreflected beam misses the socket.
    const room = cargo - inBeam
    // If the incident segment already crosses the relay, the prism may
    // direct its outgoing segment straight at the receiver.
    if (room * 8 >= relay.center[0] + relay.radius) return true
    const prismX = Math.min((room + 1) * 8, guard.center[0] - guard.size[0] / 2)
    const prismZ = sourceZ + halfCubeDiagonal
    const farSocketX = receiver.center[0] + receiver.radius
    const fraction = (relay.center[0] - relay.radius - prismX) / (farSocketX - prismX)
    const maxZ = prismZ + fraction * (receiver.center[2] - prismZ)
    return maxZ >= relay.center[2] - relay.radius
  }
  const closet = 5
  return solve(
    level,
    { room: 0, cargo: 2, pair: ['', ''], weight: false },
    {
      // Alternating end windows: a line crossing consecutive sight slits
      // leaves the shell before reaching any panel in the room beyond.
      visible: (s, id) => s.room !== closet && Math.abs(roomOf(id) - s.room) <= 1,
      free: (s) => {
        const out: State[] = []
        const cargoRoom = s.cargo % inBeam
        const rooms = ends(s, roomOf)
        // Remove only interception downstream of the crystal in the
        // counterfactual. Carry, retrieval and every portal placement remain legal.
        if (cargoRoom === s.room || (rooms.includes(cargoRoom) && rooms.includes(s.room))) {
          out.push({ ...s, cargo: cargoRoom })
          if (!forbidDownstream || cargoRoom * 8 < relay.center[0]) out.push({ ...s, cargo: cargoRoom + inBeam })
        }
        rooms.forEach((from, i) => {
          if (from !== s.room) return
          const to = rooms[1 - i]
          out.push({ ...s, room: to })
          if (cargoRoom === from) out.push({ ...s, room: to, cargo: to }, { ...s, cargo: to })
          if (cargoRoom === to) out.push({ ...s, cargo: from }) // remote retrieval
        })
        // Grant every pair both contacts and unrestricted passage to the field.
        // Crossing it erases both gates. The enclosed exit side has no shot line.
        if (s.room === 4) out.push({ ...s, room: closet, pair: ['', ''] })
        if (s.room === closet) out.push({ ...s, room: 4 })
        return out
      },
      won: (s) => s.room === closet && bothContacts(s.cargo),
    },
  )
}

export function counterweightSearch(level: Chamber, forbidden?: 'self-weight' | 'catch') {
  const dispatch = 0,
    transfer = 1,
    switchroom = 2,
    shaft = 3,
    finalBay = 4,
    catchDeck = 5
  const plate = 6,
    inlet = 7,
    alternate = 8
  const roomOf = (id: string) => {
    const p = level.panels.find((p) => p.id === id)!
    if (p.origin[2] > 16) return id === 'FINAL' ? finalBay : shaft
    return p.origin[0] < 12 ? dispatch : p.origin[0] < 22 ? transfer : switchroom
  }
  function visible(s: State, id: string) {
    const room = roomOf(id)
    if (id === 'SUPPLY' || id === 'SPAN') return s.room === switchroom // east face of opaque pier
    if (s.room === dispatch) return room !== switchroom
    if (s.room === transfer) return true // overgrant both cargo sightlines
    if (s.room === switchroom) return room === transfer || room === switchroom
    return room !== switchroom // no shot from freight through the switch bulkhead
  }
  const connected = (s: State, a: string, b: string) => s.pair.includes(a) && s.pair.includes(b)
  return solve(
    level,
    { room: dispatch, cargo: plate, pair: ['', ''], weight: false },
    {
      visible,
      free: (s) => {
        const out: State[] = []
        const add = (patch: Partial<State>) => out.push({ ...s, ...patch })
        const loose = s.cargo === plate || s.cargo === inlet ? dispatch : s.cargo === alternate ? catchDeck : s.cargo
        const powered = s.cargo === plate || (s.weight && s.room === dispatch)
        if (s.room === dispatch && (forbidden !== 'self-weight' || s.weight)) add({ weight: !s.weight })
        if (s.room === dispatch && loose === dispatch) {
          for (const spot of [dispatch, plate, inlet]) add({ cargo: spot })
        }
        if (s.room === catchDeck && loose === catchDeck) add({ cargo: alternate })
        if (s.room === catchDeck) {
          add({ room: shaft, weight: false })
          if (loose === catchDeck) add({ room: shaft, cargo: shaft, weight: false })
        }
        if (s.room === shaft) add({ room: dispatch, weight: false }) // fall/recovery
        if (loose === shaft) add({ cargo: plate })
        if (s.cargo === alternate || (s.weight && s.room === catchDeck)) {
          if (s.room === finalBay) add({ room: catchDeck, weight: false })
          if (s.room === catchDeck) add({ room: finalBay, weight: false })
        }
        if (s.room === catchDeck) add({ weight: !s.weight })
        const rooms = ends(s, roomOf)
        rooms.forEach((from, i) => {
          if (s.room !== from) return
          const to = rooms[1 - i]
          add({ room: to, weight: false })
          if (loose === s.room) {
            add({ room: to, cargo: to, weight: false })
            add({ cargo: to })
          }
          if (loose === to) add({ cargo: s.room })
        })
        // Enumerate freight to EVERY destination, including feeding the wrong
        // socket. Only CATCH points along the long axis of the receiving runway.
        if (powered && s.pair.includes('INLET') && rooms.length) {
          const outlet = s.pair.find((p) => p !== 'INLET')!
          const dest = outlet === 'CATCH' && forbidden !== 'catch' ? catchDeck : roomOf(outlet)
          if (s.cargo === inlet || (s.cargo === shaft && dest === catchDeck)) {
            add({ cargo: dest === catchDeck ? alternate : dest })
          }
          if (s.room === dispatch && s.cargo === plate) add({ room: dest, weight: false })
        }
        return out
      },
      won: (s) => s.room === switchroom && s.cargo === alternate && connected(s, 'SUPPLY', 'SPAN'),
    },
  )
}
