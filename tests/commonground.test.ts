import { commonGroundSearch } from './sector-c-search'
import R from '@dimforge/rapier3d-compat'
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { chamber25 } from '../src/levels/chamber25'
import { ChamberPhysics } from '../src/physics/chamber'
import { controls, expectPocketed, v } from './advanced-input'
import { assignments, exitWires, stagedControls, traverse } from './sector-c-input'

let sim: ChamberPhysics
beforeAll(() => R.init())
beforeEach(() => {
  sim = new ChamberPhysics(chamber25)
})
afterEach(() => sim.world.free())

it.each(assignments)('maintains both contacts with $first first at $offset', ({ first, other, offset }) => {
  const { walk, shoot, grab, release, wait } = stagedControls(sim, offset)
  wait(5)
  shoot(first, 'ENTRY')
  walk(6, 2.3)
  shoot(other, 'GALLERY')
  traverse(sim, 'ENTRY')
  wait(5)
  walk(14, 14.5)
  shoot(first, 'FEED')
  traverse(sim, 'GALLERY')
  walk(19.6, 13)
  wait(5)
  expect(sim.buttons.get('INLINE')).toBe(true)
  walk(19.8, 3.5)
  grab(0)
  walk(19.8, 6.3, v(0, 0, 1))
  release(v(0, 0, 1))
  walk(23.5, 0.7)
  shoot(other, 'RETURN')
  wait(5)
  expect(sim.buttons.get('INLINE')).toBe(false)
  expect(sim.buttons.get('RETURN-LIGHT')).toBe(true)
  walk(18.4, 4)
  walk(18.4, 9.6)
  walk(19.8, 9.6)
  grab(0)
  traverse(sim, 'FEED')
  walk(28, 12, v(0, 0, -1))
  wait(5, v(0, 0, -1))
  walk(28, 9.7, v(0, 0, -1))
  release(v(0, 0, -1))
  wait(5)
  expect(sim.buttons.get('INLINE')).toBe(true)
  expect(sim.buttons.get('RETURN-LIGHT')).toBe(true)
  walk(31.5, 15.4)
  shoot(first, 'LOCK')
  traverse(sim, 'RETURN')
  walk(35.2, 6)
  wait(5)
  walk(35.2, 13)
  walk(38.2, 13)
  wait(5)
  expect(sim.gates).toEqual({ blue: null, red: null })
  walk(42, 13)
  expect(sim.complete).toBe(true)
})
it('pockets the shutter and separates the exit indicators', () => {
  expectPocketed(chamber25, 'contact-shutter', ['lock-left-pocket', 'lock-right-pocket'])
  exitWires(sim)
})

it('exhausts portal configurations and bounds the unported upstream reflection', () => {
  expect(commonGroundSearch(chamber25, false).changes).toBe(3)
  expect(commonGroundSearch(chamber25, true).changes).toBe(Infinity)
})

it('excludes every part of every panel beyond two consecutive sight ports', () => {
  const ports = chamber25.glass.filter((g) => g.passesPortalShots)
  for (let room = 0; room <= 4; room++)
    for (const p of chamber25.panels) {
      const dest = Math.min(4, Math.floor(p.origin[0] / 8))
      if (Math.abs(room - dest) < 2) continue
      const right = dest > room
      const first = ports[right ? dest - 2 : dest + 1],
        last = ports[right ? dest - 1 : dest]
      const misses = []
      for (const a of [-0.5, 0.5])
        for (const b of [-0.5, 0.5])
          for (const edge of [-1, 1]) {
            const z1 = first.center[2] + a * first.size[2],
              z2 = last.center[2] + b * last.size[2]
            const x = p.origin[0] + p.right[0] * p.halfWidth * edge
            const z = p.origin[2] + p.right[2] * p.halfWidth * edge
            misses.push(z2 + ((z2 - z1) * (x - last.center[0])) / (last.center[0] - first.center[0]) - z)
          }
      expect(Math.min(...misses) > 0 || Math.max(...misses) < 0, room + ' to ' + p.id).toBe(true)
    }
})

it('blocks hand reach through the optical partition and shots out of the exit vestibule', () => {
  const { wait } = controls(sim)
  sim.player.setTranslation(v(23.52, 1.9, 11), true)
  sim.cube.setTranslation(v(24.84, 1.43, 11), true)
  wait(0.4)
  sim.interact(v().copy(sim.cube.translation()).sub(sim.eye()).normalize())
  expect(sim.held).toBe(false)
  for (const x of [37.9, 39, 39.6])
    for (const z of [8.8, 11, 13, 15.6]) {
      sim.player.setTranslation(v(x, 1.9, z), true)
      for (const p of chamber25.panels)
        expect(
          sim.shoot(
            'blue',
            v(...p.origin)
              .sub(sim.eye())
              .normalize(),
          ),
          p.id,
        ).toBe(false)
    }
})
