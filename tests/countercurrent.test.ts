import R from '@dimforge/rapier3d-compat'
import { beforeAll, beforeEach, afterEach, expect, it } from 'vitest'
import { chamber14 as level } from '../src/levels/chamber14'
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

it.each(shotCorners)(
  'retrieves ballast against the current, brakes it over the island, and ascends at (%s, %s)',
  (dx, dy) => {
    const { walk, wait, shoot, grab, release, tick } = controls(sim, [dx, dy])
    const press = (i: number) => {
      const p = level.pedestals![i]
      expect(
        sim.interact(
          v(...p.center)
            .add(v(0, 0.8, 0))
            .sub(sim.eye())
            .normalize(),
        ),
      ).toBe(p.id)
    }
    wait(0.4)
    shoot('blue', 'P_INTAKE')
    shoot('red', 'P_STORE')
    walk(5, 7.4)
    press(0)
    wait(4.2)
    expect(sim.cubes[0].body.translation().x).toBeLessThan(8)
    walk(6.5, 5.7)
    grab(0)
    walk(7, 8.4)
    shoot('blue', 'P_BRAKE_SOURCE')
    shoot('red', 'P_BRAKE')
    walk(7, 10, v(1, 0, 0))
    release(v(1, 0, 0))
    walk(8, 13.2)
    press(1)
    wait(0.05)
    expect(sim.funnels.segments.some((s) => s.emitter.id === 'dispatch')).toBe(true)
    wait(5)
    expect(sim.cubes[0].body.translation().x).toBeCloseTo(17.51, 0)
    wait(3)
    expect(sim.buttons.get('B_DOCK')).toBe(true)
    shoot('blue', 'P_INTAKE')
    walk(4, 13.2)
    shoot('red', 'P_ASCENT')
    walk(5, 7.4)
    press(0)
    walk(1.3, 6.3)
    for (let i = 0; i < 100 && sim.player.translation().z > 4.2 && sim.player.translation().y < 9; i++)
      tick(v(0, 0, -4))
    for (let i = 0; i < 100 && sim.player.translation().y < 9; i++) tick(v(-4, 0, 0))
    expect(sim.player.translation().y).toBeGreaterThan(9)
    // Disconnect the ascent tube after the player emerges onto the lock deck.
    sim.gates.blue = null
    sim.gates.red = null
    walk(32, 11.5)
    walk(38, 11.5)
    expect(sim.complete).toBe(true)
  },
)

it('keeps the stored ballast in the east shaft until the intake reverses', () => {
  const { wait, shoot } = controls(sim)
  wait(0.4)
  shoot('blue', 'P_INTAKE')
  shoot('red', 'P_STORE')
  wait(4)
  expect(sim.cubes[0].body.translation().x).toBeGreaterThan(30)
  expect(sim.funnels.segments.every((s) => s.emitter.id === 'recovery')).toBe(true)
  expect(sim.doors.get('exit')).toBe(0)
})

it('sends an unbraked load past the island and leaves the lock sealed', () => {
  const { wait } = controls(sim)
  wait(0.4)
  // Isolate the delivery stage with ballast already at the dispatch inlet.
  sim.cubes[0].body.setTranslation(v(7, 4.65, 10), true)
  sim.buttons.set('B_SEND', true)
  wait(6)
  expect(sim.cubes[0].body.translation().x).toBeGreaterThan(20)
  sim.buttons.set('B_SEND', false)
  wait(2)
  expect(sim.buttons.get('B_DOCK')).toBe(false)
  expect(sim.doors.get('exit')).toBe(0)
})

it('stops a crouching subject in the east storage pocket, outside reach of the ballast', () => {
  const { walk, wait, shoot, tick } = controls(sim)
  wait(0.4)
  shoot('blue', 'P_INTAKE')
  shoot('red', 'P_STORE')
  walk(1.3, 6.3)
  let crossed = false
  for (let i = 0; i < 240; i++) {
    if (sim.player.translation().x > 30) crossed = true
    const move = crossed || sim.player.translation().z <= 4.2 ? v(-5, 0, 0) : v(0, 0, -4)
    tick(move, v(-1, 0, 0), false, crossed)
  }
  expect(crossed).toBe(true)
  expect(sim.player.translation().x).toBeGreaterThan(35.2)
  sim.interact(v().copy(sim.cubes[0].body.translation()).sub(sim.eye()).normalize())
  expect(sim.held).toBe(false)
  expect(sim.buttons.get('B_DOCK')).toBe(false)
})
