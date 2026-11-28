import R from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { afterEach, beforeAll, expect, it } from 'vitest'
import { chamber04 } from '../src/levels/chamber04'
import { chamber06 } from '../src/levels/chamber06'
import { chamber05 } from '../src/levels/chamber05'
import { ChamberPhysics, SPRINT_SPEED, STEP } from '../src/physics/chamber'
import type { ColorKey } from '../src/portal/math'

const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
const east = v(1, 0, 0)
let sim: ChamberPhysics
beforeAll(async () => {
  await R.init()
})
afterEach(() => sim.world.free())
function ticks(n: number, move = v(), look = east, jump = false) {
  for (let i = 0; i < n; i++) sim.step({ move, look, jump: jump && i === 0 })
}
function walk(x: number, z: number, look = east, hop = false) {
  for (let i = 0; i < 900; i++) {
    const p = sim.player.translation(),
      delta = v(x - p.x, 0, z - p.z)
    if (delta.length() < 0.1) return
    sim.step({ move: delta.normalize().multiplyScalar(3.9), look, jump: hop && sim.grounded })
  }
  throw Error('walk stopped at ' + JSON.stringify(sim.player.translation()) + ' heading for ' + [x, z])
}
function shoot(color: ColorKey, id: string) {
  const panel = sim.level.panels.find((p) => p.id === id)!
  expect(
    sim.shoot(
      color,
      v(...panel.origin)
        .sub(sim.eye())
        .normalize(),
    ),
    id + ' from ' + sim.eye().toArray() + ' hit ' + sim.shotPoint.toArray(),
  ).toBe(true)
  expect(sim.gates[color]?.panel.id).toBe(id)
}
function linkSpan() {
  shoot('blue', 'P_BRIDGE_SRC')
  shoot('red', 'P_SPAN_LOW')
  ticks(240)
}
it('catches a falling cube and supports the player until the supporting portal moves', () => {
  sim = new ChamberPhysics(chamber04)
  linkSpan()
  expect(sim.bridges.segments).toHaveLength(2)
  const span = sim.bridges.segments[1]
  expect(span.end.x).toBeCloseTo(22)
  expect(span.start.z).toBeCloseTo(6)
  expect(sim.cube.translation().y).toBeCloseTo(2.58 + 0.06 + 0.425, 1)
  walk(5, 6)
  walk(9.5, 6)
  ticks(90)
  expect(sim.grounded).toBe(true)
  // Shoot from above the ribbon to a point on its host panel below it.
  const low = v(0, 2.51, 6)
  expect(sim.shoot('red', low.sub(sim.eye()).normalize())).toBe(true)
  shoot('red', 'P_SPAN_HIGH')
  ticks(25)
  expect(sim.player.translation().y).toBeLessThan(3.4)
  expect(sim.cube.translation().y).toBeLessThan(3)
  ticks(75)
  expect(sim.player.translation().x).toBeCloseTo(chamber04.spawn.feet[0])
})
it('solves The Span by carrying the intercepted cube across both bridge positions', () => {
  sim = new ChamberPhysics(chamber04)
  linkSpan()
  walk(5, 6)
  walk(9.25, 6)
  sim.toggleHold(v().copy(sim.cube.translation()).sub(sim.eye()).normalize())
  expect(sim.held).toBe(true)
  walk(17.6, 6)
  shoot('red', 'P_SPAN_HIGH')
  walk(16.8, 7.7)
  walk(16.8, 9.7, east, true)
  ticks(100)
  walk(18, 9.7, east, true)
  ticks(100)
  walk(19.25, 9.7, east, true)
  ticks(100)
  expect(sim.player.translation().y).toBeGreaterThan(5.4)
  walk(18.7, 3.2, v(0, 0, -1))
  ticks(100, v(), v(0, 0, -1))
  sim.toggleHold(v(0, 0, -1))
  ticks(180)
  expect(sim.pressed, JSON.stringify(sim.cube.translation())).toBe(true)
  walk(20.4, 2.3)
  walk(21.1, 1.8)
  walk(24, 1.8)
  expect(sim.complete).toBe(true)
})
it('rejects a full-speed chasm jump and an unaided jump to the switch ledge', () => {
  sim = new ChamberPhysics(chamber04)
  sim.player.setTranslation(v(5.7, 3.4, 7.8), true)
  ticks(12)
  sim.player.setLinvel(v(SPRINT_SPEED, 0, 0), true)
  let furthest = 0
  for (let i = 0; i < 160; i++) {
    ticks(1, east.clone().multiplyScalar(SPRINT_SPEED), east, i === 0)
    furthest = Math.max(furthest, sim.player.translation().x)
    if (sim.playerReset) break
  }
  expect(furthest).toBeLessThan(16)
  expect(sim.playerReset).toBe(true)
  sim.player.setTranslation(v(19, 3.4, 3.65), true)
  ticks(15)
  ticks(120, v(0, 0, -5.1), east, true)
  expect(sim.player.translation().z).toBeGreaterThan(3.1)
  expect(sim.doorOpen).toBe(0)
})
it.each([
  [0, 0],
  [-1, -0.65],
  [1, 0.65],
  [-1, 0.65],
  [1, -0.65],
])('volleys a cube from plate offset %s,%s through the ceiling onto the switch', (x, z) => {
  sim = new ChamberPhysics(chamber05)
  shoot('blue', 'P_FLING_WALL')
  shoot('red', 'P_CAGE_CEIL')
  sim.cube.setTranslation(v(4 + x, 0.58, 8 + z), true)
  ticks(1)
  const velocity = sim.cube.linvel()
  expect(velocity.x).toBeCloseTo(18)
  expect(velocity.y).toBeCloseTo(18 - 18 * STEP, 2)
  expect(velocity.z).toBeCloseTo(-1.35)
  ticks(320)
  expect(sim.pressed, JSON.stringify(sim.cube.translation())).toBe(true)
  expect(sim.doorOpen).toBe(1)
})
it('flings the player into the apex portal and lands on the elevated exit deck with movement input held', () => {
  sim = new ChamberPhysics(chamber05)
  sim.cube.setTranslation(v(10, 1, 3), true)
  ticks(180)
  shoot('blue', 'P_FLING_WALL')
  shoot('red', 'P_EXIT_LAUNCH')
  walk(3.8, 9.15)
  for (let i = 0; i < 200 && !sim.launches.length; i++) ticks(1, v(0, 0, -4.6))
  expect(sim.launches.length).toBe(1)
  expect(sim.player.linvel().x).toBeCloseTo(18)
  expect(sim.player.linvel().y).toBeCloseTo(18 - 18 * STEP, 2)
  const launchHeight = 0.19 + 0.9
  ticks(116, v(-5.1, 0, 0))
  // At t=1s the analytical arc hits x=22 at its apex, y≈10.09.
  const t = 117 * STEP
  expect(sim.player.translation().y).toBeCloseTo(launchHeight + 18 * t - 9 * t * t, 1)
  expect(sim.player.linvel().x).toBeCloseTo(18)
  ticks(90, v(0, 0, -5.1))
  expect(sim.player.translation().y).toBeCloseTo(8.4, 1)
  expect(sim.grounded).toBe(true)
  expect(sim.doorOpen).toBe(1)
})
it('blocks the cage on all four sides and keeps an unredirected flight off the exit deck', () => {
  sim = new ChamberPhysics(chamber05)
  for (const [x, z, dx, dz] of [
    [7, 3, 1, 0],
    [13, 3, -1, 0],
    [10, 0.4, 0, 1],
    [10, 5.8, 0, -1],
  ]) {
    sim.player.setTranslation(v(x, 0.9, z), true)
    ticks(150, v(dx * 5.1, 0, dz * 5.1), east, true)
    const p = sim.player.translation()
    expect(Math.abs(p.x - 10) > 2.1 || Math.abs(p.z - 3) > 2.1).toBe(true)
  }
  sim.player.setTranslation(v(4, 0.9, 8), true)
  ticks(400, v(0, 0, 5.1))
  expect(sim.player.translation().y).toBeLessThan(1.1)
  expect(sim.complete).toBe(false)
})
it('finishes Ballistic by loading the carriage by hand, redirecting the player and walking through the lock', () => {
  sim = new ChamberPhysics(chamber05)
  shoot('blue', 'P_FLING_WALL')
  shoot('red', 'P_CAGE_CEIL')
  walk(1.95, 6.4)
  ticks(180)
  sim.toggleHold(v().copy(sim.cube.translation()).sub(sim.eye()).normalize())
  expect(sim.held).toBe(true)
  walk(2.1, 8)
  ticks(100)
  sim.toggleHold(east)
  ticks(400)
  expect(sim.pressed, JSON.stringify(sim.cube.translation())).toBe(true)
  shoot('red', 'P_EXIT_LAUNCH')
  for (let i = 0; i < 250 && !sim.launches.length; i++) ticks(1, v(4.6, 0, 0))
  expect(sim.launches).toHaveLength(1)
  ticks(245)
  expect(sim.player.translation().y).toBeCloseTo(8.4, 1)
  walk(20.5, 12.7)
  walk(24, 12.7)
  expect(sim.complete).toBe(true)
})
it('covers the exit redirect until the cube arrives and recovers a misdirected player', () => {
  sim = new ChamberPhysics(chamber05)
  const target = chamber05.panels.find((p) => p.id === 'P_EXIT_LAUNCH')!
  expect(
    sim.shoot(
      'red',
      v(...target.origin)
        .sub(sim.eye())
        .normalize(),
    ),
  ).toBe(false)
  shoot('blue', 'P_FLING_WALL')
  shoot('red', 'P_CAGE_CEIL')
  walk(3.8, 9.15)
  let recovered = false
  for (let i = 0; i < 280; i++) {
    ticks(1, v(0, 0, -4.6))
    if (sim.playerReset) {
      recovered = true
      break
    }
  }
  expect(recovered).toBe(true)
  expect(sim.player.translation().x).toBeCloseTo(chamber05.spawn.feet[0])
  expect(sim.doorOpen).toBe(0)
})
it('caps a repeating portal loop at four transfers and clips a ray at intervening glass', () => {
  const red = { ...chamber04.panels[2], origin: [3, 3.18, 12] as [number, number, number] }
  sim = new ChamberPhysics({ ...chamber04, panels: [chamber04.panels[0], red] })
  shoot('blue', 'P_BRIDGE_SRC')
  shoot('red', 'P_SPAN_HIGH')
  expect(sim.bridges.segments).toHaveLength(5)
  sim.gates.red = null
  ticks(1)
  expect(sim.bridges.segments).toHaveLength(1)
  sim.world.free()
  sim = new ChamberPhysics({ ...chamber04, glass: [{ id: 'screen', center: [3, 4, 6], size: [4, 4, 0.2] }] })
  expect(sim.bridges.segments[0].end.z).toBeCloseTo(6.1)
})
it('supplies the first cube on the floor and releases a lost replacement from the ceiling dropper', () => {
  sim = new ChamberPhysics(chamber05)
  expect(sim.cube.translation().y).toBeLessThan(0.5)
  sim.cube.setTranslation(v(5,-2,7),true)
  ticks(1)
  expect(v().copy(sim.cube.translation()).toArray()).toEqual(chamber05.cubes[0].spawn.map(n => expect.closeTo(n)))
})

