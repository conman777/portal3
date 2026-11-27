import R from '@dimforge/rapier3d-compat'
import { beforeAll, beforeEach, afterEach, expect, it } from 'vitest'
import { transfer } from '../src/portal/math'
import { chamber10 as level } from '../src/levels/chamber10'
import { ChamberPhysics, SPRINT_SPEED } from '../src/physics/chamber'
import { controls, v } from './advanced-input'

let sim: ChamberPhysics
beforeAll(async () => {
  await R.init()
})
beforeEach(() => {
  sim = new ChamberPhysics(level)
})
afterEach(() => sim.world.free())

it('blocks the aligned prism, crosses, and retrieves the ballast through the inspection slit', () => {
  const { walk, wait, grab, shoot, release } = controls(sim)
  const east = v(1, 0, 0)
  wait(0.5)
  expect(sim.bridges.segments.length).toBe(1)
  walk(1.8, 5.5)
  grab(0)
  walk(1.28, 1.4, east)
  release(east)
  wait(1)
  expect(sim.buttons.get('R_BRIDGE')).toBe(true)
  expect(sim.doorOpen).toBe(1)
  expect(sim.bridges.segments.length).toBe(0)
  walk(1.3, 5)
  walk(5.3, 5.5)
  grab(1)
  walk(5, 3.12, v(0, 0, -1))
  release(v(0, 0, -1))
  wait(1)
  expect(sim.buttons.get('R_BRIDGE')).toBe(false)
  expect(sim.buttons.get('R_EXIT')).toBe(false)
  expect(sim.doorOpen).toBe(0)
  expect(sim.bridges.segments.length).toBe(1)
  walk(6.15, 3)
  shoot('blue', 'P_WEST_PULL')
  shoot('red', 'P_EAST_PULL')
  walk(6.15, 7)
  walk(19, 7)
  walk(22.9, 5)
  wait(0.2)
  const target = v().copy(sim.cubes[1].body.translation()).applyMatrix4(transfer(sim.gates.blue!, sim.gates.red!))
  const look = target.sub(sim.eye()).normalize()
  sim.interact(look)
  expect(sim.heldCube?.spec.id).toBe('ballast')
  walk(21, 5, look)
  wait(1, look)
  expect(sim.cubes[1].body.translation().x).toBeGreaterThan(17)
  expect(sim.doors.get('exit')).toBe(1)
  expect(sim.bridges.segments.length).toBe(0)
  sim.interact(look)
  walk(22, 9)
  walk(26, 9)
  expect(sim.complete).toBe(true)
})

it('keeps the exit sealed on a bridge-only crossing and blocks crouched access to the west portal', () => {
  const { walk, shoot, tick, wait } = controls(sim)
  wait(0.4)
  walk(6, 3)
  shoot('blue', 'P_WEST_PULL')
  shoot('red', 'P_EAST_PULL')
  walk(5, 1.3)
  for (let i = 0; i < 180; i++) tick(v(0, 0, -4), v(0, 0, -1), false, true)
  expect(sim.player.translation().x).toBeLessThan(7)
  walk(6, 7)
  walk(20, 7)
  walk(22, 9)
  for (let i = 0; i < 150; i++) tick(v(4, 0, 0))
  expect(sim.complete).toBe(false)
  expect(sim.player.translation().x).toBeLessThan(24)
})

it('counts the distance on both sides of a linked portal when reaching', () => {
  const { walk, shoot, wait } = controls(sim)
  wait(0.4)
  walk(6.15, 3)
  shoot('blue', 'P_WEST_PULL')
  shoot('red', 'P_EAST_PULL')
  walk(6.15, 7)
  walk(20, 7)
  walk(22.7, 5)
  const center = v(5, 2.93, 2.4)
  sim.cubes[1].body.setTranslation(center, true)
  wait(0.1)
  const aim = center.applyMatrix4(transfer(sim.gates.blue!, sim.gates.red!)).sub(sim.eye()).normalize()
  sim.interact(aim)
  expect(sim.held).toBe(false)
})

it('leaves the cube alone when the west slit is occluded on the far side of the grab ray', () => {
  const { walk, shoot, wait } = controls(sim)
  wait(0.4)
  walk(6.15, 3)
  shoot('blue', 'P_WEST_PULL')
  shoot('red', 'P_EAST_PULL')
  walk(6.15, 7)
  walk(20, 7)
  walk(23.2, 5)
  // The upper guard intersects this ray before the floating cube.
  const center = v(5, 4.16, 1.25)
  sim.cubes[1].body.setGravityScale(0, true)
  sim.cubes[1].body.setTranslation(center, true)
  wait(0.1)
  const aim = center.applyMatrix4(transfer(sim.gates.blue!, sim.gates.red!)).sub(sim.eye()).normalize()
  sim.interact(aim)
  expect(sim.held).toBe(false)
})

it('returns a sprinting subject to the west deck after a jump across the unsupported span', () => {
  const { walk, wait } = controls(sim)
  wait(0.4)
  walk(3, 11)
  const move = v(SPRINT_SPEED, 0, 0)
  let jumped = false
  let furthest = 0
  for (let i = 0; i < 360; i++) {
    const x = sim.player.translation().x
    const jump: boolean = !jumped && x >= 6.95
    jumped ||= jump
    sim.step({ move, look: v(1, 0, 0), jump })
    furthest = Math.max(furthest, x)
    if (sim.playerReset) break
  }
  expect(jumped).toBe(true)
  expect(furthest).toBeGreaterThan(8)
  expect(furthest).toBeLessThan(17)
  expect(sim.playerReset).toBe(true)
  expect(sim.player.translation().x).toBeCloseTo(level.spawn.feet[0])
})
