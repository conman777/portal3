import R from '@dimforge/rapier3d-compat'
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { chamber11 as level } from '../src/levels/chamber11'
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

function shot(color: 'blue' | 'red', id: string, offset: number) {
  const panel = sim.level.panels.find((p) => p.id === id)!
  const target = v(...panel.origin)
    .addScaledVector(v(...panel.right), offset)
    .addScaledVector(v(...panel.up), -offset)
  expect(sim.shoot(color, target.sub(sim.eye()).normalize()), id + ' hit ' + sim.shotPoint.toArray()).toBe(true)
  expect(sim.gates[color]?.panel.id).toBe(id)
}

it.each([-0.35, 0.35])(
  'delivers ballast, ascends under reversed polarity and aims a carried prism (%s m)',
  (offset) => {
    const { walk, grab, wait, tick, release } = controls(sim)
    wait(0.5)
    shot('blue', 'P_FUNNEL_SRC', offset)
    walk(3.6, 12.65)
    grab(0)
    walk(3.6, 10.62, v(0, 0, -1))
    release(v(0, 0, -1))
    const cube = sim.cubes[0].body
    wait(0.6)
    expect(cube.gravityScale()).toBe(0)
    expect(cube.linvel().x).toBeCloseTo(2.9, 1)
    // Cross the delivery lane to get a clear angle underneath the receiving balcony.
    for (let i = 0; i < 100; i++) tick(v(0, 0, -4.6), v(0, 0, -1), sim.player.gravityScale() === 0)
    walk(2, 1)
    shot('red', 'P_ALCOVE_FEED', -offset)
    expect(sim.funnels.segments).toHaveLength(2)
    wait(11)
    expect(cube.translation().y).toBeGreaterThan(8)
    shot('red', 'P_EAST_PULL', offset)
    wait(1.4)
    expect(sim.buttons.get('B_LOCK')).toBe(true)
    expect(cube.gravityScale()).toBe(1)
    expect(sim.doorOpen).toBe(0)
    walk(4.35, 5.2)
    expect(sim.interact(v(4.4, 3.36, 6.6).sub(sim.eye()).normalize())).toBe('B_REV')
    grab(1)
    for (let i = 0; i < 500 && sim.player.translation().y < 11.5; i++) {
      const { x, z } = sim.player.translation()
      tick(
        v(6 - x, 0, 7 - z)
          .multiplyScalar(5)
          .clampLength(0, 4.4),
        v(0, 0, 1),
      )
    }
    expect(sim.funnels.segments.every((s) => s.reversed)).toBe(true)
    expect(sim.player.translation().y).toBeGreaterThan(11.4)
    tick(v(4.6, 0, 0), v(1, 0, 0), true)
    expect(sim.player.gravityScale()).toBe(1)
    for (let i = 0; i < 110; i++) tick(v(4.6, 0, 0), v(1, 0, 0))
    expect(sim.player.translation().y).toBeGreaterThan(10)
    walk(20, 8.35)
    walk(23, 8.68, v(0, 0, -1))
    const aim = v(...level.receptacles![0].center)
      .sub(sim.eye())
      .normalize()
    release(aim)
    wait(1.2)
    expect(sim.buttons.get('R_SKY')).toBe(true)
    expect(sim.doorOpen).toBe(1)
    walk(23, 11)
    walk(28, 11)
    expect(sim.complete).toBe(true)
  },
)

it('rejects an unaided sprint jump from the west deck and returns the subject to spawn', () => {
  const { walk, wait } = controls(sim)
  wait(0.4)
  walk(4, 13)
  let jumped = false,
    maxHeight = 0
  for (let i = 0; i < 400; i++) {
    const jump: boolean = !jumped && sim.player.translation().x > 6.85
    jumped ||= jump
    sim.step({ move: v(SPRINT_SPEED, 0, 0), look: v(1, 0, 0), jump })
    maxHeight = Math.max(maxHeight, sim.player.translation().y)
    if (sim.playerReset) break
  }
  expect(jumped && sim.playerReset).toBe(true)
  expect(maxHeight).toBeLessThan(7.5)
  expect(sim.doorOpen).toBe(0)
})

function withLayout(overrides: Partial<typeof level>) {
  sim.world.free()
  sim = new ChamberPhysics({ ...level, ...overrides })
}

it('stops on transparent inspection glass even when the glass admits portal shots', () => {
  withLayout({ glass: [{ id: 'guard', center: [12, 4, 8.9], size: [0.2, 3, 4], passesPortalShots: true }] })
  expect(sim.funnels.segments[0].end.x).toBeCloseTo(11.9)
  shot('blue', 'P_FUNNEL_SRC', 0.15)
})

it('traces through a bridge and relay without treating either as a funnel stop', () => {
  withLayout({
    bridges: [
      {
        id: 'crossing',
        origin: [12, 3.75, 0.05],
        direction: [0, 0, 1],
        up: [0, 1, 0],
        width: 2,
        thickness: 0.12,
      },
    ],
    relays: [{ id: 'relay', center: [15, 3.2, 8.9], radius: 0.5, height: 1.5 }],
  })
  expect(sim.bridges.segments).toHaveLength(1)
  expect(sim.funnels.segments[0].end.x).toBeCloseTo(26)
})

it('follows the opening between moving shutter leaves', () => {
  withLayout({
    doors: [
      { ...level.doors[0], id: 'shutter', kind: 'shutter', center: [12, 2.5, 8.9], requiredButtons: ['B_REV'] },
    ],
  })
  expect(sim.funnels.segments[0].end.x).toBeCloseTo(11.905)
  sim.buttons.set('B_REV', true)
  controls(sim).wait(1)
  expect(sim.funnels.segments[0].end.x).toBeCloseTo(26)
})

