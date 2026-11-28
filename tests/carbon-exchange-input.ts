import { place } from '../src/portal/math'
import { expect } from 'vitest'
import type { Chamber } from '../src/levels/schema'
import { controls, shotCorners, v } from './advanced-input'
import { ChamberPhysics } from '../src/physics/chamber'

export const placements = (['blue', 'red'] as const).flatMap((bank) =>
  ([[0, 0], ...shotCorners] as const).map((offset) => ({ bank, offset })),
)
export function cross(sim: ChamberPhysics, x: number, z: number) {
  const { tick } = controls(sim)
  for (let i = 0; i < 200; i++) if (tick(v(x, 0, z), v(x, 0, z).normalize())) return
  throw Error('Portal transit failed at ' + JSON.stringify(sim.player.translation()))
}

export function occluded(sim: ChamberPhysics, ids: string[], xs: number[], eyeHeights: number[], zs: number[]) {
  for (const x of xs)
    for (const eyeY of eyeHeights)
      for (const z of zs) {
        sim.player.setTranslation(v(x, eyeY - 0.8, z), true)
        for (const id of ids) {
          const p = sim.level.panels.find((p) => p.id === id)!
          for (const [dx, dy] of [[0, 0], ...shotCorners]) {
            const aim = v(...p.origin)
              .addScaledVector(v(...p.right), dx)
              .addScaledVector(v(...p.up), dy)
              .sub(sim.eye())
              .normalize()
            const hit = sim.shoot('blue', aim)
            expect(hit && sim.gates.blue?.panel.id === id, id + ' from ' + sim.eye().toArray()).toBe(false)
          }
        }
      }
}

export function exitWiring(level: Chamber) {
  const lock = level.doors[0]
  const ends = lock.requiredButtons.map((id) => {
    const runs = lock.wires.filter((w) => w.buttonId === id)
    expect(runs).toHaveLength(1)
    const points = runs[0].points
    expect(points.length).toBeGreaterThan(2)
    const [x, y, z] = points.at(-1)!
    expect(x).toBeCloseTo(lock.center[0] - 0.06, 1)
    expect(y - lock.center[1]).toBeGreaterThan(1)
    expect(z - 0.14).toBeGreaterThan(lock.center[2] + lock.width / 2)
    return z
  })
  for (let i = 0; i < ends.length; i++)
    for (const z of ends.slice(0, i)) expect(Math.abs(ends[i] - z)).toBeGreaterThan(0.5)
}

// Exercise the actual physics ray tracer on every unordered pair, including
// service pockets which the player cannot enter on foot.
export function checkPairs(level: Chamber, source: string, latched: string, live: string) {
  for (const [i, a] of level.panels.entries()) {
    for (const b of level.panels.slice(i + 1)) {
      const sim = new ChamberPhysics(level)
      try {
        sim.gates.blue = place(a, v(...a.origin), null)
        sim.gates.red = place(b, v(...b.origin), sim.gates.blue)
        const { wait } = controls(sim)
        wait(0.15)
        const names = [a.id, b.id]
        expect(sim.buttons.get(level.relays![0].id), names.join('/')).toBe(
          names.includes(source) && names.includes(latched),
        )
        expect(sim.buttons.get(level.receptacles![0].id), names.join('/')).toBe(
          names.includes(source) && names.includes(live),
        )
        if (level.funnels?.length) {
          const onRack = !!sim.funnels.at(v(...level.cubes[0].spawn))
          const onReturn = !!sim.funnels.at(v(23, 2.83, 4))
          expect(onRack, names.join('/')).toBe(names.includes('INLET') && names.includes('STOCK'))
          expect(onReturn, names.join('/')).toBe(names.includes('INLET') && names.includes('RETURN'))
        }
      } finally {
        sim.world.free()
      }
    }
  }
}
