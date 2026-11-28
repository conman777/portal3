import { place } from '../src/portal/math'
import { freightSearch } from './freight-search'
import R from '@dimforge/rapier3d-compat'
import { beforeAll, expect, it } from 'vitest'
import { chamber23 } from '../src/levels/chamber23'
import { ChamberPhysics } from '../src/physics/chamber'
import { controls, v } from './advanced-input'
import { cross, expectOccluded, trials } from './singularity-input'

beforeAll(() => R.init())
it.each(trials)('takes the lower control position with $bank at $offset', ({ bank, offset }) => {
  const sim = new ChamberPhysics(chamber23)
  try {
    const other = bank === 'red' ? 'blue' : 'red'
    const { walk, shoot, wait, grab, release, tick } = controls(sim, offset)
    wait(5)
    shoot(bank, 'DISPATCH')
    wait(5)
    shoot(other, 'QUAY')
    wait(5)
    grab(0)
    walk(0.75, 13, v(-1, 0, 0))
    for (let i = 0; i < 160; i++) if (tick(v(-4, 0, 0), v(-1, 0, 0))) break
    expect(sim.player.translation().x).toBeGreaterThan(8)
    wait(5, v(0, 0, -1))
    walk(11, 6, v(0, 0, -1))
    walk(15.4, 6, v(1, 0, 0))
    release(v(1, 0, 0))
    wait(5)
    expect(sim.cube.translation().y).toBeGreaterThan(5)
    expect(sim.buttons.get('WEIGHT')).toBe(false)
    walk(15.4, 7.15)
    walk(22, 7.15)
    walk(23, 4)
    shoot(bank, 'CONTROL')
    wait(5)
    walk(21, 7.15)
    walk(11, 7.15)
    walk(11, 17.2)
    cross(sim, v(0, 0, 4))
    wait(5)
    walk(37, 7.8)
    wait(5)
    walk(35, 7.9)
    walk(33, 6)
    walk(20.7, 6)
    wait(5)
    expect(sim.buttons.get('WEIGHT')).toBe(true)
    expect(sim.bridges.segments).toHaveLength(0)
    walk(32, 6)
    wait(5)
    expect(sim.bridges.segments.length).toBeGreaterThan(0)
    expect(sim.buttons.get('WEIGHT')).toBe(true)
    shoot(bank, 'LAMP')
    wait(5)
    shoot(other, 'CONTACT')
    wait(5)
    expect(sim.doorOpen).toBe(1)
    walk(32, 12)
    walk(42, 12)
    expect(sim.complete).toBe(true)
  } finally {
    sim.world.free()
  }
})

it('exhausts all cheaper portal pairs and the insight-forbidden state space', () => {
  expect(freightSearch(chamber23)).toBe(3)
  expect(freightSearch(chamber23, true)).toBe(Infinity)
})

it('isolates the control and lamp targets from the upper shipping floor', () => {
  const sim = new ChamberPhysics(chamber23)
  try {
    expectOccluded(sim, ['CONTROL', 'LAMP', 'CONTACT', 'INSPECT'], [0.4, 4, 7.6], 5, [1, 4, 8, 10.5, 13, 17.5])
    expectOccluded(sim, ['LAMP', 'CONTACT', 'INSPECT'], [8.5, 12, 17, 22, 25.5], 5, [1, 3, 4.5, 6, 10, 17.5])
  } finally {
    sim.world.free()
  }
})

it('returns an early inspector to the upper quay after an empty cut', () => {
  const sim = new ChamberPhysics(chamber23)
  try {
    const { walk, wait, shoot } = controls(sim)
    wait(1)
    shoot('blue', 'DISPATCH')
    shoot('red', 'QUAY')
    walk(2, 15.4)
    walk(0.8, 15.4)
    walk(0.8, 13)
    cross(sim, v(-4, 0, 0))
    walk(11, 6)
    walk(22, 6)
    walk(23, 4)
    shoot('blue', 'CONTROL')
    walk(22, 6)
    walk(11, 6)
    walk(11, 17.2)
    cross(sim, v(0, 0, 4))
    walk(37, 7.8)
    wait(3)
    walk(33, 6)
    walk(20.7, 6)
    wait(5)
    expect(sim.bridges.segments).toHaveLength(0)
    expect(sim.buttons.get('WEIGHT')).toBe(false)
    sim.clearPortals()
    walk(33, 6)
    expect(sim.bridges.segments.length).toBeGreaterThan(0)
    walk(36, 10)
    walk(38, 10.5)
    const { tick } = controls(sim)
    for (let i = 0; i < 200 && sim.player.translation().y < 7; i++) tick(v(0, 0, -3))
    wait(2)
    expect(sim.player.translation().y).toBeGreaterThan(5)
    walk(38.5, 4)
    for (let i = 0; i < 160 && sim.player.translation().x > 36.7; i++) tick(v(-4, 0, 0))
    tick(v(-4, 0, 0), v(-1, 0, 0), true)
    for (let i = 0; i < 75; i++) tick(v(-4, 0, 0))
    walk(26.65, 4)
    for (let i = 0; i < 90; i++) tick(v(), v(-1, 0, 0), false, true)
    shoot('red', 'QUAY')
    shoot('blue', 'CONTROL')
    walk(39.2, 4)
    cross(sim, v(4, 0, 0))
    wait(1)
    expect(sim.player.translation().x).toBeLessThan(13)
    shoot('blue', 'DISPATCH')
    walk(11, 17.2)
    cross(sim, v(0, 0, 4))
    wait(1)
    expect(sim.player.translation().x).toBeLessThan(8)
    const cargo = sim.cube.translation()
    walk(cargo.x + 1, cargo.z)
    controls(sim).grab(0)
  } finally {
    sim.world.free()
  }
})

it('keeps the caught load outside hand reach through the underpass viewing pane', () => {
  const sim = new ChamberPhysics(chamber23)
  try {
    sim.player.setTranslation(v(19.6, 1.9, 6), true)
    sim.cube.setTranslation(v(17, 5.61, 6), true)
    const { tick, wait } = controls(sim)
    wait(2)
    for (let i = 0; i < 200; i++) {
      const look = v().copy(sim.cube.translation()).sub(sim.eye()).normalize()
      sim.interact(look)
      expect(sim.held).toBe(false)
      tick(v(-4, 0, 0), look, i % 60 === 0, i > 100)
    }
    expect(sim.player.translation().x).toBeGreaterThan(19)
    expect(sim.cube.translation().y).toBeGreaterThan(5)
    expect(sim.doorOpen).toBe(0)
  } finally {
    sim.world.free()
  }
})

it('retains support over the well for every pair until the inverted contact changes', () => {
  const sim = new ChamberPhysics(chamber23)
  try {
    const { wait } = controls(sim)
    sim.cube.setTranslation(v(17, 5.6, 6), true)
    wait(1)
    for (const [i, a] of chamber23.panels.entries()) {
      for (const b of chamber23.panels.slice(i + 1)) {
        sim.gates.blue = place(a, v(...a.origin), null)
        sim.gates.red = place(b, v(...b.origin), sim.gates.blue)
        wait(0.15)
        const span = sim.bridges.segments[0]
        expect(span.start.x).toBeLessThan(15.4)
        expect(span.end.x).toBeGreaterThan(18.6)
        expect(sim.cube.translation().y).toBeGreaterThan(5)
        expect(sim.buttons.get('CLEAR')).toBe([a.id, b.id].sort().join('/') === 'CONTACT/LAMP')
      }
    }
  } finally {
    sim.world.free()
  }
})
