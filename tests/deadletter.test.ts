import { place } from '../src/portal/math'
import { freightSearch } from './freight-search'
import R from '@dimforge/rapier3d-compat'
import { beforeAll, expect, it } from 'vitest'
import { chamber24 } from '../src/levels/chamber24'
import { ChamberPhysics } from '../src/physics/chamber'
import { controls, expectPocketed, v } from './advanced-input'
import { cross, expectOccluded, trials } from './singularity-input'

beforeAll(() => R.init())
it.each(trials)('recalls and delivers the letter with $bank at $offset', ({ bank, offset }) => {
  const sim = new ChamberPhysics(chamber24)
  try {
    const other = bank === 'red' ? 'blue' : 'red'
    const { walk, shoot, wait, grab, release, press } = controls(sim, offset)
    wait(5)
    walk(2, 15)
    shoot(bank, 'TRACTOR')
    wait(5)
    walk(2, 7)
    shoot(other, 'SLOT')
    wait(5)
    walk(5, 7)
    press('RECALL')
    wait(16)
    press('RECALL')
    wait(5)
    expect(sim.cube.translation().x).toBeLessThan(6)
    walk(10, 18.9)
    shoot(bank, 'SORT')
    wait(5)
    walk(7, 13.7)
    const cargo = sim.cube.translation()
    walk(cargo.x + 1.1, cargo.z)
    grab(0)
    walk(10, 13.6, v(0, 0, -1))
    release(v(0, 0, -1))
    wait(5)
    walk(12, 15)
    shoot(other, 'DESK')
    wait(5)
    expect(sim.buttons.get('MANIFEST')).toBe(true)
    expect(sim.doors.get('freight')).toBe(1)
    walk(10, 13.5)
    grab(0)
    walk(12, 12.8, v(1, 0, 0))
    walk(21, 12.8, v(1, 0, 0))
    wait(5, v(1, 0, 0))
    expect(sim.buttons.get('MANIFEST')).toBe(true)
    walk(28.4, 12.7, v(1, 0, 0))
    release(v(1, 0, 0))
    wait(5)
    walk(24, 13)
    shoot(bank, 'WEIGH')
    wait(5)
    shoot(other, 'STAMP')
    wait(5)
    expect(sim.doorOpen).toBe(1)
    walk(31.5, 14.5)
    walk(32, 13)
    walk(36, 13)
    expect(sim.complete).toBe(true)
  } finally {
    sim.world.free()
  }
})

it('pockets both freight leaves', () => expectPocketed(chamber24, 'freight', ['north-pocket', 'south-pocket']))

it('exhausts all cheaper portal pairs and the insight-forbidden state space', () => {
  expect(freightSearch(chamber24)).toBe(4)
  expect(freightSearch(chamber24, true)).toBe(Infinity)
})

it('keeps the freight optics behind the closed shutter and partition', () => {
  const sim = new ChamberPhysics(chamber24)
  try {
    expectOccluded(
      sim,
      ['WEIGH', 'STAMP', 'UNCLAIMED'],
      [0.5, 4, 9, 13, 16.2],
      1,
      [0.5, 3, 5.6, 8, 10.7, 12, 13.3, 15.7, 19.3],
    )
    expectOccluded(sim, ['WEIGH', 'STAMP', 'UNCLAIMED'], [5, 12, 16.4], 2.5, [2, 3.5, 4.7])
  } finally {
    sim.world.free()
  }
})

it('rejects a crouching subject at the sorting duct and a pickup through its eastern window', () => {
  const sim = new ChamberPhysics(chamber24)
  try {
    const { walk, shoot, tick, wait } = controls(sim)
    wait(1)
    walk(2, 7)
    shoot('blue', 'SLOT')
    shoot('red', 'DESK')
    walk(0.8, 12)
    cross(sim, v(-4, 0, 0))
    for (let i = 0; i < 200; i++) tick(v(4, 0, 0), v(1, 0, 0), false, true)
    expect(sim.player.translation().x).toBeLessThan(4.3)
    sim.interact(v().copy(sim.cube.translation()).sub(sim.eye()).normalize())
    expect(sim.held).toBe(false)
    sim.player.setTranslation(v(22, 1.9, 5.5), true)
    sim.interact(v().copy(sim.cube.translation()).sub(sim.eye()).normalize())
    expect(sim.held).toBe(false)
  } finally {
    sim.world.free()
  }
})

it('recovers from a misaddressed recall without opening freight early', () => {
  const sim = new ChamberPhysics(chamber24)
  try {
    const { walk, shoot, press, wait } = controls(sim)
    wait(1)
    walk(2, 15)
    shoot('blue', 'TRACTOR')
    walk(8, 14)
    shoot('red', 'INSPECTION')
    walk(5, 7)
    press('RECALL')
    wait(12)
    expect(sim.cube.translation().x).toBeCloseTo(22)
    expect(sim.doors.get('freight')).toBe(0)
    walk(2, 7)
    shoot('red', 'SLOT')
    wait(15)
    expect(sim.cube.translation().x).toBeLessThan(5)
    expect(sim.buttons.get('MANIFEST')).toBe(false)
  } finally {
    sim.world.free()
  }
})

it('closes the lock before the operator can sprint off the delivery scale', () => {
  const sim = new ChamberPhysics(chamber24)
  try {
    // Isolate the exit attack after sorting, with the prism still in its rack.
    sim.buttons.set('MANIFEST', true)
    sim.player.setTranslation(v(24, 1.9, 13), true)
    const { wait, walk, shoot, tick } = controls(sim)
    wait(1)
    shoot('blue', 'WEIGH')
    shoot('red', 'STAMP')
    walk(30, 12.7)
    wait(5)
    expect(sim.doorOpen).toBe(1)
    for (let i = 0; i < 240; i++) tick(v(6, 0, 0))
    expect(sim.doorOpen).toBe(0)
    expect(sim.player.translation().x).toBeLessThan(34)
    expect(sim.complete).toBe(false)
  } finally {
    sim.world.free()
  }
})

it('checks every alternate portal pair against the resting prism and sealed mail slot', () => {
  for (const [i, a] of chamber24.panels.entries()) {
    for (const b of chamber24.panels.slice(i + 1)) {
      const sim = new ChamberPhysics(chamber24)
      try {
        const { wait } = controls(sim)
        sim.gates.blue = place(a, v(...a.origin), null)
        sim.gates.red = place(b, v(...b.origin), sim.gates.blue)
        sim.buttons.set('RECALL', true)
        wait(1)
        const key = [a.id, b.id].sort().join('/')
        expect(sim.buttons.get('STAMPED'), key).toBe(key === 'STAMP/WEIGH')
        expect(sim.buttons.get('MANIFEST'), key).toBe(false)
        expect(sim.cube.translation().x < 21, key).toBe(key === 'SLOT/TRACTOR')
      } finally {
        sim.world.free()
      }
    }
  }
})
