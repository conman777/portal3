import type { Point, Panel, Solid } from '../src/levels/schema'
import { warpVelocity } from '../src/portal/math'
import { beforeAll, afterEach, it, expect } from 'vitest'
import R from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { ChamberPhysics, RUN_SPEED, SPRINT_SPEED, STEP } from '../src/physics/chamber'
import { chamber01 as l } from '../src/levels/chamber01'
import { place } from '../src/portal/math'

beforeAll(async () => {
  await R.init()
})
let sim: ChamberPhysics
afterEach(() => sim.world.free())
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
function walk(seconds: number, move = V(), look = V(-1, 0, 0)) {
  for (let i = 0; i < Math.ceil(seconds / STEP); i++) sim.step({ move, look, jump: false })
}
function linked() {
  sim.gates.blue = place(l.panels[0], V(0, 1.1, 4.5), null)
  sim.gates.red = place(l.panels[1], V(14, 1.1, 4.5), null)
}
it('raycasts through open air, rejects a shot through glass, and blocks movement through it', () => {
  sim = new ChamberPhysics(l)
  expect(sim.shoot('red', V(1, 0, 0))).toBe(false)
  expect(sim.shoot('red', V(14, 3.8, 4.5).sub(sim.eye()).normalize())).toBe(true)
  walk(3, V(4, 0, 0))
  expect(sim.player.translation().x).toBeLessThan(8.2)
})
it('drops the player into the vault, returns with the held cube, and completes via the button', () => {
  sim = new ChamberPhysics(l)
  walk(0.05)
  expect(sim.shoot('red', V(14, 3.8, 4.5).sub(sim.eye()).normalize())).toBe(true)
  expect(sim.shoot('blue', V(0, 0.9, 6).sub(sim.eye()).normalize())).toBe(true)
  walk(1.16, V(-3.4, 0, 0))
  walk(0.75)
  expect(sim.player.translation().x).toBeGreaterThan(12)
  expect(sim.player.translation().y).toBeCloseTo(0.9, 1)
  sim.toggleHold(V().copy(sim.cube.translation()).sub(sim.eye()).normalize())
  expect(sim.held).toBe(true)
  expect(sim.shoot('red', V(14, 0.6, 4.5).sub(sim.eye()).normalize())).toBe(true)
  walk(0.95, V(3.65, 0, 0), V(1, 0, 0))
  expect(sim.player.translation().x).toBeLessThan(4)
  expect(sim.cube.translation().x).toBeGreaterThan(sim.player.translation().x)
  expect(sim.cube.translation().x).toBeLessThan(6)
  function approach(x: number, z: number, look: Vector3) {
    for (let i = 0; i < 600; i++) {
      const p = sim.player.translation(),
        delta = V(x - p.x, 0, z - p.z)
      if (delta.length() < 0.04) return
      sim.step({ move: delta.normalize().multiplyScalar(3.3), look, jump: false })
    }
    throw Error('Unable to reach chamber waypoint')
  }
  approach(3.7, 2.6, V(1, 0, 0))
  walk(0.1, V(), V(1, 0, 0))
  sim.toggleHold(V(1, 0, 0))
  walk(2)
  expect(sim.pressed).toBe(true)
  expect(sim.doorOpen).toBe(1)
  approach(3.7, 0.7, V(0, 0, -1))
  approach(5.2, 0.7, V(1, 0, 0))
  walk(1, V(0, 0, -3))
  expect(sim.complete).toBe(true)
})
it('moves a loose weighted cube through a floor-level portal without losing floor contact', () => {
  sim = new ChamberPhysics(l)
  linked()
  sim.cube.setTranslation(V(13.2, 0.44, 4.5), true)
  sim.cube.setLinvel(V(6, 0, 0), true)
  walk(0.35)
  expect(sim.cube.translation().x).toBeLessThan(3)
  expect(sim.cube.translation().y).toBeGreaterThan(0.39)
})
it('opens under player weight and closes when the button is released', () => {
  sim = new ChamberPhysics(l)
  sim.player.setTranslation(V(5.2, 1, 2.6), true)
  walk(1)
  expect(sim.pressed).toBe(true)
  expect(sim.doorOpen).toBe(1)
  walk(1.15, V(-3, 0, 0))
  expect(sim.pressed).toBe(false)
  expect(sim.doorOpen).toBe(0)
})

it('keeps airborne speed without input and accelerates perpendicular to a fling', () => {
  sim = new ChamberPhysics(l)
  sim.player.setTranslation(V(4, 4, 4), true)
  sim.player.setLinvel(V(8, 0, 0), true)
  walk(0.1)
  expect(sim.player.linvel().x).toBeCloseTo(8)
  walk(0.1, V(0, 0, 3.65))
  expect(sim.player.linvel().x).toBeCloseTo(8)
  expect(sim.player.linvel().z).toBeGreaterThan(1)
})

