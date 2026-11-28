import { shortestReconfiguration } from './chamber-search'
import R from '@dimforge/rapier3d-compat'
import { beforeAll, expect, it } from 'vitest'
import { chamber31 } from '../src/levels/chamber31'
import { ChamberPhysics } from '../src/physics/chamber'
import { controls, v } from './advanced-input'
import { cross, enterBooth, expectOccluded, trials } from './singularity-input'

beforeAll(() => R.init())
it.each(trials)('completes final containment with $bank banked at $offset', ({ bank, offset }) => {
  const sim = new ChamberPhysics(chamber31)
  try {
    const { walk, wait, shoot, grab, release, partner } = enterBooth(sim, bank, offset, 'SURVEY')
    shoot(bank, 'BANK')
    wait(5)
    walk(9, 8)
    wait(5)
    shoot(partner, 'SUPPLY')
    wait(5)
    expect(sim.buttons.get('CARRIER')).toBe(true)
    expect(sim.fieldActive(chamber31.fizzlers[0])).toBe(true)
    walk(6, 6)
    wait(12)
    expect(sim.fieldActive(chamber31.fizzlers[0])).toBe(false)
    expect(sim.cube.translation().x).toBeGreaterThan(22)
    walk(7.6, 6)
    wait(5)
    expect(sim.fieldActive(chamber31.fizzlers[0])).toBe(true)
    shoot(partner, 'ACCESS')
    wait(5)
    walk(0.8, 12)
    cross(sim, v(-4, 0, 0))
    wait(5)
    walk(30, 11)
    wait(5)
    shoot(bank, 'FINAL_FEED')
    wait(5)
    walk(22, 3.4)
    grab(0)
    const east = v(1, 0, 0)
    walk(20.42, 11, east)
    release(east)
    walk(20, 13)
    wait(5)
    walk(18, 8)
    shoot(partner, 'RETURN')
    wait(5)
    expect(sim.buttons.get('FOCUS')).toBe(true)
    expect(sim.buttons.get('FINAL')).toBe(true)
    walk(19, 13)
    walk(34, 13)
    expect(sim.complete).toBe(true)
  } finally {
    sim.world.free()
  }
})

it('requires five endpoint changes and a live field cycle during delivery', () => {
  expect(shortestReconfiguration(chamber31)).toBe(5)
  expect(shortestReconfiguration(chamber31, true)).toBe(Infinity)
})

it('scrubs early freight and keeps crouch and pickup rays out of the dispatch tube', () => {
  const sim = new ChamberPhysics(chamber31)
  try {
    const { wait, walk, tick } = controls(sim)
    wait(0.5)
    walk(5, 4.6)
    for (let i = 0; i < 150; i++) tick(v(0, 0, -4), v(0, 0, -1), true, true)
    sim.interact(v().copy(sim.cube.translation()).sub(sim.eye()).normalize())
    expect(sim.held).toBe(false)
    expect(sim.player.translation().z).toBeGreaterThan(4)
    walk(6, 6)
    let scrubbed = false
    for (let i = 0; i < 600; i++) {
      tick()
      if (sim.fizzles.length) {
        scrubbed = true
        break
      }
    }
    expect(scrubbed).toBe(true)
    expect(sim.fieldActive(chamber31.fizzlers[0])).toBe(true)
    expect(sim.cube.translation().x).toBeLessThan(15.8)
    walk(8, 6)
    wait(5)
    expect(sim.doors.get('exit')).toBe(0)
  } finally {
    sim.world.free()
  }
})
it('blocks the substitute optical feed and offers a return from an early bank crossing', () => {
  const sim = new ChamberPhysics(chamber31)
  try {
    const { walk, shoot, tick, wait } = enterBooth(sim, 'blue', [0, 0], 'SURVEY')
    shoot('blue', 'BANK')
    walk(13, 6)
    cross(sim, v(0, 0, -4))
    wait(5)
    walk(30, 12)
    shoot('red', 'FINAL_FEED')
    wait(5)
    expect(sim.buttons.get('CARRIER')).toBe(false)
    walk(30, 13)
    for (let i = 0; i < 120; i++) tick(v(7, 0, 0))
    expect(sim.complete).toBe(false)
    expect(sim.doorOpen).toBe(0)
    walk(29, 13)
    walk(22, 16.6)
    walk(21.7, 16.6)
    for (let i = 0; i < 240 && sim.player.translation().x > 16; i++) tick(v(-4, 0, 0))
    wait(3)
    expect(sim.player.translation().x).toBeLessThan(16)
    expect(sim.doors.get('exit')).toBe(0)
  } finally {
    sim.world.free()
  }
})

it('keeps service-floor shots and diagonal booth shots within the modeled sightlines', () => {
  const sim = new ChamberPhysics(chamber31)
  try {
    expectOccluded(sim, ['BANK', 'RETURN', 'FINAL_FEED'], [0.5, 4, 8, 12, 15.4], 1, [4.5, 6, 7, 10, 13, 16.5])
    expectOccluded(sim, ['RETURN', 'FINAL_FEED'], [10.35, 12, 13.5, 15.3], 5, [4.9, 6, 7.5, 9.65])
  } finally {
    sim.world.free()
  }
})

it('keeps every aperture beyond pickup reach of the whole upstream cargo path', () => {
  // Even granting a zero-length first leg through either portal, a pickup ray
  // must still reach the prism on the far side within the 2.85 m hand range.
  const inlet = chamber31.funnels![0].origin
  const field = chamber31.fizzlers[0]
  const cubeRadius = (Math.sqrt(3) * chamber31.cubes[0].size) / 2
  const trackMin = [inlet[0], chamber31.cubes[0].spawn[1], inlet[2]]
  const trackMax = [field.center[0], inlet[1], inlet[2]]
  for (const panel of chamber31.panels) {
    const gaps = panel.origin.map((center, axis) => {
      const half = Math.abs(panel.right[axis]) * panel.halfWidth + Math.abs(panel.up[axis]) * panel.halfHeight
      return Math.max(0, trackMin[axis] - (center + half), center - half - trackMax[axis])
    })
    expect(Math.hypot(...gaps) - cubeRadius, panel.id).toBeGreaterThan(2.85)
  }
})
