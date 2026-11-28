import R from '@dimforge/rapier3d-compat'
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { chamber21 as level } from '../src/levels/chamber21'
import { ChamberPhysics } from '../src/physics/chamber'
import { circuitPowered } from '../src/physics/circuits'
import { controls, expectPocketed, shotCorners, v } from './advanced-input'

let sim: ChamberPhysics
beforeAll(async () => {
  await R.init()
})
beforeEach(() => {
  sim = new ChamberPhysics(level)
})
afterEach(() => sim.world.free())

it.each(shotCorners)('carries both wing dependencies to the Apex at (%s, %s)', (dx, dy) => {
  const { wait, walk, press, grab, tick, shoot, release } = controls(sim, [dx, dy])
  wait(0.4)
  walk(2.5, 16.8)
  press('STAGE')
  walk(3.5, 18.7)
  grab(0)
  walk(4.8, 16)
  walk(16, 16)
  for (let i = 0; i < 300 && sim.player.translation().z > 8; i++) tick(v(0, 0, -4))
  wait(0.7)
  expect(sim.player.translation().y).toBeGreaterThan(5)
  expect(sim.heldCube?.spec.id).toBe('staging-prism')
  walk(21.5, 6)
  walk(21.5, 2.28)
  walk(23, 2.28)
  release()
  walk(22.5, 2.1)
  shoot('blue', 'P_FEED')
  shoot('red', 'P_RETURN')
  wait(0.6)
  expect(sim.fieldActive(level.fizzlers[0])).toBe(false)
  walk(26.8, 2.1)
  walk(26.8, 4.6)
  grab(1)
  walk(27, 10.8)
  walk(28, 15.8)
  for (let i = 0; i < 600 && sim.player.translation().y < 14; i++) tick()
  expect(sim.player.translation().y).toBeGreaterThan(13.8)
  const east = v(1, 0, 0)
  for (let i = 0; i < 180 && sim.player.translation().x < 29; i++) tick(v(5, 0, 0), east)
  expect(sim.heldCube?.body.translation().y).toBeGreaterThan(13)
  sim.interact(east)
  wait(1)
  expect(sim.buttons.get('BALLAST')).toBe(true)
  for (let i = 0; i < 300 && sim.player.translation().x < 30; i++) tick(v(6, 0, 0))
  walk(30.6, 13.6)
  walk(38, 13.6)
  walk(46, 15)
  expect(sim.complete).toBe(true)
})

it('requires the staging supply to project a span across the coolant', () => {
  const { wait, walk, press } = controls(sim)
  wait(0.4)
  expect(sim.bridges.segments).toHaveLength(0)
  walk(2.5, 16.8)
  press('STAGE')
  wait(0.1)
  expect(sim.bridges.segments[0].end.x).toBeGreaterThan(17)
  expect(sim.doorOpen).toBe(0)
})

it('opens the shutter on inline power while the field still scrubs freight and the funnel pushes down', () => {
  const { wait, shoot } = controls(sim)
  sim.player.setTranslation(v(22, 5.92, 2), true)
  wait(0.4)
  shoot('blue', 'P_FEED')
  shoot('red', 'P_RETURN')
  wait(1)
  expect(sim.buttons.get('INLINE')).toBe(true)
  expect(sim.buttons.get('TURN')).toBe(false)
  expect(sim.doors.get('twin-shutter')).toBe(1)
  expect(sim.funnels.segments[0].reversed).toBe(false)
  expect(sim.fieldActive(level.fizzlers[0])).toBe(true)
  sim.cubes[1].body.setTranslation(v(27, 5.44, 9.05), true)
  wait(0.2)
  expect(sim.cubes[1].body.translation().z).toBeCloseTo(6, 1)
})

it('holds freight below the Apex while the undertow is descending', () => {
  const { wait, shoot, grab } = controls(sim)
  sim.player.setTranslation(v(22, 5.92, 2), true)
  wait(0.4)
  shoot('blue', 'P_FEED')
  shoot('red', 'P_RETURN')
  // Even a prism smuggled through the energized field cannot ride a downflow.
  sim.player.setTranslation(v(28, 3.92, 15.25), true)
  sim.cubes[1].body.setTranslation(v(28, 3.46, 14), true)
  wait(0.3)
  grab(1)
  for (let i = 0; i < 240; i++) {
    sim.step({ move: v(), look: v(0, 0, -1), jump: i % 60 === 0, crouch: false })
    expect(sim.player.translation().y).toBeLessThan(6)
    expect(sim.heldCube?.spec.id).toBe('transfer-prism')
  }
  expect(sim.buttons.get('BALLAST')).toBe(false)
  expect(sim.doorOpen).toBe(0)
})