it('turns a fall through a floor portal into a horizontal fling that persists in air', () => {
  const floorPanel: (typeof l.panels)[number] = {
    id: 'floor-gate',
    wall: 'floor',
    origin: [4, 0, 4],
    right: [1, 0, 0],
    up: [0, 0, -1],
    normal: [0, 1, 0],
    halfWidth: 2,
    halfHeight: 2,
  }
  sim = new ChamberPhysics({ ...l, panels: [floorPanel, l.panels[1]] })
  sim.gates.blue = place(floorPanel, V(4, 0, 4), null)
  sim.gates.red = place(l.panels[1], V(14, 3.8, 4.5), null)
  sim.player.setTranslation(V(4, 2.2, 4), true)
  sim.player.setLinvel(V(0, -6, 0), true)
  for (let i = 0; i < 100 && sim.player.translation().x < 10; i++) walk(STEP)
  const exitSpeed = sim.player.linvel().x
  expect(exitSpeed).toBeLessThan(-8)
  walk(0.15)
  expect(sim.player.translation().y).toBeGreaterThan(3)
  expect(sim.player.linvel().x).toBeCloseTo(exitSpeed)
})

it.each([3.65, RUN_SPEED, SPRINT_SPEED])('seals the chamberlock before an unaided %s m/s run reaches it', (speed) => {
  sim = new ChamberPhysics(l)
  const [x, y, z] = l.buttons[0].center
  sim.player.setTranslation(V(x, y + 1.03, z), true)
  walk(1)
  expect(sim.doorOpen).toBe(1)
  walk(2, V(0, 0, -speed))
  expect(sim.complete).toBe(false)
  expect(sim.doorOpen).toBe(0)
  expect(sim.player.translation().z).toBeGreaterThan(0.3)
})

it('holds an open door safely while its frame is occupied', () => {
  sim = new ChamberPhysics(l)
  sim.player.setTranslation(V(5.2, 1.03, 2.6), true)
  walk(1)
  sim.player.setTranslation(V(5.2, 0.91, 0), true)
  walk(1)
  expect(sim.doorOpen).toBe(1)
})

const floorPanel: Panel = {
  id: 'floor',
  wall: 'floor',
  origin: [4, 0, 4],
  right: [1, 0, 0],
  up: [0, 0, -1],
  normal: [0, 1, 0],
  halfWidth: 2,
  halfHeight: 2,
}
const ceilingPanel: Panel = {
  ...floorPanel,
  id: 'ceiling',
  wall: 'ceiling',
  origin: [4, 6, 4],
  normal: [0, -1, 0],
  up: [0, 0, 1],
}
const k = Math.SQRT1_2
const rampPanel: Panel = {
  ...floorPanel,
  id: 'ramp',
  wall: 'ramp',
  origin: [4, 2, 6],
  normal: [0, k, k],
  up: [0, k, -k],
}

it.each([
  [l.panels[0], ceilingPanel],
  [floorPanel, rampPanel],
])('clears the capsule and eye at $1.id and conserves the fling velocity', (entry, exit) => {
  const ramp: Solid = {
    id: 'ramp',
    center: [4, 2 - 0.1 * k, 6 - 0.1 * k],
    size: [3, 0.2, 3],
    rotation: [Math.sin(Math.PI / 8), 0, 0, Math.cos(Math.PI / 8)],
  }
  sim = new ChamberPhysics({ ...l, panels: [entry, exit], walls: [...l.walls, ramp] })
  const a = new Vector3(...entry.origin),
    n = new Vector3(...entry.normal)
  sim.gates.blue = place(entry, a, null)
  sim.gates.red = place(exit, new Vector3(...exit.origin), null)
  sim.player.setTranslation(a.clone().addScaledVector(n, 1.35), true)
  sim.player.setLinvel(n.clone().multiplyScalar(-13), true)
  for (let i = 0; i < 30; i++) {
    const v = V().copy(sim.player.linvel())
    const warp = sim.step({ move: V(), look: V(0, 0, -1), jump: false })
    if (!warp) continue
    const body = V().copy(sim.player.translation()),
      normal = V(...exit.normal)
    const dist = body
      .clone()
      .sub(V(...exit.origin))
      .dot(normal)
    expect(dist).toBeGreaterThan(0.32 + 0.58 * Math.abs(normal.y))
    const eye = sim.eye()
    expect(
      eye
        .clone()
        .sub(V(...exit.origin))
        .dot(normal),
    ).toBeGreaterThan(0)
    for (const p of [body, eye])
      p.toArray().forEach((v, i) => {
        expect(v).toBeGreaterThan(l.room.min[i])
        expect(v).toBeLessThan(l.room.max[i])
      })
    v.y -= 18 * STEP
    expect(V().copy(sim.player.linvel()).distanceTo(warpVelocity(v, warp))).toBeLessThan(0.002)
    return
  }
  throw Error('No portal traversal')
})

