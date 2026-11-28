import { transfer } from '../src/portal/math'
import R from '@dimforge/rapier3d-compat'
import { beforeAll, beforeEach, afterEach, expect, it } from 'vitest'
import { chamber12 as level } from '../src/levels/chamber12'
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
  'commissions the two relays, ferries the second prism, and crosses the inspection bridge at (%s, %s)',
  (dx, dy) => {
    const { walk, wait, grab, release, shoot } = controls(sim, [dx, dy])
    wait(0.4)
    expect(sim.level.fizzlers.every((f) => sim.fieldActive(f))).toBe(true)
    walk(3, 7.7)

    grab(0)
    const east = v(1, 0, 0)
    walk(3.28, 5, east)
    release(east)
    wait(0.6)
    expect(sim.buttons.get('R_ENTRY')).toBe(true)
    expect(sim.fieldActive(level.fizzlers[0])).toBe(false)
    expect(sim.fieldActive(level.fizzlers[1])).toBe(true)
    walk(3.3, 10.8)
    walk(5, 12)
    shoot('blue', 'P_VAULT')
    shoot('red', 'P_PICKUP')
    walk(7.5, 15.45)
    const pickupTarget = v()
      .copy(sim.cubes[1].body.translation())
      .applyMatrix4(transfer(sim.gates.blue!, sim.gates.red!))
    const aim = pickupTarget.sub(sim.eye()).normalize()
    sim.interact(aim)
    expect(sim.heldCube?.spec.id).toBe('relay-prism')
    walk(7.5, 12.5, aim)
    // Clear both portals after retrieval, as with the in-game X control.
    sim.gates.blue = null
    sim.gates.red = null
    walk(7.5, 10.8, east)
    walk(16.32, 10.8, east)
    const wing = v(1, 0, -0.22).normalize()
    walk(16.32, 5.37, wing)
    release(wing)
    walk(16, 7)
    wait(0.7)
    expect(sim.buttons.get('R_LOCK')).toBe(true)
    expect(sim.fieldActive(level.fizzlers[1])).toBe(false)
    walk(16, 9.65)
    walk(32, 9.65)
    walk(32, 12)
    walk(36, 12)
    expect(sim.complete).toBe(true)
  },
)

it('emancipates a carried prism at the unpowered entry even with a portal placed', () => {
  const { walk, wait, grab, shoot } = controls(sim)
  wait(0.4)
  shoot('blue', 'P_PICKUP')
  walk(3, 7.7)
  grab(0)
  walk(6.5, 11, v(1, 0, 0))
  walk(12, 11, v(1, 0, 0))
  wait(0.5)
  expect(sim.held).toBe(false)
  expect(sim.cubes[0].body.translation().x).toBeCloseTo(3, 1)
  expect(sim.gates.blue).toBeNull()
  expect(sim.doors.get('exit')).toBe(0)
})

it.each([
  [false, false, true],
  [true, false, true],
  [false, true, true],
  [true, true, false],
])('requires both physical relay contacts at the east field (%s, %s)', (entry, wing, active) => {
  sim.buttons.set('R_ENTRY', entry)
  sim.buttons.set('R_WING', wing)
  expect(sim.fieldActive(level.fizzlers[1])).toBe(active)
})

it('keeps the spare prism behind the pickup glazing until both portals are registered', () => {
  const { walk, wait } = controls(sim)
  wait(0.4)
  walk(4, 12)
  const look = v().copy(sim.cubes[1].body.translation()).sub(sim.eye()).normalize()
  sim.interact(look)
  expect(sim.held).toBe(false)
  expect(sim.cubes[1].body.translation().x).toBeLessThan(2.58)
})

it('places the wing relay outside every straight beam joining the entry relay and exit socket', () => {
  const [entry, wing] = level.relays!
  const socket = level.receptacles![0]
  // The convex hull of the two end disks lies inside this strip in plan view.
  const axis = v(socket.center[0] - entry.center[0], 0, socket.center[2] - entry.center[2]).normalize()
  const offset = v(wing.center[0] - entry.center[0], 0, wing.center[2] - entry.center[2])
  const distance = Math.abs(offset.x * axis.z - offset.z * axis.x)
  expect(distance).toBeGreaterThan(Math.max(entry.radius, socket.radius) + wing.radius)
})