it.each([chamber04, chamber06])('walks through the active bridge portal in $number', level => {
  sim = new ChamberPhysics(level)
  const source = level.panels.find(p => p.id === 'P_BRIDGE_SRC')!
  const exit = level.panels.find(p => p.id === (level === chamber04 ? 'P_SPAN_LOW' : 'P_HIGH_SHELF'))!
  sim.gates.blue = { panel: source, center: v(...source.origin) }
  sim.gates.red = { panel: exit, center: v(...exit.origin) }
  const [x, y] = level.bridges![0].origin
  sim.player.setTranslation(v(x, y + .97, 2), true)
  for (let i = 0; i < 150; i++) {
    if (sim.step({ move: v(0, 0, -4), look: v(0, 0, -1), jump: false })) {
      expect(sim.player.translation().z).toBeCloseTo(exit.origin[2], 1)
      return
    }
  }
  throw Error('Player stopped before crossing the projector portal')
})

it('blocks a shot at the cage ceiling through the east pane', () => {
  sim = new ChamberPhysics(chamber05)
  sim.player.setTranslation(v(17, 3, 3), true)
  const direction = v(10, 14, 3).sub(sim.eye()).normalize()
  expect(sim.shoot('red', direction)).toBe(false)
  expect(sim.shotPoint.x).toBeCloseTo(12.16, 2)
})

it('clears both endpoints and removes linked bridge and funnel segments immediately', () => {
  const source = chamber04.bridges![0]
  sim = new ChamberPhysics({
    ...chamber04,
    funnels: [{ id: 'test-flow', origin: source.origin, direction: source.direction, radius: 0.2 }],
  })
  shoot('blue', 'P_BRIDGE_SRC')
  shoot('red', 'P_SPAN_LOW')
  expect(sim.bridges.segments).toHaveLength(2)
  expect(sim.funnels.segments).toHaveLength(2)
  const tube = sim.funnels.segments[1]
  const center = tube.start.clone().lerp(tube.end, 0.5)
  sim.cube.setTranslation(center, true)
  ticks(2)
  expect(sim.cube.gravityScale()).toBe(0)
  sim.clearPortals()
  expect(sim.cube.gravityScale()).toBe(1)
  expect(sim.gates).toEqual({ blue: null, red: null })
  expect(sim.bridges.segments).toHaveLength(1)
  expect(sim.funnels.segments).toHaveLength(1)
})
