import { shortestReconfiguration } from './chamber-search'
import R from '@dimforge/rapier3d-compat'
import { beforeAll, expect, it } from 'vitest'
import { chamber22 } from '../src/levels/chamber22'
import { ChamberPhysics } from '../src/physics/chamber'
import { controls, expectPocketed, v } from './advanced-input'
import { cross, enterBooth, expectOccluded, trials } from './singularity-input'

beforeAll(() => R.init())
// Shots only see the world after a physics step has built the query pipeline.
function settleQueries(sim: ChamberPhysics) {
  controls(sim).wait(0.25)
}
it.each(trials)('returns the deposit with $bank banked at $offset', ({ bank, offset }) => {
  const sim = new ChamberPhysics(chamber22)
  try {
    const { walk, wait, shoot, press, grab, release, partner } = enterBooth(sim, bank, offset, 'BOOTH')
    shoot(bank, 'VAULT')
    wait(5)
    walk(9, 8)
    wait(5)
    walk(3, 8)
    walk(3, 5.2)
    shoot(partner, 'INLET')
    walk(3, 5.8)
    wait(5)
    press('DISPATCH')
    wait(12)
    expect(sim.cube.translation().x).toBeGreaterThan(16)
    expect(sim.doors.get('sight-shutter')).toBe(0)
    press('DISPATCH')
    wait(5)
    shoot(partner, 'ACCESS')
    wait(5)
    walk(0.8, 12)
    cross(sim, v(-4, 0, 0))
    wait(5)
    const cargo = sim.cube.translation()
    walk(cargo.x + 1.2, cargo.z)
    grab(0)
    const east = v(1, 0, 0)
    walk(24.4, 13, east)
    release(east)
    wait(5)
    expect(sim.buttons.get('RECEIPT')).toBe(true)
    walk(30, 14.6)
    walk(30, 13)
    walk(34, 13)
    expect(sim.complete).toBe(true)
  } finally {
    sim.world.free()
  }
})
it('retracts the sight shutter fully into its structural pockets', () => {
  expectPocketed(chamber22, 'sight-shutter', ['north-pocket', 'south-pocket'])
})

it('requires three endpoint changes and retention of the deposit endpoint across dispatch', () => {
  expect(shortestReconfiguration(chamber22)).toBe(3)
  expect(shortestReconfiguration(chamber22, true)).toBe(Infinity)
})

it('returns an unclaimed shipment and restores the shutter after a premature dispatch', () => {
  const sim = new ChamberPhysics(chamber22)
  try {
    const { wait, walk, press, shoot, tick } = controls(sim)
    wait(1)
    walk(3, 7)
    press('DISPATCH')
    wait(6)
    expect(sim.doors.get('sight-shutter')).toBe(0)
    press('DISPATCH')
    wait(5)
    expect(sim.buttons.get('DEPOSIT')).toBe(true)
    expect(sim.doors.get('sight-shutter')).toBe(1)
    shoot('blue', 'ACCESS')
    walk(3, 5.2)
    shoot('red', 'INLET')
    walk(0.85, 12)
    sim.interact(v(-1, 0, 0))
    expect(sim.held).toBe(false)
    sim.clearPortals()
    expect(sim.funnels.segments).toHaveLength(0)
    for (let i = 0; i < 120; i++) tick(v(-4, 0, 0))
    expect(sim.player.translation().x).toBeGreaterThan(0)
  } finally {
    sim.world.free()
  }
})
it('blocks a crouching subject at the shutter and returns an early vault visitor to dispatch', () => {
  const sim = new ChamberPhysics(chamber22)
  try {
    const { walk, shoot, tick, wait } = enterBooth(sim, 'blue', [0, 0], 'BOOTH')
    shoot('blue', 'VAULT')
    for (let i = 0; i < 100; i++) tick(v(4, 0, 0), v(1, 0, 0), true, true)
    expect(sim.player.translation().x).toBeLessThan(16)
    walk(13, 6)
    cross(sim, v(0, 0, -4))
    wait(5)
    walk(26, 13)
    wait(1)
    expect(sim.doorOpen).toBe(1)
    for (let i = 0; i < 180; i++) tick(v(7, 0, 0))
    expect(sim.doorOpen).toBe(0)
    expect(sim.complete).toBe(false)
    walk(28, 15)
    walk(22, 16.6)
    walk(21.7, 16.6)
    for (let i = 0; i < 240 && sim.player.translation().x > 16; i++) tick(v(-4, 0, 0))
    wait(3)
    expect(sim.player.translation().x).toBeLessThan(16)
    expect(sim.buttons.get('DEPOSIT')).toBe(true)
    expect(sim.doors.get('exit')).toBe(0)
  } finally {
    sim.world.free()
  }
})

