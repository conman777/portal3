import { expect } from 'vitest'
import type { ChamberPhysics } from '../src/physics/chamber'
import { controls, shotCorners, v } from './advanced-input'
import type { ColorKey } from '../src/portal/math'

export const trials = (['blue', 'red'] as const).flatMap((bank) =>
  ([[0, 0], ...shotCorners] as const).map((offset) => ({ bank, offset })),
)

export function cross(sim: ChamberPhysics, move: ReturnType<typeof v>) {
  const { tick } = controls(sim)
  for (let i = 0; i < 180; i++) if (tick(move)) return
  throw Error('No transit at ' + JSON.stringify(sim.player.translation()))
}

export function enterBooth(sim: ChamberPhysics, bank: ColorKey, offset: readonly [number, number], booth: string) {
  const input = controls(sim, offset)
  const partner = bank === 'blue' ? 'red' : 'blue'
  sim.clearPortals()
  input.wait(5)
  input.walk(1, 7)
  input.shoot(bank, 'ACCESS')
  input.wait(5)
  input.tick(v(), v(0, 0, 1), true)
  input.wait(0.18)
  input.shoot(partner, booth)
  input.wait(5)
  input.walk(0.8, 12)
  cross(sim, v(-4, 0, 0))
  input.walk(13, 7)
  input.wait(5)
  expect(sim.player.translation().y).toBeGreaterThan(5)
  return { ...input, partner } as const
}

// Sample actual Rapier sight rays from a grid of standing, crouching and jumping eyes.
// These adversarial fixtures include positions right up to the bordering glass.
export function expectOccluded(sim: ChamberPhysics, panels: string[], xs: number[], feet: number, zs: number[]) {
  for (const x of xs)
    for (const z of zs)
      for (const eyeHeight of [1.15, 1.7, 2.7]) {
        sim.player.setTranslation(v(x, feet + eyeHeight - 0.8, z), true)
        for (const id of panels) {
          const target = sim.level.panels.find((p) => p.id === id)!
          for (const [dx, dy] of [[0, 0], ...shotCorners]) {
            const look = v(...target.origin)
              .addScaledVector(v(...target.right), dx)
              .addScaledVector(v(...target.up), dy)
              .sub(sim.eye())
              .normalize()
            const hit = sim.shoot('blue', look)
            expect(hit && sim.gates.blue?.panel.id === id, id + ' visible from ' + sim.eye().toArray()).toBe(false)
          }
        }
      }
}
