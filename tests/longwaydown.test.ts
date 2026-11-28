import R from '@dimforge/rapier3d-compat'
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { chamber30 } from '../src/levels/chamber30'
import { ChamberPhysics } from '../src/physics/chamber'
import { controls, expectPocketed, v } from './advanced-input'
import { registrations, verifyCircuits } from './final-input'
import { longWaySearch } from './final-search'

let sim: ChamberPhysics
beforeAll(() => R.init())
beforeEach(() => {
  sim = new ChamberPhysics(chamber30)
})
afterEach(() => sim.world.free())
it.each(registrations)(
  'dispatches the payload before the courier with $first at $offset',
  ({ first, second, offset }) => {
    const { wait, walk, shoot, grab, release, tick, press } = controls(sim, offset)
    wait(5)
    shoot(first, 'CATCH')
    wait(5)
    walk(7, 5)
    shoot(second, 'STAGE')
    wait(5)
    walk(7, 3.8)
    grab(0)
    walk(6, 5, v(-1, 0, 0))
    release(v(-1, 0, 0))
    wait(5)
    expect(sim.buttons.get('UPPER'), JSON.stringify(sim.cube.translation())).toBe(true)
    walk(8, 9.1)
    shoot(first, 'DISCHARGE')
    wait(5)
    walk(8, 9.1)
    walk(10, 11.6)
    walk(25, 11.6)
    walk(25, 9.1)
    shoot(second, 'DROP')
    wait(5)
    walk(25, 11.6)
    walk(11, 11.6)
    walk(11, 8.8)
    press('RELEASE')
    wait(5)
    expect(sim.buttons.get('CONTACT'), JSON.stringify(sim.cube.translation())).toBe(true)
    walk(7, 8)
    walk(6, 5)
    for (let i = 0; i < 100 && !sim.launches.length; i++) tick(v(-4, 0, 0))
    expect(sim.launches.length).toBe(1)
    wait(5)
    expect(sim.player.translation().y).toBeGreaterThan(5)
    walk(8, 11)
    walk(8, 19)
    walk(19, 19)
    shoot(first, 'PROJECTOR')
    wait(5)
    shoot(second, 'CROSSING')
    wait(5)
    walk(19, 17.7)
    tick(v(0, 0, -4), v(0, 0, -1), true)
    walk(19, 16)
    tick(v(4, 0, 0), v(1, 0, 0), true)
    expect(sim.bridges.segments).toHaveLength(2)
    walk(42, 16)
    expect(sim.complete).toBe(true)
  },
)
it('pockets both survey leaves', () =>
  expectPocketed(chamber30, 'survey-shutter', ['contact-left-pocket', 'contact-right-pocket']))

it('exhausts the launch, reverse portal transfers, brake and projector configurations', () => {
  expect(longWaySearch(chamber30).changes).toBe(4)
  for (const ban of ['catch', 'drop', 'late-launch'] as const)
    expect(longWaySearch(chamber30, ban).changes, ban).toBe(Infinity)
})

it('lands an early passenger outside the catch sightline and permits a return to dispatch', () => {
  const { walk, tick, wait, grab } = controls(sim)
  walk(6, 5)
  for (let i = 0; i < 120 && !sim.launches.length; i++) tick(v(-4, 0, 0))
  wait(5)
  expect(sim.player.translation().y).toBeGreaterThan(5)
  for (const [x, z] of [
    [3, 11],
    [7.1, 11],
    [7.1, 16],
    [7.1, 10.45],
  ]) {
    walk(x, z)
    const target = chamber30.panels.find((p) => p.id === 'STAGE')!
    for (const side of [-0.7, 0, 0.7]) {
      const look = v(...target.origin)
        .addScaledVector(v(...target.right), side)
        .sub(sim.eye())
        .normalize()
      expect(sim.shoot('blue', look) && sim.gates.blue?.panel.id === 'STAGE').toBe(false)
    }
  }
  walk(2.1, 11)
  tick(v(-4, 0, 0), v(-1, 0, 0), true)
  walk(1.1, 10.7)
  wait(1)
  for (let i = 0; i < 180 && sim.player.translation().z > 9; i++) tick(v(0, 0, -4), v(0, 0, -1), i % 75 === 0)
  walk(1.1, 8)
  wait(1)
  walk(1.1, 2.2)
  walk(7, 3.8)
  grab(0)
  expect(sim.buttons.get('CONTACT')).toBe(false)
})