it('keeps the seventeenth host solid and reassigns both wall bits on replace and clear', () => {
  const extras = Array.from({ length: 16 }, (_, i) => ({
    ...l.panels[0],
    wall: 'extra' + i,
    id: 'extra' + i,
    origin: [-3 - i, 2.4, 4.5] as Point,
  }))
  const walls = extras.map((p) => ({
    id: p.id,
    center: [p.origin[0] - 0.1, 2.4, 4.5] as Point,
    size: [0.2, 6, 8] as Point,
  }))
  sim = new ChamberPhysics({ ...l, panels: [...extras, ...l.panels], walls: [...walls, ...l.walls] })
  sim.player.setTranslation(V(0.8, 0.91, 4.5), true)
  walk(0.8, V(-5.1, 0, 0))
  expect(sim.player.translation().x).toBeCloseTo(0.32, 1)
  linked()
  walk(0.3, V(-5.1, 0, 0))
  expect(sim.player.translation().x).toBeGreaterThan(11)
  sim.gates.blue = place(l.panels[1], V(14, 3.6, 5), sim.gates.red)
  expect(sim.gates.blue).toBeTruthy()
  walk(STEP)
  const membership = (wall: string) => {
    const solid = l.walls.find((s) => s.id === wall)!
    let member = 0
    sim.world.forEachCollider((c) => {
      if (
        V()
          .copy(c.translation())
          .distanceTo(V(...solid.center)) < 0.001
      )
        member = c.collisionGroups() >>> 16
    })
    return member
  }
  expect(membership('left')).toBe(2)
  expect(membership('right')).toBe(16)
  sim.gates.blue = sim.gates.red = null
  walk(STEP)
  expect(membership('right')).toBe(2)
})

it('passes a rotating cube through a floor portal in a fast oblique drop', () => {
  sim = new ChamberPhysics({ ...l, panels: [floorPanel, l.panels[1]] })
  sim.gates.blue = place(floorPanel, V(4, 0, 4), null)
  sim.gates.red = place(l.panels[1], V(14, 3.8, 4.5), null)
  sim.cube.setTranslation(V(3.3, 2.5, 4), true)
  sim.cube.setLinvel(V(6, -22, 0), true)
  sim.cube.setAngvel(V(2, 4, 6), true)
  walk(0.18)
  expect(sim.cube.translation().x).toBeGreaterThan(10)
  expect(sim.cube.linvel().x).toBeLessThan(-22)
})

it('rejects shots at a grill, dissolves loose and held cubes, and clears portals on player entry', () => {
  const field = { id: 'grill', center: [3, 2, 4] as Point, size: [5, 4, 0.04] as Point }
  sim = new ChamberPhysics({
    ...l,
    fizzlers: [field],
    cubes: [
      { id: 'one', size: 0.85, spawn: [3, 0.45, 5.8] },
      { id: 'two', size: 0.65, spawn: [4, 0.33, 7] },
    ],
  })
  sim.player.setTranslation(V(3, 0.91, 6.8), true)
  walk(0.1)
  const aim = V(0, 1.5, 2).sub(sim.eye()).normalize()
  expect(sim.shoot('blue', aim)).toBe(false)
  expect(sim.shotPoint.z).toBeCloseTo(4.02, 2)
  linked()
  sim.toggleHold(V().copy(sim.cube.translation()).sub(sim.eye()).normalize())
  expect(sim.held).toBe(true)
  sim.cube.setTranslation(V(3, 1, 4), true)
  sim.cubes[1].body.setTranslation(V(4, 1, 4), true)
  walk(STEP)
  expect(sim.held).toBe(false)
  for (const c of sim.cubes) {
    expect(
      V()
        .copy(c.body.translation())
        .distanceTo(V(...c.spec.spawn)),
    ).toBeLessThan(0.001)
    expect(c.body.gravityScale()).toBe(1)
  }
  expect(sim.gates.blue).toBeTruthy()
  sim.player.setTranslation(V(3, 0.91, 4.65), true)
  walk(0.5, V(0, 0, -5.1))
  expect(sim.gates).toEqual({ blue: null, red: null })
})

