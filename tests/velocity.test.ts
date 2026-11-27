import R from '@dimforge/rapier3d-compat'
import { beforeAll, beforeEach, afterEach, expect, it } from 'vitest'
import { chamber07 as level } from '../src/levels/chamber07'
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

it('catches the launched cube, opens the pit and inverts a deep fall into the timed sky lock', () => {
  const { tick, wait, walk, shoot, grab, release } = controls(sim)
  wait(2)
  shoot('blue', 'P_HIGH_BRIDGE')
  shoot('red', 'P_CATCH_MID')
  walk(1.6, 13.5)
  walk(1.6, 6.6)
  grab(0)
  walk(4, 6.56)
  release()
  wait(2.6)
  expect(sim.cube.translation().y, JSON.stringify(sim.cube.translation())).toBeCloseTo(6.54 + 0.06 + 0.425, 1)
  walk(1.6, 6.6)
  walk(1.6, 10)
  tick(v(0, 0, 3.5), v(0, 0, 1), true)
  walk(1.6, 12)
  for (let i = 0; i < 100 && sim.player.translation().x < 6; i++) tick(v(-4, 0, 0))
  expect(sim.player.translation().y).toBeGreaterThan(7)
  walk(13, 10.6)
  grab(0)
  walk(13, 6)
  walk(10.5, 7.45, v(0, 0, -1))
  release(v(0, 0, -1))
  wait(1)
  expect(sim.buttons.get('B_PIT'), JSON.stringify(sim.cube.translation())).toBe(true)
  expect(sim.doors.get('pit-shutter')).toBe(1)
  walk(12.7, 4.1)
  shoot('blue', 'P_PIT_FLOOR')
  shoot('red', 'P_RAMP_LAUNCH')
  walk(13.8, 4.5)
  expect(sim.interact(v(15, 7.35, 4.6).sub(sim.eye()).normalize())).toBe('PED_SKY')
  walk(12.7, 4.4)
  let warped = false,
    landed = false
  for (let i = 0; i < 500; i++) {
    // Crouch-walk off the rim. The pit controls the trajectory until the floor portal.
    if (tick(warped ? v() : v(0, 0, -4.6), v(0, 0, -1), false, !warped)) {
      warped = true
      const velocity = sim.player.linvel()
      expect(Math.hypot(velocity.x, velocity.y, velocity.z)).toBeGreaterThan(20)
      expect(velocity.x).toBeGreaterThan(12)
      expect(velocity.y).toBeGreaterThan(12)
    }
    if (warped && sim.grounded) {
      landed = true
      break
    }
  }
  expect(warped && landed, JSON.stringify(sim.player.translation())).toBe(true)
  expect(sim.player.translation().y).toBeGreaterThan(13.3)
  expect(sim.pedestalTimers.get('PED_SKY')).toBeGreaterThan(3)
  walk(28, 10.5)
  expect(sim.complete).toBe(true)
  expect(sim.pedestalTimers.get('PED_SKY')).toBeGreaterThan(0)
})
it('drops an unbridged launch into coolant', () => {
  sim.cube.setTranslation(v(4, 3.08, 8.25), true)
  const { tick } = controls(sim)
  let launched = false,
    splash = false
  for (let i = 0; i < 400; i++) {
    tick()
    launched ||= !!sim.launches.length
    splash ||= !!sim.splashes.length
  }
  expect(launched && splash).toBe(true)
})
it('blocks the deep drop with the pit shutter and seals the sky lock when time expires', () => {
  const { wait, tick } = controls(sim)
  sim.player.setTranslation(v(12.7, 7.5, 2.3), true)
  wait(1)
  expect(sim.player.translation().y).toBeGreaterThan(7.3)
  expect(sim.doors.get('pit-shutter')).toBe(0)
  sim.player.setTranslation(v(14, 7.4, 4.65), true)
  wait(0.2)
  expect(sim.interact(v(15, 7.35, 4.6).sub(sim.eye()).normalize())).toBe('PED_SKY')
  wait(1)
  expect(sim.doors.get('exit')).toBe(1)
  wait(8)
  sim.player.setTranslation(v(24, 13.4, 10.5), true)
  for (let i = 0; i < 150; i++) tick(v(5, 0, 0))
  expect(sim.complete).toBe(false)
  expect(sim.player.translation().x).toBeLessThan(26)
})

it('keeps even a registered player launch below the sky runway while the shaft is sealed', () => {
  sim.player.setTranslation(v(4, 3.52, 8.25), true)
  let peak = 0,
    launched = false
  for (let i = 0; i < 320; i++) {
    sim.step({ move: v(5.1, 0, 0), look: v(1, 0, 0), jump: false })
    peak = Math.max(peak, sim.player.translation().y - 0.9)
    launched ||= !!sim.launches.length
    if (sim.playerReset) break
  }
  expect(launched).toBe(true)
  expect(peak).toBeLessThan(12.5)
  expect(sim.doors.get('pit-shutter')).toBe(0)
  expect(sim.complete).toBe(false)
})
