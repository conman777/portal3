import R from '@dimforge/rapier3d-compat'
import { beforeAll, expect, it } from 'vitest'
import { chamber28 as level } from '../src/levels/chamber28'
import { ChamberPhysics } from '../src/physics/chamber'
import { search } from './carbon-exchange-search'
import { controls, v, expectPocketed } from './advanced-input'
import { placements, occluded, exitWiring, checkPairs } from './carbon-exchange-input'

beforeAll(() => R.init())
it.each(placements)('returns the weight with $bank at $offset', ({ bank, offset }) => {
  const sim = new ChamberPhysics(level)
  try {
    const other = bank === 'red' ? 'blue' : 'red'
    const { wait, shoot, walk, press, tick } = controls(sim, offset)
    wait(5)
    shoot(bank, 'INLET')
    wait(5)
    walk(4.5, 12.1)
    shoot(other, 'STOCK')
    wait(10)
    expect(sim.cube.translation().x, JSON.stringify(sim.cube.translation())).toBeLessThan(24.5)
    expect(sim.cube.translation().y).toBeCloseTo(5.365, 1)
    for (let i = 0; i < 100 && sim.player.translation().z > 10.25; i++) tick(v(0, 0, -4))
    for (let i = 0; i < 1600 && sim.player.translation().x < 29; i++) tick()
    for (let i = 0; i < 120 && sim.player.translation().z < 11.65; i++) tick(v(0, 0, 5))
    expect(sim.player.translation().x).toBeGreaterThan(sim.cube.translation().x + 4)
    walk(30.6, 12.6)
    wait(5)
    press('REVERSE')
    wait(5)
    expect(sim.cube.translation().y).toBeCloseTo(5.365, 1)
    walk(28, 13.1)
    shoot(other, 'RETURN')
    wait(5)
    expect(sim.cube.translation().y).toBeCloseTo(5.365, 1)
    walk(33.6, 12.9)
    press('RELEASE')
    wait(20)
    expect(sim.buttons.get('RECEIVED'), JSON.stringify(sim.cube.translation())).toBe(true)
    walk(32, 13)
    walk(31, 15.4)
    walk(30, 18.7)
    shoot(bank, 'INSPECT')
    wait(5)
    shoot(other, 'REFERENCE')
    wait(5)
    expect(sim.buttons.get('REFERENCE')).toBe(true)
    shoot(other, 'CONTACT')
    wait(5)
    expect(sim.doorOpen).toBe(1)
    walk(34, 17)
    walk(38, 17)
    expect(sim.complete).toBe(true)
  } finally {
    sim.world.free()
  }
})
it('retracts the customs leaves into masonry', () =>
  expectPocketed(level, 'customs', ['console-north', 'console-south']))

it('exhausts cheaper configurations, a missed catch and a rider who stays behind', () => {
  expect(search(level).minimum).toBe(4)
  expect(search(level, { forbidCatch: true }).minimum).toBe(Infinity)
  expect(search(level, { forbidRide: true }).minimum).toBe(Infinity)
  expect(search(level, { forbidReversal: true }).minimum).toBe(Infinity)
})

it('hides the stock address from the far operating station', () => {
  const sim = new ChamberPhysics(level)
  try {
    occluded(sim, ['STOCK'], [26.8, 28, 31, 34, 35.5], [6.15, 6.7, 7.7], [7.8, 10, 13, 17, 21])
  } finally {
    sim.world.free()
  }
})
it('keeps a crouching visitor and reaching hands behind the stock grille', () => {
  const sim = new ChamberPhysics(level)
  try {
    sim.player.setTranslation(v(35.1, 6.5, 4), true)
    sim.cube.setTranslation(v(33.45, 6.75, 4), true)
    controls(sim).wait(0.025) // refresh the broad phase after positioning both bodies
    expect(v().copy(sim.cube.translation()).distanceTo(sim.eye())).toBeLessThan(2.85)
    sim.interact(v().copy(sim.cube.translation()).sub(sim.eye()).normalize())
    expect(sim.held).toBe(false)
    // With the main tube directed through STOCK, even the suspended visitor
    // cannot follow the weight out of the service pocket.
    const { shoot, tick, wait } = controls(sim)
    sim.player.setTranslation(v(4.5, 5.9, 12.1), true)
    wait(0.1)
    shoot('blue', 'INLET')
    shoot('red', 'STOCK')
    sim.player.setTranslation(v(35.1, 6.13, 4), true)
    for (let i = 0; i < 240; i++) tick(v(-4, 0, 0), v(-1, 0, 0), false, true)
    expect(sim.player.translation().x).toBeGreaterThan(34.4)
  } finally {
    sim.world.free()
  }
})
it('recirculates a prematurely released weight without opening customs', () => {
  const sim = new ChamberPhysics(level)
  try {
    const { wait, walk, shoot, press } = controls(sim)
    wait(1)
    walk(4.5, 12.1)
    shoot('red', 'INLET')
    shoot('blue', 'STOCK')
    wait(10)
    sim.player.setTranslation(v(33.6, 5.9, 12.9), true)
    wait(1)
    press('RELEASE')
    wait(5)
    expect(sim.cube.translation().y).toBeCloseTo(5.365, 1)
    walk(30.6, 12.6)
    press('REVERSE')
    wait(6)
    expect(sim.cube.translation().x).toBeGreaterThan(30)
    expect(sim.doors.get('customs')).toBe(0)
  } finally {
    sim.world.free()
  }
})
it('terminates each exit circuit at its own visible lamp', () => exitWiring(level))

it('checks the physical circuit outputs of every candidate portal pair', () =>
  checkPairs(level, 'INSPECT', 'REFERENCE', 'CONTACT'))

it('stops a rewind on the stock grille before the weight reaches the side catch', () => {
  const sim = new ChamberPhysics(level)
  try {
    const { wait, walk, shoot } = controls(sim)
    wait(1)
    walk(4.5, 12.1)
    shoot('blue', 'INLET')
    shoot('red', 'STOCK')
    wait(0.6)
    expect(sim.cube.translation().x).toBeLessThan(31)
    // Grant the far switch early to isolate the strongest direct-return shortcut.
    sim.buttons.set('REVERSE', true)
    wait(12)
    expect(sim.cube.translation().x).toBeGreaterThan(33)
    expect(sim.cube.translation().x).toBeLessThan(34)
    expect(sim.buttons.get('RECEIVED')).toBe(false)
  } finally {
    sim.world.free()
  }
})
