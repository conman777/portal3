import R from '@dimforge/rapier3d-compat'
import { beforeAll, beforeEach, afterEach, expect, it } from 'vitest'
import { chamber08 as level } from '../src/levels/chamber08'
import { ChamberPhysics } from '../src/physics/chamber'
import { controls, v } from './advanced-input'
let sim: ChamberPhysics
beforeAll(async () => {
  await R.init()
})
beforeEach(() => {
  sim = new ChamberPhysics(level)
})
afterEach(() => sim.world.free())

it('threads the diagonal, catches the ballast, interrupts its support and crosses to the final chamberlock', () => {
  const { tick, wait, walk, shoot, grab, release } = controls(sim)
  const diagonal = v(1, 0, 1).normalize()
  wait(1)
  walk(4.4, 4.9)
  grab(0)
  walk(4.78, 1.78, diagonal)
  release(diagonal)
  wait(0.9)

  expect([...sim.buttons.entries()], JSON.stringify(sim.cubes[0].body.translation())).toEqual(
    expect.arrayContaining([
      ['R_FIZZ', true],
      ['R_BRIDGE', true],
      ['R_EXIT', true],
      ['B_HIGH', false],
    ]),
  )
  expect(sim.doors.get('exit')).toBe(0)
  walk(3, 5)
  shoot('blue', 'P_SOURCE')
  shoot('red', 'P_HIGH_BAY')
  walk(8, 8)
  walk(10.8, 6.9)
  grab(1)
  walk(8, 8.3)
  walk(5.8, 8.3)
  release()
  wait(2.7)
  const ballast = sim.cubes[1].body
  expect(ballast.translation().y, JSON.stringify(ballast.translation())).toBeCloseTo(4.55 + 0.06 + 0.425, 1)
  expect(sim.buttons.get('B_HIGH')).toBe(false)
  walk(3, 4)
  walk(3, 3)
  const end = sim.laserSegments[0].end
  expect(end.x).toBeCloseTo(sim.player.translation().x - 0.377, 1)
  expect(sim.buttons.get('R_BRIDGE')).toBe(false)
  expect(sim.buttons.get('R_EXIT')).toBe(false)
  wait(0.5 - sim.laserBurn)
  expect(sim.laserBurn).toBeCloseTo(0.5, 2)
  expect(sim.bridges.segments).toHaveLength(0)
  walk(3, 4)
  wait(1.2)
  expect(sim.buttons.get('B_HIGH'), JSON.stringify(ballast.translation())).toBe(true)
  expect(sim.doors.get('exit')).toBe(1)
  walk(2, 10.3)
  tick(v(0, 0, 3.5), v(0, 0, 1), true)
  walk(2, 12.5)
  for (let i = 0; i < 120 && sim.player.translation().x < 12; i++) tick(v(-4, 0, 0))
  expect(sim.player.translation().y).toBeGreaterThan(5)
  walk(16.4, 4)
  walk(28, 4)
  expect(sim.complete).toBe(true)
})
it('recycles an unsupported launch in coolant beyond the high bay', () => {
  sim.cubes[1].body.setTranslation(v(5.8, 0.58, 10), true)
  const { tick } = controls(sim)
  let launched = false,
    splash = false
  for (let i = 0; i < 320; i++) {
    tick()
    launched ||= !!sim.launches.length
    splash ||= !!sim.splashes.length
  }
  expect(launched && splash).toBe(true)
  expect(sim.buttons.get('B_HIGH')).toBe(false)
})
it('dissolves the carried prism at the live grill', () => {
  const { wait, walk, grab } = controls(sim)
  wait(1)
  walk(4.4, 4.9)
  grab(0)
  walk(4.4, 10)
  wait(1)
  expect(sim.held).toBe(false)
  expect(sim.cubes[0].body.translation().x).toBeCloseTo(5)
  expect(sim.doors.get('exit')).toBe(0)
})

it('interrupts the optical circuit even when only the edge of the beam touches the capsule', () => {
  sim.cubes[0].body.setTranslation(v(6, 0.43, 3), true)
  sim.cubes[0].body.setRotation({ x: 0, y: Math.sin(Math.PI / 8), z: 0, w: Math.cos(Math.PI / 8) }, true)
  const { wait } = controls(sim)
  wait(0.8)
  expect(sim.buttons.get('R_EXIT')).toBe(true)
  sim.player.setTranslation(v(3, 0.9, 3.35), true)
  wait(0.5)
  expect(sim.laserBurn).toBe(0.5)
  expect(sim.laserSegments[0].end.x).toBeLessThan(3)
  expect(sim.buttons.get('R_EXIT')).toBe(false)
})

it.each([
  { missing: 'R_FIZZ', source: [18.84, 0.43, 13], aim: [0, 0, 1] },
  { missing: 'R_EXIT', source: [8, 0.43, 6], aim: [1, 0, 0] },
])('keeps the weighted chamberlock closed when $missing is dark', ({ missing, source, aim }) => {
  sim.world.free()
  sim = new ChamberPhysics({
    ...level,
    lasers: [{ id: 'isolated-feed', origin: v(...source).toArray(), direction: v(...aim).toArray() }],
  })
  sim.cubes[1].body.setTranslation(v(16.4, 2.15, 10), true)
  controls(sim).wait(1.2)
  for (const id of level.doors[0].requiredButtons) expect(sim.buttons.get(id), id).toBe(id !== missing)
  expect(sim.doors.get('exit')).toBe(0)
})

it('preserves the upstream relay when the subject interrupts the redirected segment', () => {
  const prism = sim.cubes[0].body
  prism.setTranslation(v(6, 0.43, 3), true)
  prism.setRotation({ x: 0, y: Math.sin(Math.PI / 8), z: 0, w: Math.cos(Math.PI / 8) }, true)
  const { wait } = controls(sim)
  wait(1)
  expect(sim.buttons.get('R_BRIDGE')).toBe(true)
  sim.player.setTranslation(v(11, 0.9, 8), true)
  wait(0.5)
  expect(sim.laserBurn).toBe(0.5)
  expect(sim.buttons.get('R_FIZZ')).toBe(true)
  expect(sim.buttons.get('R_BRIDGE')).toBe(false)
  expect(sim.buttons.get('R_EXIT')).toBe(false)
  expect(sim.fieldActive(level.fizzlers[0])).toBe(false)
})
