// Each zero-cost closure floods every walk, drop, use, carry and transit before
// expanding either gun trigger. The first two placements establish the initial pair.
import type { Chamber } from '../src/levels/schema'

type Room = 'dispatch' | 'booth' | 'vault' | 'supply' | 'cabinet'
type Cargo = 'deposit' | 'tube' | 'flight' | 'caught' | Room | 'receipt' | 'final'
type State = {
  room: Room
  pair: [string, string]
  cargo: Cargo
  running: boolean
  onPlate: boolean
  retained: boolean
}
const blank = ''
export function shortestReconfiguration(level: Chamber, forbidInsight = false) {
  const escrow = level.id === 'chamber22'
  const bank = escrow ? 'VAULT' : 'BANK'
  const rooms: Record<string, Room> = {
    ACCESS: 'dispatch',
    SERVICE: 'dispatch',
    BOOTH: 'booth',
    SURVEY: 'booth',
    VAULT: 'vault',
    BANK: 'vault',
    INLET: 'dispatch',
    INSPECTION: 'vault',
    SUPPLY: 'supply',
    RETURN: 'vault',
    FINAL_FEED: 'cabinet',
  }
  // INLET discharges over the return field. Both source cabinets have shot
  // windows. Their sealed plinths can be entered only through a linked gate.
  function canEnter(room: Room, id: string) {
    return id !== 'INLET' && rooms[id] === room
  }
  function visible(s: State, id: string) {
    if (s.room === 'vault' || s.room === 'cabinet') return rooms[id] === 'vault' || rooms[id] === 'cabinet'
    if (id === bank) return s.room === 'booth' && (!escrow || s.cargo === 'deposit')
    if (id === 'INLET') return s.room === 'dispatch'
    return ['dispatch', 'booth', 'supply'].includes(rooms[id])
  }
  function fieldOpen(s: State) {
    return s.onPlate && s.pair.includes(bank) && s.pair.includes('SUPPLY')
  }
  function allowed(s: State, t: State) {
    // Once freight is in motion, prohibit only a rising edge of the field.
    return escrow || !forbidInsight || !['flight', 'caught'].includes(s.cargo) || !fieldOpen(s) || fieldOpen(t)
  }
  function moves(s: State): State[] {
    const out: State[] = []
    const add = (patch: Partial<State>) => {
      const t = { ...s, ...patch }
      if (allowed(s, t)) out.push(t)
    }
    if (s.room === 'vault' || s.room === 'booth') add({ room: 'dispatch', onPlate: false })
    if (!escrow && s.room === 'dispatch') add({ onPlate: !s.onPlate })
    if (escrow && s.room === 'dispatch') add({ running: !s.running })
    if (s.pair.every(Boolean))
      for (const i of [0, 1]) {
        if (!canEnter(s.room, s.pair[i])) continue
        const dest = rooms[s.pair[1 - i]]
        add({ room: dest, onPlate: false })
        if (s.cargo === s.room) add({ room: dest, cargo: dest, onPlate: false })
      }
    if (escrow) {
      if (s.running && s.cargo === 'deposit') add({ cargo: 'flight' })
      if (s.cargo === 'flight') {
        const inlet = s.pair.indexOf('INLET')
        if (s.running && inlet >= 0 && s.pair[1 - inlet] && !(forbidInsight && s.retained))
          add({ cargo: rooms[s.pair[1 - inlet]] })
        if (!s.running) add({ cargo: 'deposit' })
      }
      if (s.cargo === s.room && s.pair.includes('INLET')) add({ cargo: 'deposit' })
      if (s.room === 'vault' && s.cargo === 'vault') add({ cargo: 'receipt' })
    } else {
      if (s.onPlate && s.cargo === 'tube' && fieldOpen(s)) add({ cargo: 'flight' })
      if (s.cargo === 'flight') add({ cargo: fieldOpen(s) ? 'caught' : 'tube' })
      if (s.room === 'vault' && s.cargo === 'caught') add({ cargo: 'vault' })
      if (s.room === 'vault' && s.cargo === 'vault') add({ cargo: 'final' })
    }
    if (s.pair.some(Boolean)) add({ pair: [blank, blank], retained: false })
    return out
  }
  const initial: State = {
    room: 'dispatch',
    pair: [blank, blank],
    cargo: escrow ? 'deposit' : 'tube',
    running: false,
    retained: false,
    onPlate: false,
  }
  const seen = new Set<string>()
  let layer = [initial]
  for (let shots = 0; layer.length; shots++) {
    const next: State[] = []
    for (let index = 0; index < layer.length; index++) {
      const s = layer[index],
        key = JSON.stringify(s)
      if (seen.has(key)) continue
      seen.add(key)
      if (
        s.room === 'vault' &&
        (escrow
          ? s.cargo === 'receipt'
          : s.cargo === 'final' &&
            (s.pair.includes('FINAL_FEED') || s.pair.includes('SUPPLY')) &&
            s.pair.includes('RETURN'))
      )
        return shots - 2
      layer.push(...moves(s))
      for (const { id } of level.panels)
        for (const i of [0, 1]) {
          if (s.pair.includes(id) || !visible(s, id)) continue
          const pair: State['pair'] = [...s.pair]
          pair[i] = id
          // A vault shot made *after* placing the inlet is still legal in the counterfactual.
          const retained = id === 'INLET' && rooms[s.pair[1 - i]] === 'vault'
          const t = { ...s, pair, retained }
          if (allowed(s, t)) next.push(t)
        }
    }
    layer = next
  }
  return Infinity
}
