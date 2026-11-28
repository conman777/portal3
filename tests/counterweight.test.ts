import { counterweightSearch } from './sector-c-search'
import R from '@dimforge/rapier3d-compat'
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { chamber26 } from '../src/levels/chamber26'
import { ChamberPhysics } from '../src/physics/chamber'
import { controls, expectPocketed, v } from './advanced-input'
import { assignments, exitWires, stagedControls, traverse } from './sector-c-input'

let sim: ChamberPhysics
beforeAll(() => R.init())
beforeEach(() => {
  sim = new ChamberPhysics(chamber26)
})
afterEach(() => sim.world.free())

it.each(assignments)(
  'ships the ballast and projects the alternate span with $first first at $offset',
  ({ first, other, offset }) => {
    const { shoot, walk, wait, grab, release, tick } = stagedControls(sim, offset)
    wait(5)
    shoot(first, 'INLET')
    walk(6, 12)
    shoot(other, 'CATCH')
    wait(5)
    walk(4, 7.6)
    grab(0)
    wait(5)
    expect(sim.buttons.get('DISPATCH')).toBe(false)
    walk(7, 5.2, v(0, 0, -1))
    release(v(0, 0, -1))
    wait(5)
    expect(sim.funnels.segments).toHaveLength(0)
    walk(4, 6)
    wait(15)
    expect(sim.buttons.get('DISPATCH')).toBe(true)
    expect(sim.cube.translation().x).toBeGreaterThan(19)
    walk(6, 8)
    wait(5)
    expect(sim.buttons.get('ALTERNATE')).toBe(true)
    walk(10, 1.4)
    shoot(other, 'TRANSFER')
    traverse(sim, 'INLET')
    wait(5)
    walk(21.5, 15.4)
    shoot(first, 'LANDING')
    traverse(sim, 'TRANSFER')
    walk(26, 3)
    wait(5)
    shoot(other, 'SUPPLY')
    shoot(first, 'SPAN')
    wait(5)
    expect(sim.bridges.segments.length).toBeGreaterThan(1)
    walk(28.6, 3)
    walk(28.6, 8)
    tick(v(0, 0, 3), v(1, 0, 0), true)
    walk(28.6, 10)
    walk(48, 10)
    expect(sim.complete).toBe(true)
  },
)
it('pockets the freight shutter and separates the exit indicators', () => {
  expectPocketed(chamber26, 'catch-shutter', ['catch-west-pocket', 'catch-east-pocket'])
  exitWires(sim)
})

it('exhausts freight, manual carry, plate occupancy and both portal assignments', () => {
  expect(counterweightSearch(chamber26).changes).toBe(4)
  expect(counterweightSearch(chamber26, 'self-weight').changes).toBe(Infinity)
  expect(counterweightSearch(chamber26, 'catch').changes).toBe(Infinity)
})

it('recovers freight misdirected to the final socket before the catch has power', () => {
  const { walk, wait, shoot, grab, release } = controls(sim)
  wait(1)
  shoot('blue', 'INLET')
  walk(8, 15.52)
  shoot('red', 'FINAL')
  walk(4, 7.6)
  grab(0)
  walk(7, 5.2, v(0, 0, -1))
  release(v(0, 0, -1))
  walk(4, 6)
  wait(15)
  expect(sim.buttons.get('ALTERNATE')).toBe(false)
  expect(sim.doors.get('catch-shutter')).toBe(0)
  walk(6, 8)
  wait(5)
  expect(sim.buttons.get('DISPATCH')).toBe(true)
  expect(sim.cube.translation().x).toBeCloseTo(4, 1)
})

it('cannot hand-deliver cargo through the unpowered freight connection', () => {
  const { shoot, walk, wait, grab, release } = controls(sim)
  wait(1)
  shoot('blue', 'INLET')
  walk(6, 12)
  shoot('red', 'CATCH')
  walk(4, 7.6)
  grab(0)
  walk(7, 0.76, v(0, 0, -1))
  wait(2, v(0, 0, -1))
  expect(sim.held).toBe(true)
  expect(sim.buttons.get('DISPATCH')).toBe(false)
  expect(sim.cube.translation().z).toBeGreaterThan(16)
  release(v(0, 0, -1))
  wait(5)
  expect(sim.buttons.get('ALTERNATE')).toBe(false)
  expect(sim.buttons.get('DISPATCH')).toBe(true)
})

