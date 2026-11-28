import R from '@dimforge/rapier3d-compat'
import { beforeAll, beforeEach, afterEach, expect, it } from 'vitest'
import { chamber13 as level } from '../src/levels/chamber13'
import { ChamberPhysics, leafPosition } from '../src/physics/chamber'
import { controls, shotCorners, v } from './advanced-input'

let sim: ChamberPhysics
beforeAll(async () => {
  await R.init()
})
beforeEach(() => {
  sim = new ChamberPhysics(level)
})
afterEach(() => sim.world.free())

it.each(shotCorners)(
  'hands the shutter to the switch bay and carries the optical circuit up to the mezzanine at (%s, %s)',
  (dx, dy) => {
    const { walk, wait, shoot, grab, release, tick } = controls(sim, [dx, dy])
    wait(0.4)
    shoot('blue', 'P_LOW')
    shoot('red', 'P_FEED')
    walk(8, 9)
    grab(0)
    const east = v(1, 0, 0)
    walk(3.28, 6, east)
    release(east)
    wait(1.3)
    expect(sim.buttons.get('R_LOW')).toBe(true)
    expect(sim.doors.get('handoff')).toBe(1)
    expect(sim.bridges.segments).toHaveLength(0)
    walk(3.28, 11)
    walk(18, 11)
    grab(1)
    walk(20.28, 13, east)
    release(east)
    wait(1.3)
    expect(sim.buttons.get('B_TRANSFER')).toBe(true)
    walk(15.8, 11)
    walk(4, 11)
    walk(5, 7.7)
    grab(0)
    walk(6, 11)
    walk(20, 11)
    expect(sim.buttons.get('R_LOW')).toBe(false)
    expect(sim.doors.get('handoff')).toBe(1)
    expect(sim.bridges.segments).toHaveLength(1)
    shoot('blue', 'P_SWITCH')
    walk(21, 16)
    shoot('red', 'P_CONTROL')
    for (let i = 0; i < 100 && sim.player.translation().y < 7; i++) tick(v(0, 0, 4), v(0, 0, 1))
    expect(sim.player.translation().y).toBeGreaterThan(7)
    walk(18.28, 5.8, east)
    release(east)
    wait(0.8)
    expect(sim.buttons.get('R_HIGH')).toBe(true)
    walk(18.3, 6.6)
    walk(21.8, 6.6)
    walk(21.8, 3.4)
    walk(32, 3.4)
    walk(36, 3.4)
    expect(sim.complete).toBe(true)
  },
)

it('blocks a subject at the closed handoff shutter before a circuit is established', () => {
  const { walk, wait, tick } = controls(sim)
  wait(0.5)
  walk(13, 11)
  for (let i = 0; i < 130; i++) tick(v(5, 0, 0))
  expect(sim.player.translation().x).toBeLessThan(15)
  expect(sim.doors.get('handoff')).toBe(0)
  expect(sim.doors.get('exit')).toBe(0)
})

it('closes the handoff when the portal feed is reclaimed before the floor contact is weighted', () => {
  const { walk, wait, shoot, grab, release } = controls(sim)
  wait(0.4)
  shoot('blue', 'P_LOW')
  shoot('red', 'P_FEED')
  walk(8, 9)
  grab(0)
  walk(3.28, 6, v(1, 0, 0))
  release(v(1, 0, 0))
  wait(1.3)
  expect(sim.doors.get('handoff')).toBe(1)
  walk(3.28, 11)
  walk(18, 11)
  shoot('blue', 'P_SWITCH')
  wait(1.4)
  expect(sim.buttons.get('R_LOW')).toBe(false)
  expect(sim.buttons.get('B_TRANSFER')).toBe(false)
  expect(sim.doors.get('handoff')).toBe(0)
  expect(sim.doors.get('exit')).toBe(0)
})

it('parks both open shutter leaves inside the two side pockets', () => {
  const shutter = level.doors.find((d) => d.id === 'handoff')!
  const pockets = level.walls.filter((w) => w.id.endsWith('-pocket'))
  for (const index of [0, 1]) {
    const center = leafPosition(shutter, index, 1)
    expect(
      pockets.some(
        (p) =>
          Math.abs(center.z - p.center[2]) + shutter.width / 4 <= p.size[2] / 2 &&
          Math.abs(center.x - p.center[0]) + 0.09 <= p.size[0] / 2 &&
          Math.abs(center.y - p.center[1]) + shutter.height / 2 <= p.size[1] / 2 + 0.001,
      ),
    ).toBe(true)
  }
})
