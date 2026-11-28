import R from '@dimforge/rapier3d-compat'
import { beforeAll, beforeEach, afterEach, expect, it } from 'vitest'
import { chamber16 as level } from '../src/levels/chamber16'
import { ChamberPhysics } from '../src/physics/chamber'
import { controls, shotCorners, v } from './advanced-input'

let sim: ChamberPhysics
beforeAll(async () => {
  await R.init()
})
beforeEach(() => {
  sim = new ChamberPhysics(level)
})
afterEach(() => sim.world.free())

it.each(shotCorners)('extracts the sample, validates optics and reaches observation at (%s,%s)', (dx, dy) => {
  const { walk, wait, shoot, grab, release, press } = controls(sim, [dx, dy])
  const east = v(1, 0, 0)
  wait(0.6)
  walk(8, 14)
  walk(16, 14)
  shoot('blue', 'P_VAULT')
  shoot('red', 'P_DECON')
  walk(15.8, 9.5)
  walk(17.2, 9.4)
  press('REVERSE')
  wait(7)
  expect(sim.cube.translation().x, JSON.stringify(sim.cube.translation())).toBeGreaterThan(18)
  walk(16, 8.8)
  walk(16, 6.5)
  walk(19, 6.4)

  grab(0)
  walk(19.3, 8, east)
  release(east)
  wait(0.7)
  expect(sim.buttons.get('MASS')).toBe(true)
  walk(19.2, 6.45)
  expect(sim.cubes[1].body.translation().x).toBeGreaterThan(17)
  grab(1)
  walk(16.2, 7.8, east)
  walk(16.2, 10, east)
  walk(13.3, 10, east)
  release(east)
  walk(13.3, 13)
  wait(0.6)
  expect(sim.buttons.get('OPTICS'), JSON.stringify(sim.cubes[1].body.translation())).toBe(true)
  walk(17.2, 9.4)
  press('REVERSE')
  walk(16, 14)
  walk(32, 14)
  walk(32, 10)
  walk(38, 10)
  expect(sim.complete).toBe(true)
})

it.each([
  [0, 12],
  [1, 24],
])('emancipates carried cargo %s at personnel scrubber %s', (index, x) => {
  const { walk, wait, grab } = controls(sim)
  wait(0.5)
  if (index === 0) {
    walk(6, 6.4)
    grab(0)
    walk(7, 14)
  } else {
    walk(8, 14)
    walk(16, 14)
    // Isolate the east scrubber with an extracted prism on the vault side.
    sim.cubes[1].body.setTranslation(v(17, 2.46, 11), true)
    walk(17, 12.3)
    grab(1)
    walk(17, 14)
  }
  walk(x + 0.9, 14, v(1, 0, 0))
  expect(sim.held).toBe(false)
  expect(sim.cubes[index].body.translation().x).toBeCloseTo(level.cubes[index].spawn[0], 1)
  expect(sim.doors.get('exit')).toBe(0)
})
it('stops a crouching subject at the inspection port', () => {
  const { walk, wait, tick } = controls(sim)
  wait(0.5)
  walk(3, 7.5)
  walk(3, 5)
  for (let i = 0; i < 300; i++) tick(v(-4, 0, 0), v(-1, 0, 0), true, true)
  expect(sim.eyeHeight).toBeCloseTo(1.15)
  const sill = level.walls.find((w) => w.id === 'slot-sill')!
  const lintel = level.glass.find((w) => w.id === 'inspection-slot')!
  const clearance = lintel.center[1] - lintel.size[1] / 2 - (sill.center[1] + sill.size[1] / 2)
  expect(clearance).toBeGreaterThan(level.cubes[0].size)
  const capsule = sim.player.collider(0)
  expect(clearance).toBeLessThan(2 * (capsule.halfHeight() + capsule.radius()))
  expect(sim.player.translation().x).toBeGreaterThan(1.6)
})
it('keeps cargo in decontamination under forward flow and removes the walkway during extraction', () => {
  const { walk, wait, shoot, press } = controls(sim)
  wait(0.5)
  walk(8, 14)
  walk(16, 14)
  shoot('blue', 'P_VAULT')
  shoot('red', 'P_DECON')
  wait(2)
  expect(sim.cube.translation().x).toBeLessThan(10)
  walk(15.8, 9.5)
  walk(17.2, 9.4)
  press('REVERSE')
  wait(0.2)
  expect(sim.bridges.segments.length).toBe(0)
  expect(sim.doors.get('exit')).toBe(0)
})