it.each(['STAGE', 'INLINE', 'TURN', 'BALLAST'])('cannot open the Apex with %s missing', (missing) => {
  const inputs = new Map(level.doors[0].requiredButtons.map((id) => [id, id !== missing]))
  expect(circuitPowered(level.doors[0], inputs)).toBe(false)
})

it('houses both retracted leaves inside the gallery bulkhead', () => {
  expectPocketed(level, 'twin-shutter', ['west-pocket', 'east-pocket'])
})

it('drops an attempted jump across the unpowered staging span into coolant', () => {
  const { wait, walk } = controls(sim)
  wait(0.4)
  walk(5.6, 16)
  for (let i = 0; i < 180 && !sim.playerReset; i++) {
    sim.step({ move: v(5.1, 0, 0), look: v(1, 0, 0), jump: i === 0, crouch: false })
  }
  expect(sim.playerReset).toBe(true)
  expect(sim.player.translation().x).toBeCloseTo(level.spawn.feet[0])
})

it('cannot jump from the launch island to the optical ledge without the plate', () => {
  const { wait } = controls(sim)
  sim.player.setTranslation(v(18.35, 2.92, 12.4), true)
  wait(0.3)
  for (let i = 0; i < 180 && !sim.playerReset; i++) {
    sim.step({ move: v(0, 0, -5.1), look: v(0, 0, -1), jump: i === 0, crouch: false })
  }
  expect(sim.playerReset).toBe(true)
  expect(sim.plateAges.get('optical-launch')).toBe(Infinity)
})

it('reverses the lift and closes the powered Apex if the gallery prism is removed', () => {
  const { wait, shoot } = controls(sim)
  sim.player.setTranslation(v(22, 5.92, 2), true)
  sim.cubes[0].body.setTranslation(v(23, 5.44, 4), true)
  sim.cubes[1].body.setTranslation(v(33.2, 12.56, 16), true)
  sim.buttons.set('STAGE', true)
  wait(0.4)
  shoot('blue', 'P_FEED')
  shoot('red', 'P_RETURN')
  wait(1)
  expect(sim.doorOpen).toBe(1)
  expect(sim.funnels.segments[0].reversed).toBe(true)
  sim.cubes[0].body.setTranslation(v(23, 5.44, 2), true)
  wait(1)
  expect(sim.buttons.get('BALLAST')).toBe(true)
  expect(sim.doorOpen).toBe(0)
  expect(sim.funnels.segments[0].reversed).toBe(false)
  expect(sim.fieldActive(level.fizzlers[0])).toBe(true)
})

it('closes the Apex before a player using their own weight can reach the lock', () => {
  const { wait, shoot, walk, tick } = controls(sim)
  sim.player.setTranslation(v(22, 5.92, 2), true)
  sim.cubes[0].body.setTranslation(v(23, 5.44, 4), true)
  sim.buttons.set('STAGE', true)
  wait(0.4)
  shoot('blue', 'P_FEED')
  shoot('red', 'P_RETURN')
  // Give the player a free trip to the Apex without bringing the second prism.
  sim.player.setTranslation(v(33.2, 13.08, 16), true)
  wait(1)
  expect(sim.doorOpen).toBe(1)
  walk(39, 15)
  for (let i = 0; i < 180; i++) tick(v(5.1, 0, 0))
  expect(sim.doorOpen).toBe(0)
  expect(sim.player.translation().x).toBeLessThan(44)
  expect(sim.complete).toBe(false)
})

it.each(['INLINE', 'TURN'])('accepts %s alone at the shutter while keeping the freight field live', (contact) => {
  sim.buttons.set('INLINE', contact === 'INLINE')
  sim.buttons.set('TURN', contact === 'TURN')
  expect(circuitPowered(level.doors[1], sim.buttons)).toBe(true)
  expect(sim.fieldActive(level.fizzlers[0])).toBe(true)
})

it('gives each Apex circuit its own indicator clear of the frame and test placard', () => {
  const exit = level.doors[0]
  expect(exit.wires.map((wire) => wire.buttonId).sort()).toEqual([...exit.requiredButtons].sort())
  const ends = exit.wires.map((wire) => v(...wire.points.at(-1)!))
  for (const [index, end] of ends.entries()) {
    expect(Math.abs(end.z - exit.center[2])).toBeGreaterThan(exit.width / 2 + 0.4)
    // The placard is 1.16 metres across on the north jamb of this east-facing lock.
    const signZ = exit.center[2] - exit.width / 2 - 1.12
    expect(Math.abs(end.z - signZ)).toBeGreaterThan(0.58 + 0.14)
    for (const other of ends.slice(index + 1)) expect(end.distanceTo(other)).toBeGreaterThan(0.9)
  }
})
