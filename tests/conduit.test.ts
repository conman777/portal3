import { beforeAll, beforeEach, afterEach, expect, it } from 'vitest'
import R from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { chamber02 as level } from '../src/levels/chamber02'
import { ChamberPhysics, STEP } from '../src/physics/chamber'
import type { ColorKey } from '../src/portal/math'

const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
let sim: ChamberPhysics
beforeAll(async () => {
  await R.init()
})
beforeEach(() => {
  sim = new ChamberPhysics(level)
})
afterEach(() => sim.world.free())
function advance(seconds: number, move = v(), look = v(1, 0, 0)) {
  for (let i = 0; i < seconds / STEP; i++) sim.step({ move, look, jump: false })
}
function approach(x: number, z: number, look = v(1, 0, 0), speed = 3.65) {
  for (let i = 0; i < 720; i++) {
    const p = sim.player.translation(),
      delta = v(x - p.x, 0, z - p.z)
    if (delta.length() < 0.05) return
    sim.step({ move: delta.normalize().multiplyScalar(speed), look, jump: false })
  }
  throw Error('Cannot reach ' + [x, z] + ' from ' + JSON.stringify(sim.player.translation()))
}
function shot(key: ColorKey, id: string, x: number, y: number, z: number) {
  expect(
    sim.shoot(key, v(x, y, z).sub(sim.eye()).normalize()),
    'shot ' + id + ' from ' + sim.eye().toArray() + ' hit ' + sim.shotPoint.toArray(),
  ).toBe(true)
  expect(sim.gates[key]?.panel.id).toBe(id)
}
function spurHop() {
  approach(3.1, 9.6)
  approach(13.8, 9.6)
  approach(13.8, 10.0)
  advance(0.35)
  shot('blue', 'P_SPUR', 13.6, 6.1, 12)
  sim.step({ jump: true, look: v(0, 0, -1), move: v() })
  advance(0.3)
  shot('red', 'P_NW', 0, 10.45, 0.88)
  advance(0.6)
  approach(13.6, 10.6)
  advance(0.6, v(0, 0, 3.65), v(0, 0, 1))
  expect(sim.player.translation().x).toBeLessThan(3)
  expect(sim.player.translation().y).toBeGreaterThan(8.9)
}
function grab(index: number) {
  const target = v().copy(sim.cubes[index].body.translation()).sub(sim.eye()).normalize()
  sim.toggleHold(target)
  expect(sim.heldCube?.spec.id).toBe(level.cubes[index].id)
}
it('solves the five stages through input, portal placement and weighted circuits', () => {
  spurHop()
  approach(1.2, 2.6)
  grab(0)
  approach(5.75, 2.9)
  approach(5.75, 3.55, v(0, 0, 1))
  sim.step({ move: v(0, 0, 3.65), look: v(0, 0, 1), jump: true })
  approach(5.75, 5.55, v(0, 0, 1))
  advance(0.75)
  approach(5.9, 4.8, v(0, 0, -1))
  approach(3.6, 5.1, v(0, 0, -1))
  approach(3.6, 3.96, v(0, 0, -1))
  advance(0.5, v(), v(0, 0, -1))
  sim.toggleHold(v(0, 0, -1))
  advance(1)
  expect(sim.buttons.get('btn-a')).toBe(true)
  expect(sim.doors.get('pit-shutter')).toBe(1)
  spurHop()
  approach(6.29, 3.1)
  advance(0.35)
  shot('blue', 'P_PIT', 9.43, 0, 3.1)
  shot('red', 'P_RAMP', 5, 6.2, 7.7)
  approach(6.3, 3.1)
  advance(0.4)
  advance(2.8, v(3.65, 0, 0))
  expect(sim.player.translation().x).toBeGreaterThanOrEqual(15.2)
  expect(sim.player.translation().y - 0.9).toBeGreaterThan(9.19)
  approach(21.45, 5.0)
  approach(21.42, 2.75)
  shot('red', 'P_EAST', 19, 10.3, 0)
  approach(21.45, 5.1)
  approach(16.1, 10.6)
  shot('blue', 'P_SPUR', 12.6, 6.1, 12)
  approach(21.45, 5.0)
  approach(21.45, 2.8)
  approach(19, 1.1)
  advance(0.53, v(0, 0, -3.65))
  expect(sim.player.translation().x).toBeLessThan(14.8)
  grab(1)
  advance(0.3, v(), v(0, 0, 1))
  advance(0.85, v(0, 0, 3.65), v(0, 0, 1))
  expect(sim.player.translation().x).toBeGreaterThan(15)
  approach(21.42, 2.0)
  approach(21.42, 5.5, v(0, 0, 1))
  approach(20.23, 6, v(-1, 0, 0))
  advance(0.5, v(), v(-1, 0, 0))
  sim.toggleHold(v(-1, 0, 0))
  advance(1)
  expect([...sim.buttons.values()]).toEqual([true, true])
  expect(sim.doors.get('exit')).toBe(1)
  approach(24, 6)
  expect(sim.complete).toBe(true)
})
function setupAt(x: number, feet: number, z: number) {
  sim.player.setTranslation(v(x, feet + 0.9, z), true)
  sim.player.setLinvel(v(), true)
}
it('occludes the sanctuary panel from all three decks and the gallery panel from the west', () => {
  function sample(x: number, y: number, z: number, id: string) {
    setupAt(x, y, z)
    const panel = level.panels.find((p) => p.id === id)!
    for (const dx of [-0.99, 0, 0.99])
      for (const dy of [-0.99, 0, 0.99]) {
        const target = v(...panel.origin)
          .addScaledVector(v(...panel.right), dx * panel.halfWidth)
          .addScaledVector(v(...panel.up), dy * panel.halfHeight)
        const at = sim.eye(),
          look = target.clone().sub(at).normalize()
        const hit = sim.world.castRay(
          new R.Ray(at, look),
          at.distanceTo(target) + 0.1,
          true,
          undefined,
          undefined,
          sim.player.collider(0),
        )
        expect(hit?.timeOfImpact, [id, x, y, z, dx, dy].join(',')).toBeLessThan(at.distanceTo(target) - 0.01)
      }
  }
  for (const x of [0.33, 2, 4.5, 6.4])
    for (const z of [0.33, 2, 4, 4.6, 5.7, 7.5, 9.5, 11.65]) {
      sample(x, 5, z, 'P_NW')
      if (z > 4.55) sample(x, 6.05, z, 'P_NW')
      sample(x, 5, z, 'P_EAST')
      if (z < 4.2) sample(x, 8.2, z, 'P_EAST')
    }
  for (const x of [8.9, 11.2, 14.4]) for (const z of [9.4, 10.5, 11.6]) sample(x, 5, z, 'P_EAST')
})
it('rescues a player from the chasm using both recovery panels', () => {
  // Start beneath the closed shutter and walk out through its service passage.
  setupAt(8.8, 0, 3.1)
  approach(8.8, 5.65)
  approach(14.45, 5.65)
  approach(14.45, 1.3)
  shot('red', 'P_W_RESCUE', 4.43, 7.76, 12)
  approach(13.7, 5.8)
  shot('blue', 'P_LOW', 6.5, 1.1, 5.75)
  approach(8.4, 5.75)
  advance(1.0, v(-3.65, 0, 0))
  expect(sim.player.translation().y).toBeGreaterThan(5.8)
  expect(sim.player.translation().x).toBeLessThan(6.4)
})
it('dissolves a carried cube at the field and erases both portals on passage', () => {
  setupAt(11.1, 5, 10.5)
  advance(0.15)
  grab(1)
  shot('red', 'P_SPUR', 14.35, 6.5, 12)
  shot('blue', 'P_SPUR', 11.25, 6.5, 12)
  expect(sim.shoot('blue', v(-1, 0, 0))).toBe(false)
  expect(sim.shotPoint.x).toBeCloseTo(8.55, 1)
  advance(1.6, v(-3.65, 0, 0), v(-1, 0, 0))
  expect(sim.held).toBe(false)
  expect(sim.gates).toEqual({ blue: null, red: null })
  expect(
    v()
      .copy(sim.cubes[1].body.translation())
      .distanceTo(v(...level.cubes[1].spawn)),
  ).toBeLessThan(0.08)
})
it('closes before a player can sprint from button B through the unlocked door', () => {
  sim.cubes[0].body.setTranslation(v(3.6, 5.6, 2.2), true)
  setupAt(18.5, 9.32, 6)
  advance(1.25)
  expect(sim.doors.get('exit')).toBe(1)
  advance(2, v(5.1, 0, 0))
  expect(sim.doors.get('exit')).toBe(0)
  expect(sim.player.translation().x).toBeLessThan(22)
  expect(sim.complete).toBe(false)
})
it.each([
  [5, 10.3],
  [8.2, 10.3],
])('measures the ballistic apex of a %s m drop', (height, apex) => {
  sim.cubes[0].body.setTranslation(v(3.6, 5.6, 2.2), true)
  advance(1.25)
  setupAt(6.35, 8.2, 3.1)
  shot('blue', 'P_PIT', 8.8, 0, 3.1)
  shot('red', 'P_RAMP', 5, 6.2, 7.7)
  setupAt(8.8, height, 3.1)
  let launched = false,
    peak = 0,
    landing = 0
  for (let i = 0; i < 360; i++) {
    if (sim.step({ move: v(), look: v(1, 0, 0), jump: false })) {
      launched = true
      const speed = v().copy(sim.player.linvel()).length()
      expect(Math.abs(speed - Math.max(17.2, Math.sqrt(36 * height)))).toBeLessThan(0.2)
    }
    if (launched) {
      const p = sim.player.translation()
      peak = Math.max(peak, p.y - 0.9)
      if (sim.grounded) {
        landing = p.x
        break
      }
    }
  }
  expect(launched).toBe(true)
  expect(Math.abs(peak - apex)).toBeLessThan(0.23)
  expect(landing).toBeGreaterThan(16.9)
  expect(landing).toBeLessThan(18.2)
})