it('limits facing-portal recursion to four transmissions', () => {
  const emitter = level.funnels![0]
  withLayout({
    funnels: [{ ...emitter, origin: [2, 3.75, 8.9] }],
    panels: [
      level.panels[0],
      {
        ...level.panels[0],
        id: 'return',
        origin: [0, 3.75, 8.9],
        normal: [1, 0, 0],
        right: [0, 0, -1],
        wall: 'left',
      },
    ],
    walls: level.walls.filter((w) => w.id !== 'projector-pier'),
  })
  shot('blue', 'P_FUNNEL_SRC', 0)
  shot('red', 'return', 0)
  expect(sim.funnels.segments).toHaveLength(5)
  expect(sim.funnels.segments.slice(1).every((s) => s.length > 25.9)).toBe(true)
})

it('restores gravity on the first physics step after an inverted emitter loses power', () => {
  withLayout({ funnels: [{ ...level.funnels![0], requiredButtons: ['B_REV'], inverted: true }] })
  const body = sim.cubes[0].body
  body.setTranslation(v(12, 3.75, 8.9), true)
  controls(sim).wait(0.25)
  expect(body.gravityScale()).toBe(0)
  sim.buttons.set('B_REV', true)
  controls(sim).tick()
  expect(sim.funnels.segments).toHaveLength(0)
  expect(body.gravityScale()).toBe(1)
})

it('centers a drifting ballast and brings it back along the same segment at 2.9 m/s', () => {
  const body = sim.cubes[0].body
  body.setTranslation(v(10, 4.2, 9.55), true)
  body.setLinvel(v(1, -0.8, 0.5), true)
  controls(sim).wait(2)
  expect(body.translation().z).toBeCloseTo(8.9, 1)
  expect(body.translation().y).toBeCloseTo(3.75, 1)
  sim.buttons.set('B_REV', true)
  controls(sim).wait(1.5)
  expect(body.linvel().x).toBeCloseTo(-2.9, 2)
  expect(body.translation().x).toBeLessThan(13)
})

it('classifies both cylinder endpoints and excludes bodies beyond the radius or ends', () => {
  const s = sim.funnels.segments[0]
  expect(sim.funnels.at(s.start)).toBe(s)
  expect(sim.funnels.at(s.end)).toBe(s)
  expect(sim.funnels.at(s.start.clone().addScaledVector(s.direction, -0.001))).toBeUndefined()
  expect(sim.funnels.at(s.end.clone().addScaledVector(s.direction, 0.001))).toBeUndefined()
  expect(
    sim.funnels.at(
      s.start
        .clone()
        .lerp(s.end, 0.5)
        .add(v(0, 1.05, 0)),
    ),
  ).toBeUndefined()
})

it('keeps the receiver covered until the polarity pedestal is engaged and closes it on a second press', () => {
  const { walk, wait } = controls(sim)
  sim.cubes[1].body.setTranslation(v(23, 9.94, 7), true)
  sim.cubes[1].body.setRotation({ x: 0, y: 1, z: 0, w: 0 }, true)
  wait(0.6)
  expect(sim.buttons.get('R_SKY')).toBe(false)
  walk(3.6, 10.3)
  const north = v(0, 0, -4.6)
  for (let i = 0; i < 120; i++)
    controls(sim).tick(north, north.clone().normalize(), sim.player.gravityScale() === 0)
  walk(4.35, 5.2)
  const look = v(4.4, 3.36, 6.6).sub(sim.eye()).normalize()
  sim.interact(look)
  wait(1)
  expect(sim.buttons.get('R_SKY')).toBe(true)
  expect(sim.doorOpen).toBe(0)
  sim.interact(look)
  wait(1)
  expect(sim.buttons.get('R_SKY')).toBe(false)
  expect(sim.funnels.segments[0].reversed).toBe(false)
})

it('lets a stationary rider jump sideways out of a vertical funnel in their facing direction', () => {
  sim.player.setTranslation(v(6, 11, 7), true)
  shot('blue', 'P_EAST_PULL', 0)
  sim.player.setTranslation(v(3, 3.4, 12.7), true)
  shot('red', 'P_FUNNEL_SRC', 0)
  sim.player.setTranslation(v(6, 11, 7), true)
  controls(sim).tick()
  expect(sim.player.gravityScale()).toBe(0)
  controls(sim).tick(v(), v(1, 0, 0), true)
  controls(sim).wait(0.95)
  expect(sim.player.translation().x).toBeGreaterThan(7.45)
  expect(sim.player.gravityScale()).toBe(1)
})

it('toggles polarity on successive presses from across the pedestal even with a cube in the sightline', () => {
  sim.player.setTranslation(v(4.4, 3.41, 3.8), true)
  const cap = v(4.4, 3.38, 6.6)
  sim.cubes[1].body.setTranslation(sim.eye().lerp(cap, .6), true)
  sim.world.step()
  const aim = cap.sub(sim.eye()).normalize()
  for (const reversed of [true, false]) {
    expect(sim.interact(aim)).toBe('B_REV')
    expect(sim.buttons.get('B_REV')).toBe(reversed)
    expect(sim.held).toBe(false)
  }
})

it('can aim at both funnel panels from the receiving alcove', () => {
  sim.player.setTranslation(v(13, 8.4, 1.5), true)
  controls(sim).wait(0.2)
  shot('red', 'P_ALCOVE_FEED', -0.35)
  shot('blue', 'P_FUNNEL_SRC', 0.35)
  expect(sim.funnels.segments[1].end.z).toBeCloseTo(4.7)
})
