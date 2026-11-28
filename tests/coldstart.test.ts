import R from '@dimforge/rapier3d-compat'
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { chamber29 } from '../src/levels/chamber29'
import { ChamberPhysics } from '../src/physics/chamber'
import { controls, expectPocketed, v } from './advanced-input'
import { enter, registrations, verifyCircuits } from './final-input'
import { coldStartSearch } from './final-search'

let sim: ChamberPhysics
beforeAll(() => R.init())
beforeEach(() => {
  sim = new ChamberPhysics(chamber29)
})
afterEach(() => sim.world.free())

it.each(registrations)('commissions the upper service with $first at $offset', ({ first, second, offset }) => {
  const { wait, walk, shoot, grab, release } = controls(sim, offset)
  wait(5)
  expect(sim.buttons.get('LIFT')).toBe(true)
  shoot(first, 'FEED')
  wait(5)
  walk(10.35, 2)
  wait(5)
  shoot(second, 'COMMISSION')
  walk(11.95, 4)
  wait(5)
  walk(6, 7)
  grab(0)
  walk(8, 8)
  release()
  wait(5)
  expect(sim.buttons.get('LIFT')).toBe(false)
  expect(sim.buttons.get('PERMIT')).toBe(true)
  walk(11, 11)
  walk(11, 13.5)
  walk(8.2, 14)
  shoot(second, 'RECEIVE')
  wait(5)
  shoot(first, 'FREIGHT')
  wait(5)
  walk(11, 13.5)
  walk(11, 11)
  walk(8, 8)
  grab(0)
  walk(11, 11)
  walk(11, 15)
  enter(sim, 'FREIGHT')
  walk(16, 14, v(0, 0, -1))
  wait(5, v(0, 0, -1))
  expect(sim.held).toBe(true)
  walk(18, 11, v(1, 0, 0))
  walk(23, 11, v(1, 0, 0))
  walk(23, 4.28)
  release()
  wait(5)
  walk(14.5, 3)
  shoot(first, 'FEED')
  wait(5)
  walk(20, 3)
  shoot(second, 'BUS')
  wait(5)
  expect(sim.buttons.get('SERVICE')).toBe(true)
  expect(sim.funnels.segments).toHaveLength(1)
  walk(25, 3)
  walk(25, 12)
  walk(34, 12)
  expect(sim.complete).toBe(true)
})
it('pockets both freight leaves', () =>
  expectPocketed(chamber29, 'freight-shutter', ['west-pocket', 'east-pocket']))

it('exhausts both gun slots, freight transfers, temporary beam contact and relay memory', () => {
  expect(coldStartSearch(chamber29).changes).toBe(4)
  for (const ban of ['commission', 'memory', 'upper-prism'] as const)
    expect(coldStartSearch(chamber29, ban).changes, ban).toBe(Infinity)
})

it('stalls an uncommissioned lift when the prism leaves the feed, and restores it locally', () => {
  const { walk, wait, grab, release } = controls(sim)
  wait(1)
  walk(6, 7)
  grab(0)
  walk(10.35, 2)
  wait(5)
  expect(sim.player.translation().y).toBeLessThan(2.1)
  expect(sim.funnels.segments).toHaveLength(0)
  expect(sim.doors.get('freight-shutter')).toBe(0)
  walk(6, 3.28)
  release()
  wait(5)
  expect(sim.buttons.get('LIFT')).toBe(true)
  expect(sim.funnels.segments).toHaveLength(1)
  expect(sim.buttons.get('PERMIT')).toBe(false)
})

it('recycles a prism offered through freight to the optical inlet', () => {
  const { walk, wait, shoot, grab, release } = controls(sim)
  wait(1)
  shoot('blue', 'FEED')
  walk(10.35, 2)
  wait(4)
  shoot('red', 'COMMISSION')
  walk(11.95, 4)
  wait(2)
  walk(6, 7)
  grab(0)
  walk(8, 8)
  release()
  wait(1)
  walk(11, 11)
  walk(11, 14)
  shoot('red', 'FREIGHT')
  walk(11, 11)
  walk(8, 8)
  grab(0)
  walk(11, 11)
  walk(11, 17.36, v(0, 0, 1))
  wait(5)
  expect(sim.held).toBe(false)
  expect(sim.cube.translation().x).toBeCloseTo(6, 1)
  expect(sim.buttons.get('LIFT')).toBe(true)
  expect(sim.buttons.get('PERMIT')).toBe(true)
  expect(sim.buttons.get('SERVICE')).toBe(false)
})

it('routes the exit and lift signals to distinct visible indicators', () => verifyCircuits(sim))

it('finds only one commissioning pair among all bare beam routes', () => {
  const routes = []
  for (const [i, a] of chamber29.panels.entries())
    for (const b of chamber29.panels.slice(i + 1)) {
      // A fresh world clears the one-shot relay between independent experiments.
      const test = new ChamberPhysics({ ...chamber29, cubes: [{ ...chamber29.cubes[0], spawn: [8, 1.45, 9] }] })
      try {
        test.gates = { blue: { panel: a, center: v(...a.origin) }, red: { panel: b, center: v(...b.origin) } }
        controls(test).wait(0.1)
        if (test.buttons.get('PERMIT')) routes.push([a.id, b.id])
        expect(test.buttons.get('SERVICE')).toBe(false)
      } finally {
        test.world.free()
      }
    }
  expect(routes).toEqual([['FEED', 'COMMISSION']])
})

it('occludes every direct lower-prism ray into the commissioning crystal', () => {
  const [laser] = chamber29.lasers!,
    [crystal] = chamber29.relays!
  const pocket = chamber29.walls.find((w) => w.id === 'west-pocket')!
  const lip = chamber29.walls.find((w) => w.id === 'retaining-wall')!
  const diagonal = (chamber29.cubes[0].size * Math.sqrt(3)) / 2
  const frontZ = lip.center[2] - lip.size[2] / 2
  // Allow the highest possible reflection and the closest point of the full
  // crystal. Every such line still meets the masonry below its upper edge.
  const startY = laser.origin[1] + diagonal,
    startZ = laser.origin[2] - diagonal
  const fraction = (frontZ - startZ) / (crystal.center[2] - crystal.radius - startZ)
  const maxY = startY + fraction * (crystal.center[1] + (crystal.height ?? 1) - startY)
  const maxX = (1 - fraction) * (laser.origin[0] + diagonal) + fraction * (crystal.center[0] + crystal.radius)
  expect(maxX).toBeLessThan(lip.center[0] + lip.size[0] / 2)
  expect(maxY).toBeLessThan(lip.center[1] + lip.size[1] / 2)
  expect(pocket.center[1] + pocket.size[1] / 2).toBeGreaterThan(lip.center[1] - lip.size[1] / 2)
})