it('keeps service-floor shots and diagonal booth shots within the modeled sightlines', () => {
  const sim = new ChamberPhysics(chamber22)
  try {
    settleQueries(sim)
    expectOccluded(sim, ['VAULT', 'INSPECTION'], [0.5, 4, 8, 12, 15.4], 1, [4.5, 6, 7, 10, 13, 16.5])
    expectOccluded(sim, ['INLET', 'INSPECTION'], [10.35, 12, 13.5, 15.3], 5, [4.9, 6, 7.5, 9.65])
  } finally {
    sim.world.free()
  }
})

it('recovers a prism dispatched to the personnel portal through the local return field', () => {
  const sim = new ChamberPhysics(chamber22)
  try {
    const { wait, walk, shoot, press, grab, tick } = controls(sim)
    wait(1)
    walk(3, 8)
    walk(3, 5.2)
    shoot('blue', 'INLET')
    shoot('red', 'ACCESS')
    press('DISPATCH')
    wait(12)
    press('DISPATCH')
    wait(5)
    expect(sim.buttons.get('DEPOSIT')).toBe(false)
    const miss = sim.cube.translation()
    expect(miss.x).toBeLessThan(16)
    walk(3, 9)
    walk(miss.x - 1, miss.z)
    grab(0)
    sim.clearPortals()
    walk(7, 9)
    walk(6, 3)
    walk(3, 2)
    for (let i = 0; i < 240 && sim.held; i++) tick(v(), v(0.1, 1, 0).normalize(), i === 0)
    wait(5)
    expect(sim.held).toBe(false)
    expect(sim.buttons.get('DEPOSIT')).toBe(true)
    expect(sim.doors.get('sight-shutter')).toBe(1)
  } finally {
    sim.world.free()
  }
})

it.each([0.3, 0.8, 1.5, 2.5, 4])(
  'recalls a prism dispatched for %ss and reopens the shutter',
  (seconds) => {
    const sim = new ChamberPhysics(chamber22)
    try {
      const { wait, walk, press, tick } = controls(sim)
      wait(1)
      walk(3, 7)
      press('DISPATCH')
      wait(seconds)
      // 0.3 s halts the prism at the tray lip, where it can perch on the rim of DEPOSIT.
      expect(sim.cube.translation().x).toBeLessThan(seconds < 0.5 ? 10.5 : 10)
      press('DISPATCH')
      // The undelivered prism must never stay on the tray off the button: it fizzles in the
      // return field below the drop, or in the lip field if it perched at the edge.
      let fizzled = false
      for (let i = 0; i < 360 && !fizzled; i++) {
        tick()
        fizzled = sim.fizzles.some((f) => f.x < 10.5 && f.z < 4)
      }
      expect(fizzled).toBe(true)
      wait(3)
      expect(sim.buttons.get('DEPOSIT')).toBe(true)
      expect(sim.doors.get('sight-shutter')).toBe(1)
    } finally {
      sim.world.free()
    }
  },
)

it('leaves no tray surface off the deposit button where a recalled prism can strand', () => {
  const tray = chamber22.walls.find((w) => w.id === 'escrow-tray')!
  const deposit = chamber22.buttons.find((b) => b.id === 'DEPOSIT')!
  const field = chamber22.fizzlers.find((f) => f.id === 'return-field')!
  const west = tray.center[0] - tray.size[0] / 2
  // Any prism whose centre is over the tray is on DEPOSIT; anything west of the lip falls.
  expect(west + 1e-9).toBeGreaterThanOrEqual(deposit.center[0] - deposit.radius)
  // The rotated return field spans its local Y along world X, from the INLET wall to the lip.
  expect(field.center[0] - field.size[1] / 2).toBeLessThanOrEqual(0)
  expect(field.center[0] + field.size[1] / 2).toBeGreaterThanOrEqual(west - 1e-9)
})

it('occludes INLET from every reachable booth eye after the tray trim', () => {
  const sim = new ChamberPhysics(chamber22)
  try {
    settleQueries(sim)
    // Non-vacuity: the same probe sees VAULT through the open shutter from the booth.
    expect(sim.doors.get('sight-shutter')).toBe(1)
    sim.player.setTranslation(v(13, 5.9, 7), true)
    const vault = chamber22.panels.find((p) => p.id === 'VAULT')!
    expect(sim.shoot('blue', v(...vault.origin).sub(sim.eye()).normalize())).toBe(true)
    sim.clearPortals()
    const xs = Array.from({ length: 12 }, (_, i) => 10.35 + i * 0.48)
    const zs = Array.from({ length: 12 }, (_, i) => 4.33 + i * 0.48)
    expectOccluded(sim, ['INLET'], xs, 5, zs)
  } finally {
    sim.world.free()
  }
})
