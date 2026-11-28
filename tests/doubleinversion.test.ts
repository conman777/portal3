import R from '@dimforge/rapier3d-compat'
import { beforeAll, beforeEach, afterEach, expect, it } from 'vitest'
import { chamber17 as level } from '../src/levels/chamber17'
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

it.each(shotCorners)('transfers between wells and lands on the timed catch at (%s,%s)', (dx, dy) => {
  const { walk, wait, tick, shoot, grab, release, press } = controls(sim, [dx, dy])
  wait(0.6)
  grab(0)
  let launched = false
  for (let i = 0; i < 300; i++) {
    tick(launched ? v() : v(0, 0, -4), v(1, 0, 0))
    launched ||= !!sim.launches.length
    if (launched && sim.grounded) break
  }
  expect(sim.player.translation().y, JSON.stringify(sim.player.translation())).toBeGreaterThan(8.8)
  walk(2.8, 3.8, v(1, 0, 0))
  release(v(1, 0, 0))
  wait(0.6)
  expect(sim.buttons.get('SHAFT')).toBe(true)
  walk(2.8, 5.55)
  walk(7.2, 5.55)
  walk(7.2, 4.4)
  press('SKY')
  walk(7, 5.85)
  shoot('blue', 'P_A')
  walk(9.55, 5.25)
  shoot('red', 'P_TRANSFER')
  walk(7, 5.85)
  let first = false
  for (let i = 0; i < 200 && !first; i++) first = !!tick(v(0, 0, 3), v(0, 0, 1), false, true)
  expect(first).toBe(true)
  const shallowSpeed = v().copy(sim.player.linvel()).length()
  for (let i = 0; i < 160 && sim.player.translation().x < 19.7; i++) tick()
  shoot('blue', 'P_B')
  shoot('red', 'P_SKY')
  let second = false
  for (let i = 0; i < 300; i++) {
    second ||= !!tick()
    if (second) break
  }
  expect(second, JSON.stringify(sim.player.translation())).toBe(true)
  expect(v().copy(sim.player.linvel()).length()).toBeGreaterThan(shallowSpeed + 5)
  for (let i = 0; i < 250 && !sim.grounded; i++) tick()
  expect(sim.player.translation().y, JSON.stringify(sim.player.translation())).toBeGreaterThan(14.6)
  walk(33, 12.5)
  walk(33, 8)
  walk(40, 8)
  expect(sim.complete).toBe(true)
})

it('lands an unweighted subject on the closed deep seal', () => {
  const { wait } = controls(sim)
  sim.player.setTranslation(v(20.5, 10.5, 8), true)
  wait(1)
  expect(sim.doors.get('deep-seal')).toBe(0)
  expect(sim.player.translation().y).toBeGreaterThan(8.5)
  expect(sim.bridges.segments.length).toBe(0)
})
it('cannot reach the skybridge with the shallow fall even when aimed directly at the sky ramp', () => {
  const { wait, shoot } = controls(sim)
  wait(0.4)
  // Give the attempted shortcut an unobstructed shot at each end and extra height above the rim.
  sim.player.setTranslation(v(7, 10, 6), true)
  shoot('blue', 'P_A')
  sim.player.setTranslation(v(25, 11, 12.5), true)
  shoot('red', 'P_SKY')
  sim.player.setTranslation(v(7, 10.75, 8), true)
  sim.player.setLinvel(v(0, 0, 0), true)
  let warped = false,
    peak = 0
  for (let i = 0; i < 500; i++) {
    const warp = sim.step({ move: v(), look: v(1, 0, 0), jump: false })
    warped ||= !!warp
    if (warped) peak = Math.max(peak, sim.player.translation().y - 0.9)
    if (sim.playerReset) break
  }
  expect(warped).toBe(true)
  expect(peak).toBeLessThan(13.8)
  expect(sim.complete).toBe(false)
})

it('withdraws the catch when its timer expires even with the ballast contact maintained', () => {
  const { wait, press } = controls(sim)
  sim.cube.setTranslation(v(4.5, 8.46, 3.8), true)
  sim.player.setTranslation(v(7.2, 8.91, 4), true)
  wait(0.6)
  press('SKY')
  wait(0.8)
  expect(sim.bridges.segments.length).toBe(1)
  expect(sim.doors.get('exit')).toBe(1)
  wait(56)
  expect(sim.doors.get('deep-seal')).toBe(1)
  expect(sim.bridges.segments.length).toBe(0)
  expect(sim.doors.get('exit')).toBe(0)
})

it('fits the upper chamberlock and its lintel inside the sky hall', () => {
  const door = level.doors.find((d) => d.kind === 'chamberlock')!
  const lintel = level.walls.find((w) => w.id === 'lintel')!
  expect(lintel.size[1]).toBeGreaterThan(0)
  expect(lintel.center[1] - lintel.size[1] / 2).toBeCloseTo(door.center[1] + door.height)
  expect(lintel.center[1] + lintel.size[1] / 2).toBeCloseTo(level.room.max[1])
})
