import R from '@dimforge/rapier3d-compat'
import { beforeAll, beforeEach, afterEach, expect, it } from 'vitest'
import { chamber09 as level } from '../src/levels/chamber09'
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

it.each([
  [-0.35, -0.35],
  [-0.35, 0.35],
  [0.35, -0.35],
  [0.35, 0.35],
])('completes both circuits with blue and orange shots offset by %s m and %s m', (blueOffset, orangeOffset) => {
  const { walk, grab, wait, release } = controls(sim)
  const north = v(0, 0, -1)
  const shot = (color: 'blue' | 'red', id: string) => {
    const panel = level.panels.find((p) => p.id === id)!
    const offset = color === 'blue' ? blueOffset : orangeOffset
    const aim = v(...panel.origin)
      .addScaledVector(v(...panel.right), offset)
      .addScaledVector(v(...panel.up), -offset)
    expect(sim.shoot(color, aim.sub(sim.eye()).normalize()), id).toBe(true)
  }
  expect(sim.doors.get('security')).toBe(1)
  expect(sim.doors.get('prism-vault')).toBe(1)
  wait(0.4)
  walk(8, 3.2)
  walk(13.3, 3.2)
  walk(13.3, 7)
  walk(19, 7)
  walk(22.5, 5)
  walk(22.5, 2.8)
  grab(1)
  walk(22.5, 6)
  walk(19, 9.49, north)
  release(north)
  wait(0.8)
  walk(14.6, 9.6)
  walk(13.3, 7)
  walk(13.3, 3.2)
  walk(8, 3.2)
  shot('blue', 'P_BRIDGE_SRC')
  shot('red', 'P_SHELF_A')
  walk(5, 4.6)
  grab(0)
  walk(3.5, 6.28)
  release()
  wait(0.7)
  expect(sim.bridges.segments.length).toBe(2)
  expect(sim.cubes[0].body.translation().y).toBeGreaterThan(1)
  expect(sim.buttons.get('B_A')).toBe(false)
  walk(8, 3.2)
  walk(13.35, 3.2)
  wait(1)
  expect(sim.gates).toEqual({ blue: null, red: null })
  expect(sim.buttons.get('B_A')).toBe(true)
  expect(sim.doors.get('security')).toBe(0)
  expect(sim.doors.get('prism-vault')).toBe(0)
  expect(sim.doorOpen).toBe(0)
  walk(13.35, 7.3)
  walk(20.1, 6)
  shot('blue', 'P_B_LASER_SRC')
  shot('red', 'P_B_LOW')
  wait(1)
  expect(sim.buttons.get('R_B')).toBe(true)
  expect(sim.doorOpen).toBe(1)
  walk(18.4, 0.8)
  walk(16.4, 0.8)
  walk(16.4, 11.9)
  walk(26, 12)
  expect(sim.complete).toBe(true)
})

it('seals the unstaged prism behind the vault leaves on an early drop', () => {
  const { walk, wait, grab, release, tick } = controls(sim)
  wait(0.5)
  walk(5, 4.6)
  grab(0)
  walk(3.5, 6.28)
  release()
  wait(0.8)
  expect(sim.buttons.get('B_A')).toBe(true)
  walk(9.5, 3.2)
  for (let i = 0; i < 160; i++) tick(v(4, 0, 0))
  expect(sim.player.translation().x).toBeLessThan(11.6)
  expect(sim.cubes[1].body.translation().z).toBeLessThan(3.2)
  expect(sim.doors.get('prism-vault')).toBe(0)
  expect(sim.doorOpen).toBe(0)
})

it('emancipates the vault prism when the subject tries to carry it back to the button', () => {
  const { walk, wait, grab } = controls(sim)
  wait(0.4)
  walk(8, 3.2)
  walk(13.3, 3.2)
  walk(13.3, 7)
  walk(19, 7)
  walk(22.5, 5)
  walk(22.5, 2.8)
  grab(1)
  walk(22.5, 6)
  walk(19, 7)
  walk(13.3, 7)
  walk(13.3, 3.2)
  walk(10, 3.2, v(-1, 0, 0))
  wait(0.7)
  expect(sim.held).toBe(false)
  expect(sim.cubes[1].body.translation().x).toBeCloseTo(22.5, 1)
  expect(sim.buttons.get('B_A')).toBe(false)
})

it('locks the prism in its alcove if the subject makes the dead drop on the first visit', () => {
  const { walk, wait, shoot, grab, release, tick } = controls(sim)
  wait(0.4)
  walk(8, 3.2)
  shoot('blue', 'P_BRIDGE_SRC')
  shoot('red', 'P_SHELF_A')
  walk(5, 4.6)
  grab(0)
  walk(3.5, 6.28)
  release()
  wait(0.6)
  walk(8, 3.2)
  walk(13.3, 3.2)
  wait(0.7)
  walk(13.3, 7)
  walk(19, 7)
  walk(22.5, 5)
  for (let i = 0; i < 120; i++) tick(v(0, 0, -4))
  sim.interact(v().copy(sim.cubes[1].body.translation()).sub(sim.eye()).normalize())
  expect(sim.player.translation().z).toBeGreaterThan(3.35)
  expect(sim.held).toBe(false)
  expect(sim.buttons.get('B_A')).toBe(true)
  expect(sim.doorOpen).toBe(0)
})

it('initializes inverted leaves from a preloaded button before the first player input', () => {
  const loaded = new ChamberPhysics({
    ...level,
    cubes: [{ ...level.cubes[0], initial: [3.5, 0.534, 8] }, level.cubes[1]],
  })
  try {
    expect(loaded.buttons.get('B_A')).toBe(true)
    expect(loaded.doors.get('security')).toBe(0)
    expect(loaded.doors.get('prism-vault')).toBe(0)
  } finally {
    loaded.world.free()
  }
})
