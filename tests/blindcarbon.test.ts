import R from '@dimforge/rapier3d-compat'
import { beforeAll, expect, it } from 'vitest'
import { chamber27 as level } from '../src/levels/chamber27'
import { ChamberPhysics } from '../src/physics/chamber'
import { search } from './carbon-exchange-search'
import { controls, v } from './advanced-input'
import { cross, placements, occluded, exitWiring, checkPairs } from './carbon-exchange-input'

beforeAll(() => R.init())
it.each(placements)('files both copies with $bank at $offset', ({ bank, offset }) => {
  const sim = new ChamberPhysics(level)
  try {
    const other = bank === 'red' ? 'blue' : 'red'
    const { wait, shoot, walk, grab, release } = controls(sim, offset)
    wait(5)
    walk(6, 12)
    shoot(bank, 'HOME')
    wait(5)
    walk(6, 21)
    // Step down the inside edge of the return shaft, clear of the launch pad.
    walk(12.7, 21)
    wait(5)
    walk(12.7, 17)
    walk(3, 11)
    shoot(other, 'TRANSFER')
    wait(5)
    grab(0)
    const west = v(-1, 0, 0)
    walk(0.85, 9, west)
    cross(sim, -4, 0)
    walk(27, 12, west)
    release(west)
    wait(5)
    walk(18, 10.6)
    shoot(other, 'FREIGHT')
    wait(5)
    walk(sim.cube.translation().x, sim.cube.translation().z + 1.1)
    grab(0)
    const east = v(1, 0, 0)
    walk(31.42, 12, east)
    release(east)
    wait(5)
    expect(sim.buttons.get('DELIVERED')).toBe(true)
    walk(24, 17.3)
    shoot(bank, 'LAMP')
    wait(5)
    shoot(other, 'CARBON')
    wait(5)
    expect(sim.buttons.get('COPY')).toBe(true)
    shoot(other, 'ORIGINAL')
    wait(5)
    expect(sim.doorOpen).toBe(1)
    walk(28, 18)
    walk(34, 18)
    expect(sim.complete).toBe(true)
  } finally {
    sim.world.free()
  }
})

it('exhausts cheaper configurations and the unbanked return route', () => {
  expect(search(level).minimum).toBe(4)
  expect(search(level, { forbidBank: true }).minimum).toBe(Infinity)
})

it('delivers from a wrongly banked freight address and returns locally to retry', () => {
  const sim = new ChamberPhysics(level)
  try {
    const { walk, wait, shoot, grab, release, tick } = controls(sim)
    wait(5)
    walk(6, 3)
    shoot('blue', 'FREIGHT')
    walk(6, 21)
    walk(12.7, 21)
    wait(5)
    walk(12.7, 17)
    walk(3, 11)
    shoot('red', 'TRANSFER')
    grab(0)
    walk(0.58, 9, v(-1, 0, 0))
    release(v(-1, 0, 0))
    wait(5)
    expect(sim.buttons.get('DELIVERED')).toBe(true)
    const home = level.panels.find((p) => p.id === 'HOME')!
    expect(
      sim.shoot(
        'blue',
        v(...home.origin)
          .sub(sim.eye())
          .normalize(),
      ),
    ).toBe(false)
    expect(sim.player.translation().y).toBeLessThan(2)
    expect(sim.doorOpen).toBe(0)
    walk(12.7, 17)
    walk(12.7, 21)
    for (let i = 0; i < 180 && sim.player.translation().y < 6.95; i++) tick(v(-4, 0, 0))
    for (let i = 0; i < 160 && sim.player.translation().x > 6; i++) tick(v(-4, 0, 0))
    wait(5)
    expect(sim.player.translation().y).toBeGreaterThan(6.8)
    walk(6, 12)
    shoot('blue', 'HOME')
    walk(6, 21)
    walk(12.7, 21)
    wait(5)
    walk(12.7, 17)
    walk(0.85, 9)
    cross(sim, -4, 0)
    walk(27, 12)
    wait(5)
    expect(sim.player.translation().y).toBeGreaterThan(5.8)
    expect(sim.buttons.get('DELIVERED')).toBe(true)
  } finally {
    sim.world.free()
  }
})

it('occludes gallery addresses at the lower desk and the freight aperture', () => {
  const sim = new ChamberPhysics(level)
  try {
    occluded(
      sim,
      ['HOME', 'LAMP', 'CARBON', 'ORIGINAL'],
      [0.5, 7, 13.4],
      [2.15, 2.7, 3.7],
      [1, 2.8, 4, 9, 13, 18, 21],
    )
    occluded(sim, ['HOME', 'LAMP', 'CARBON', 'ORIGINAL'], [30.5, 31.4], [5.75, 6.7, 7.6], [4.4, 5, 5.6])
  } finally {
    sim.world.free()
  }
})
it('scrubs a carried block on the pedestrian return', () => {
  const sim = new ChamberPhysics(level)
  try {
    const { grab, walk, wait } = controls(sim)
    sim.player.setTranslation(v(3, 1.9, 10.2), true)
    wait(1)
    grab(0)
    walk(11.5, 1.5, v(1, 0, 0))
    walk(17, 1.5, v(1, 0, 0))
    wait(5)
    expect(sim.held).toBe(false)
    expect(sim.cube.translation().x).toBeCloseTo(3, 1)
    expect(sim.buttons.get('DELIVERED')).toBe(false)
  } finally {
    sim.world.free()
  }
})
it('terminates each exit circuit at its own visible lamp', () => exitWiring(level))

it('offers both remote addresses through the same window at all five aim points', () => {
  const sim = new ChamberPhysics(level)
  try {
    const { walk, wait } = controls(sim)
    wait(1)
    walk(6, 10)
    for (const { bank, offset } of placements.filter((p) => p.bank === 'blue')) {
      const { shoot } = controls(sim, offset)
      shoot(bank, 'HOME')
      shoot(bank, 'FREIGHT')
    }
  } finally {
    sim.world.free()
  }
})

it('checks the physical circuit outputs of every candidate portal pair', () =>
  checkPairs(level, 'LAMP', 'CARBON', 'ORIGINAL'))