it.each(['P_RAMP', 'P_SPUR', 'P_LOW', 'P_W_RESCUE'])('captures a drifting pit-rim drop linked to %s', id => {
  const pit = level.panels.find(p => p.id === 'P_PIT')!
  const exit = level.panels.find(p => p.id === id)!
  sim.gates.blue = {panel: pit, center: v(...pit.origin).add(v(.35,0,0))}
  sim.gates.red = {panel: exit, center: v(...exit.origin)}
  setupAt(8.37, 2.8, 3.16)
  sim.player.setLinvel(v(.65,-3,.25),true)
  for (let i = 0; i < 150; i++) {
    if (!sim.step({move:v(), look:v(0,-1,0), jump:false})) continue
    expect(sim.playerReset).toBe(false)
    const velocity = v().copy(sim.player.linvel())
    expect(velocity.normalize().dot(v(...exit.normal))).toBeGreaterThan(.98)
    advance(.35)
    expect(sim.player.translation().y).toBeGreaterThan(0)
    return
  }
  throw Error('Missed pit portal')
})
it('returns the player to spawn after an out-of-bounds fall in a chamber without coolant', () => {
  setupAt(8.8, -2.5, 3.1)
  advance(STEP)
  expect(sim.playerReset).toBe(true)
  expect(v().copy(sim.player.translation()).distanceTo(v(...level.spawn.feet).add(v(0,.9,0)))).toBeLessThan(.01)
})

it('keeps the pit floor solid when the falling capsule misses the opening', () => {
  const pit = level.panels.find(p => p.id === 'P_PIT')!
  const wall = level.panels.find(p => p.id === 'P_LOW')!
  sim.gates.blue = {panel:pit, center:v(...pit.origin)}
  sim.gates.red = {panel:wall, center:v(...wall.origin)}
  setupAt(9.90, 2.5, 3.1)
  sim.player.setLinvel(v(.25,-3,0),true)
  for (let i=0; i<240; i++) {
    expect(sim.step({move:v(), look:v(0,-1,0), jump:false})).toBeNull()
    expect(sim.playerReset).toBe(false)
    expect(sim.player.translation().y).toBeGreaterThan(.75)
  }
  expect(sim.grounded).toBe(true)
  expect(sim.player.translation().y).toBeCloseTo(.9, 2)
})