it('rejects a combined payload and keeps a jumping held cube below the gallery sill', () => {
  const { walk, grab, tick, wait } = controls(sim)
  walk(7, 3.8)
  grab(0)
  walk(4, 5, v(0, 0, 1))
  wait(5)
  expect(sim.player.translation().y).toBeLessThan(2.1)
  expect(sim.plateAges.get('courier') ?? Infinity).toBeGreaterThan(5)
  walk(4, 8.7)
  const look = v(0, 0.76, 1).normalize()
  for (let i = 0; i < 180; i++) {
    tick(v(0, 0, 4), look, i % 90 === 0)
    expect(sim.cube.translation().z).toBeLessThan(9.65)
  }
  expect(sim.held).toBe(true)
  expect(sim.buttons.get('UPPER')).toBe(false)
})

it('pockets the cargo brake and displays all required exit and transport inputs', () => {
  expectPocketed(chamber30, 'cargo-brake', ['brake-left-pocket', 'brake-right-pocket'])
  verifyCircuits(sim)
})

it('cannot backfeed the stage from the lower chute, and recovers misrouted freight locally', () => {
  const { walk, wait, shoot, grab, release } = controls(sim)
  wait(1)
  shoot('blue', 'CATCH')
  walk(8, 9.1)
  shoot('red', 'DISCHARGE')
  walk(7, 3.8)
  grab(0)
  walk(6, 5, v(-1, 0, 0))
  release(v(-1, 0, 0))
  wait(5)
  expect(sim.cube.translation().x).toBeLessThan(8)
  expect(sim.buttons.get('UPPER')).toBe(false)
  expect(sim.doors.get('survey-shutter')).toBe(0)
  walk(7, 5)
  shoot('blue', 'STAGE')
  walk(6, 5)
  for (let i = 0; i < 120 && !sim.launches.length; i++) controls(sim).tick(v(-4, 0, 0))
  wait(5)
  walk(4.9, 10.8)
  grab(0)
  expect(sim.buttons.get('CONTACT')).toBe(false)
})

it('finds a single projected crossing over the full trench among all registrations', () => {
  const powered = new ChamberPhysics({ ...chamber30, cubes: [{ ...chamber30.cubes[0], spawn: [25, 3.55, 2] }] })
  try {
    controls(powered).wait(1)
    expect(powered.buttons.get('CONTACT')).toBe(true)
    const crossing = []
    for (const [i, a] of chamber30.panels.entries())
      for (const b of chamber30.panels.slice(i + 1)) {
        powered.gates = { blue: { panel: a, center: v(...a.origin) }, red: { panel: b, center: v(...b.origin) } }
        powered.bridges.update(powered.gates)
        powered.funnels.trace(powered.gates)
        expect(powered.funnels.segments.every((s) => Math.max(s.start.x, s.end.x) < 21)).toBe(true)
        if (
          powered.bridges.segments.some(
            (s) => s.start.x <= 21 && s.end.x >= 34 && s.start.z >= 10 && s.end.z <= 20,
          )
        )
          crossing.push([a.id, b.id])
      }
    expect(crossing).toEqual([['PROJECTOR', 'CROSSING']])
  } finally {
    powered.world.free()
  }
})

it('allows one departure per cycle when both loose travelers step onto the carriage', () => {
  const plate = chamber30.faithPlates![0]
  const together = new ChamberPhysics({
    ...chamber30,
    spawn: { feet: [4.6, 1, 5], target: [4, 2, 8] },
    cubes: [{ ...chamber30.cubes[0], spawn: [3.4, 1.44, 5] }],
  })
  try {
    let departures = 0
    for (let frame = 0; frame < 60; frame++) {
      controls(together).tick()
      departures += together.launches.length
    }
    expect(together.plateAges.get(plate.id)).toBeLessThan(0.5)
    expect(departures).toBe(1)
  } finally {
    together.world.free()
  }
})

it('returns an inspection-lane misdelivery to the original dispatch floor', () => {
  const { walk, wait, shoot, grab, release } = controls(sim)
  wait(1)
  shoot('blue', 'CATCH')
  walk(7, 2.5)
  shoot('red', 'INSPECTION')
  walk(7, 3.8)
  grab(0)
  walk(6, 5, v(-1, 0, 0))
  release(v(-1, 0, 0))
  wait(5)
  expect(sim.cube.translation().x).toBeCloseTo(7, 1)
  expect(sim.cube.translation().z).toBeCloseTo(3, 1)
  expect(sim.buttons.get('UPPER')).toBe(false)
})
