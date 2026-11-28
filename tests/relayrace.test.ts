import R from '@dimforge/rapier3d-compat'
import { beforeAll, beforeEach, afterEach, expect, it } from 'vitest'
import { chamber15 as level } from '../src/levels/chamber15'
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

it.each(shotCorners)('stages and completes the relay at (%s,%s)', (dx, dy) => {
  const { wait, walk, shoot, grab, release, tick, press } = controls(sim, [dx, dy])
  const east = v(1, 0, 0)
  wait(0.6)
  shoot('blue', 'P_SOURCE')
  walk(7, 17.1)
  shoot('red', 'P_CATCH')
  walk(6, 10.4)
  press('A')
  walk(7, 14)
  grab(0)
  walk(10, 14, east)
  const fired = new Set<number>()
  let launched = false
  for (let i = 0; i < 300; i++) {
    tick(launched ? v() : v(4, 0, 0), east)
    for (const origin of sim.launches) fired.add(origin.x)
    launched ||= sim.player.linvel().y > 10
    if (launched && sim.grounded) break
  }
  expect(fired.size).toBe(2)
  expect(sim.player.translation().y, JSON.stringify(sim.player.translation())).toBeGreaterThan(5.8)
  walk(31, 14, east)
  walk(31.3, 6, east)
  release(east)
  wait(0.8)
  expect(sim.buttons.get('LOAD')).toBe(true)
  walk(31.4, 9)
  expect(sim.doors.get('exit')).toBe(0)
  press('B')
  walk(32, 14)
  walk(38, 14)
  expect(sim.complete).toBe(true)
})

it('locks the registration booth during dispatch and drops an unstaged courier into coolant', () => {
  const { wait, walk, press } = controls(sim)
  wait(0.5)
  walk(6, 10.4)
  press('A')
  wait(0.8)
  expect(sim.doors.get('dispatch')).toBe(1)
  expect(sim.doors.get('register-interlock')).toBe(0)
  walk(3, 7)
  expect(sim.shoot('blue', v(0, 3.22, 3).sub(sim.eye()).normalize())).toBe(false)
  walk(7, 14)
  walk(10, 14)
  let launched = false,
    lost = false
  for (let i = 0; i < 450 && !lost; i++) {
    sim.step({ move: launched ? v() : v(4, 0, 0), look: v(1, 0, 0), jump: false })
    launched ||= !!sim.launches.length
    lost = sim.playerReset
  }
  expect(launched && lost).toBe(true)
  expect(sim.complete).toBe(false)
})
it('restores the booth and seals the dispatch gate after the first timer expires', () => {
  const { wait, walk, press } = controls(sim)
  wait(0.4)
  walk(6, 10.4)
  press('A')
  wait(43)
  expect(sim.doors.get('register-interlock')).toBe(1)
  expect(sim.doors.get('dispatch')).toBe(0)
  expect(sim.doors.get('exit')).toBe(0)
})

it('requires the far acknowledgement to remain live even with dispatch and ballast still powered', () => {
  const { wait, walk, press } = controls(sim)
  wait(0.4)
  walk(6, 10.4)
  press('A')
  sim.cube.setTranslation(v(33, 5.55, 6), true)
  sim.player.setTranslation(v(31.4, 5.91, 9), true)
  wait(0.6)
  press('B')
  wait(0.8)
  expect(sim.doors.get('exit')).toBe(1)
  wait(18)
  expect(sim.buttons.get('LOAD')).toBe(true)
  expect(sim.doors.get('dispatch')).toBe(1)
  expect(sim.doors.get('exit')).toBe(0)
})