it('requires both independently weighted buttons, including on a raised deck', () => {
  const raised: Point = [3, 1, 4]
  sim = new ChamberPhysics({
    ...l,
    walls: [...l.walls, { id: 'deck', center: [3, 0.5, 4], size: [2, 1, 2] }],
    cubes: [
      { id: 'a', spawn: [5.2, 0.6, 2.6], size: 0.85 },
      { id: 'b', spawn: [3, 1.7, 6], size: 0.65 },
    ],
    buttons: [...l.buttons, { id: 'raised', center: raised, radius: 0.7 }],
    doors: [{ ...l.doors[0], requiredButtons: ['plate', 'raised'] }],
  })
  walk(1)
  expect(sim.buttons.get('plate')).toBe(true)
  expect(sim.doorOpen).toBe(0)
  sim.cubes[1].body.setTranslation(V(3, 1.55, 4), true)
  walk(1.5)
  expect(sim.doorOpen).toBe(1)
  expect(sim.cubes[1].body.translation().y - 0.325).toBeCloseTo(1.109, 2)
  sim.cubes[0].body.setTranslation(V(6, 0.5, 5), true)
  walk(0.5)
  expect(sim.doorOpen).toBe(0)
})

it('recovers a held cube that falls out of bounds without affecting another cube', () => {
  sim = new ChamberPhysics({ ...l, cubes: [{ id: 'near', spawn: [3, 0.45, 5], size: 0.85 }, l.cubes[0]] })
  walk(0.1)
  sim.toggleHold(V().copy(sim.cube.translation()).sub(sim.eye()).normalize())
  expect(sim.heldCube?.spec.id).toBe('near')
  sim.cube.setTranslation(V(3, -2, 5), true)
  walk(STEP)
  expect(sim.held).toBe(false)
  expect(sim.cube.gravityScale()).toBe(1)
  expect(
    V()
      .copy(sim.cube.translation())
      .distanceTo(V(3, 0.45, 5)),
  ).toBeLessThan(0.001)
  expect(sim.cubes[1].body.translation().x).toBeCloseTo(l.cubes[0].spawn[0])
})

it('supports a cube on a horizontal shutter and drops it when the wired plate opens', () => {
  sim = new ChamberPhysics({
    ...l,
    doors: [
      { ...l.doors[0], kind: 'shutter', center: [4, 2, 3], rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2] },
    ],
    cubes: [{ id: 'drop', spawn: [4, 2.8, 4], size: 0.65 }],
  })
  walk(0.8)
  expect(sim.cube.translation().y).toBeCloseTo(2 + 0.095 + 0.325, 2)
  sim.player.setTranslation(V(5.2, 1.02, 2.6), true)
  walk(1.5)
  expect(sim.doorOpen).toBe(1)
  expect(sim.cube.translation().y).toBeLessThan(0.4)
})

it('requires the player to enter the exit at its specified elevation', () => {
  sim = new ChamberPhysics({ ...l, exitTrigger: { min: [2, 3, 5], max: [3, 4, 7] } })
  walk(0.1)
  expect(sim.complete).toBe(false)
  sim.player.setTranslation(V(2.8, 3.6, 6), true)
  walk(STEP)
  expect(sim.complete).toBe(true)
})

function ledge() {
  sim = new ChamberPhysics({
    ...l,
    walls: [...l.walls, { id: 'ledge', center: [4, 2, 4], size: [2, 0.4, 2] }],
  })
  sim.player.setTranslation(V(4, 3.1, 4), true)
  walk(0.1)
}
const jump = () => sim.step({ move: V(), look: V(0, 0, -1), jump: true })

it('can jump with its center beyond the ledge and its foot still over the edge', () => {
  ledge()
  sim.player.setTranslation(V(5.16, 3.1, 4), true)
  walk(STEP)
  expect(sim.grounded).toBe(true)
  jump()
  expect(sim.player.linvel().y).toBeGreaterThan(5.9)
})

it.each([[0.05, true], [0.12, false]] as const)('allows a coyote jump after %s seconds: %s', (delay, allowed) => {
  ledge()
  sim.player.setTranslation(V(5.6, 3.1, 4), true)
  walk(delay)
  expect(sim.grounded).toBe(false)
  jump()
  expect(sim.player.linvel().y > 5.9).toBe(allowed)
  const speed = sim.player.linvel().y
  jump()
  expect(sim.player.linvel().y).toBeLessThan(speed)
})