it('keeps the bridge sockets hidden from freight and both approach compartments', () => {
  for (const x of [1, 7, 11.5, 12.5, 17, 21.5])
    for (const z of [1, 6, 14.8, 17.5, 21]) {
      sim.player.setTranslation(v(x, z > 16 ? 4.6 : 1.9, z), true)
      for (const p of chamber26.panels.filter((p) => p.id === 'SUPPLY' || p.id === 'SPAN'))
        expect(
          sim.shoot(
            'blue',
            v(...p.origin)
              .sub(sim.eye())
              .normalize(),
          ),
          p.id,
        ).toBe(false)
    }
})

it('checks every possible bridge outlet against the actual trench', () => {
  const cube = chamber26.cubes[0]
  const powered = new ChamberPhysics({
    ...chamber26,
    cubes: [{ ...cube, spawn: [20.1, 3.45, 21] }],
  })
  try {
    controls(powered).wait(1)
    expect(powered.buttons.get('ALTERNATE')).toBe(true)
    const crossing = []
    for (const [index, a] of chamber26.panels.entries()) {
      for (const b of chamber26.panels.slice(index + 1)) {
        powered.gates = { blue: { panel: a, center: v(...a.origin) }, red: { panel: b, center: v(...b.origin) } }
        powered.bridges.update(powered.gates)
        if (
          powered.bridges.segments.some((s) => Math.min(s.start.x, s.end.x) <= 30 && Math.max(s.start.x, s.end.x) >= 40)
        )
          crossing.push([a.id, b.id].sort())
      }
    }
    expect(crossing).toEqual([['SPAN', 'SUPPLY']])
  } finally {
    powered.world.free()
  }
})

it('resets a full-speed jumping subject in the unbridged trench', () => {
  const { walk, wait } = controls(sim)
  sim.player.setTranslation(v(23.5, 1.9, 10), true)
  wait(0.4)
  walk(28, 10)
  const east = v(5.1, 0, 0)
  let jumped = false
  for (let i = 0; i < 360 && !sim.playerReset; i++) {
    const jump: boolean = !jumped && sim.player.translation().x >= 29.9
    sim.step({ look: east.clone().normalize(), move: east, jump })
    jumped ||= jump
  }
  expect(jumped).toBe(true)
  expect(sim.playerReset).toBe(true)
  expect(sim.complete).toBe(false)
})

it('keeps the weighted dispatch plate outside every redirected freight tube', () => {
  controls(sim).wait(1)
  expect(sim.buttons.get('DISPATCH')).toBe(true)
  const reachesPlate = []
  for (const [index, a] of chamber26.panels.entries())
    for (const b of chamber26.panels.slice(index + 1)) {
      sim.gates = { blue: { panel: a, center: v(...a.origin) }, red: { panel: b, center: v(...b.origin) } }
      sim.funnels.trace(sim.gates)
      expect(sim.funnels.at(v().copy(sim.cube.translation()))).toBeUndefined()
      if (
        sim.funnels.segments.some(
          (segment) => segment.direction.x > 0.99 && segment.end.x >= 20 && Math.abs(segment.end.z - 21) <= 1.25,
        )
      )
        reachesPlate.push([a.id, b.id].sort())
    }
  expect(reachesPlate).toEqual([['CATCH', 'INLET']])
})

it('cannot bank alternate power by leaving the ballast on dispatch and standing on the catch plate', () => {
  const { walk, wait } = controls(sim)
  sim.player.setTranslation(v(18.6, 3.8, 22.6), true)
  wait(0.5)
  walk(20.1, 21)
  wait(5)
  expect(sim.buttons.get('DISPATCH')).toBe(true)
  expect(sim.buttons.get('ALTERNATE')).toBe(true)
  expect(sim.doors.get('catch-shutter')).toBe(1)
  walk(17.4, 22.3)
  wait(5)
  expect(sim.buttons.get('ALTERNATE')).toBe(false)
  expect(sim.doors.get('exit')).toBe(0)
  expect(sim.bridges.segments).toHaveLength(0)
})

it('blocks the landing registration from dispatch and both freight channels', () => {
  const landing = chamber26.panels.find((p) => p.id === 'LANDING')!
  for (const x of [0.4, 5, 11.5, 13, 18, 20.6])
    for (const z of [0.4, 2.9, 9, 15.5, 16.5, 18.3, 19.7, 23.5]) {
      if (x > 12 && z < 16) continue // the transfer room has the intended sight port
      for (const height of [1.99, 2.8, 4.55, 5.8]) {
        sim.player.setTranslation(v(x, height, z), true)
        for (const dx of [-landing.halfWidth, 0, landing.halfWidth]) {
          const look = v(...landing.origin)
            .addScaledVector(v(...landing.right), dx)
            .sub(sim.eye())
            .normalize()
          expect(sim.shoot('blue', look) && sim.gates.blue?.panel.id === landing.id).toBe(false)
        }
      }
    }
})