it.each([[0.23, true], [0.8, false]] as const)('buffers a tap %s m above touchdown: %s', (height, buffered) => {
  sim = new ChamberPhysics(l)
  sim.player.setTranslation(V(4, 0.9 + height, 4), true)
  sim.player.setLinvel(V(0, -2.5, 0), true)
  jump()
  expect(sim.player.linvel().y).toBeLessThan(0)
  let launched = false
  for (let i = 0; i < 40; i++) {
    walk(STEP)
    launched ||= sim.player.linvel().y > 5.9
  }
  expect(launched).toBe(buffered)
})

it('lowers the eyes and capsule smoothly, walks under a lintel and stands once clear', () => {
  sim = new ChamberPhysics({
    ...l,
    walls: [...l.walls, { id: 'lintel', center: [4.5, 1.5, 6], size: [1.2, 0.2, 2] }],
  })
  walk(0.15)
  const standing = sim.eye().y
  const duck = (move = V()) => sim.step({ crouch: true, move, look: V(1, 0, 0), jump: false })
  duck()
  expect(standing - sim.eye().y).toBeGreaterThan(0)
  expect(standing - sim.eye().y).toBeLessThan(0.05)
  for (let i = 0; i < 100; i++) duck(V(RUN_SPEED, 0, 0))
  expect(sim.player.translation().x).toBeGreaterThan(4.1)
  expect(sim.player.linvel().x).toBeCloseTo(2.1, 1)
  expect(standing - sim.eye().y).toBeCloseTo(0.55, 2)
  walk(0.3)
  expect(standing - sim.eye().y).toBeCloseTo(0.55, 2)
  walk(0.9, V(RUN_SPEED, 0, 0))
  expect(sim.eye().y).toBeCloseTo(standing, 2)
})

it('builds sideways air speed over several ticks and caps it while preserving forward momentum', () => {
  sim = new ChamberPhysics(l)
  sim.player.setTranslation(V(3, 4, 4), true)
  sim.player.setLinvel(V(9, 3, 0), true)
  const strafe = V(0, 0, RUN_SPEED)
  walk(STEP, strafe)
  expect(sim.player.linvel().z).toBeGreaterThan(0)
  expect(sim.player.linvel().z).toBeLessThan(0.3)
  walk(0.18, strafe)
  expect(sim.player.linvel().z).toBeCloseTo(1.3, 3)
  expect(sim.player.linvel().x).toBeCloseTo(9, 3)
})

it('walks up the button rim without a vertical snap or losing forward motion', () => {
  sim = new ChamberPhysics(l)
  sim.player.setTranslation(V(3.5, 0.9, 2.6), true)
  walk(0.1)
  walk(0.23, V(RUN_SPEED, 0, 0))
  for (let i = 0; i < 32; i++) {
    const before = sim.eye()
    walk(STEP, V(RUN_SPEED, 0, 0))
    expect(sim.eye().x - before.x).toBeGreaterThan(0.012)
    expect(Math.abs(sim.eye().y - before.y)).toBeLessThan(0.04)
  }
  expect(sim.pressed).toBe(true)
})

it('jumps again on touchdown while Space stays held', () => {
  sim = new ChamberPhysics(l)
  walk(0.1)
  let launches = 0
  for (let i = 0; i < 120; i++) {
    const before = sim.player.linvel().y
    jump()
    if (before <= 0 && sim.player.linvel().y > 5.9) launches++
  }
  expect(launches).toBe(2)
})

it('turns a held cube gradually to face the same direction as the player', () => {
  sim = new ChamberPhysics({
    ...l, cubes: [{ ...l.cubes[0], spawn: [2.8, 0.45, 4.5] }],
  })
  walk(0.1)
  sim.toggleHold(V().copy(sim.cube.translation()).sub(sim.eye()).normalize())
  expect(sim.held).toBe(true)
  const facing = () => V(0, 0, -1).applyQuaternion(sim.cubes[0].rotation)
  walk(STEP * 2, V(), V(1, 0, 0))
  expect(facing().x).toBeGreaterThan(0)
  expect(facing().x).toBeLessThan(0.1)
  walk(1, V(), V(1, 0, 0))
  expect(facing().x).toBeGreaterThan(0.98)
})

it('keeps a running jump within run speed when steering across the takeoff direction', () => {
  sim = new ChamberPhysics(l)
  walk(0.45, V(RUN_SPEED, 0, 0))
  sim.step({ move: V(RUN_SPEED, 0, 0), look: V(1, 0, 0), jump: true })
  walk(0.15, V(0, 0, RUN_SPEED))
  const velocity = sim.player.linvel()
  expect(velocity.y).toBeGreaterThan(0)
  expect(velocity.z).toBeGreaterThan(1)
  expect(Math.hypot(velocity.x, velocity.z)).toBeLessThanOrEqual(RUN_SPEED + 0.001)
})
