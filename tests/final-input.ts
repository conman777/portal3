import { expect } from 'vitest'
import type { ChamberPhysics } from '../src/physics/chamber'
import { controls, shotCorners, v } from './advanced-input'

export const registrations = (['blue', 'red'] as const).flatMap((first) =>
  ([[0, 0], ...shotCorners] as const).map((offset) => ({
    first,
    second: first === 'blue' ? ('red' as const) : ('blue' as const),
    offset,
  })),
)

export function enter(sim: ChamberPhysics, id: string) {
  const panel = sim.level.panels.find((p) => p.id === id)!
  const look = v(...panel.normal).negate()
  const { tick } = controls(sim)
  for (let frame = 0; frame < 300; frame++) if (tick(look.clone().multiplyScalar(4), look)) return
  throw Error('Failed to cross ' + id)
}

export function verifyCircuits(sim: ChamberPhysics) {
  const exit = sim.level.doors[0]
  const ends = exit.wires.map((w) => v(...w.points.at(-1)!))
  for (const input of exit.requiredButtons) {
    const wires = exit.wires.filter((w) => w.buttonId === input && w.points.length >= 2)
    expect(wires.length, input).toBeGreaterThan(0)
  }
  for (const [i, p] of ends.entries()) {
    expect(Math.abs(p.x - exit.center[0])).toBeLessThan(0.1)
    expect(Math.abs(p.z - exit.center[2])).toBeGreaterThan(exit.width / 2 + 0.14)
    const signZ = exit.center[2] - exit.width / 2 - 1.12
    expect(Math.abs(p.z - signZ) > 0.72 || Math.abs(p.y - exit.center[1] - 2.12) > 0.995).toBe(true)
    for (const q of ends.slice(i + 1))
      expect(Math.max(Math.abs(p.z - q.z), Math.abs(p.y - q.y))).toBeGreaterThan(0.28)
  }
  for (const device of [...sim.level.doors.slice(1), ...(sim.level.funnels ?? []), ...(sim.level.bridges ?? [])])
    for (const input of device.requiredButtons ?? []) {
      const wire = device.wires?.find((w) => w.buttonId === input)
      expect(wire?.points.length, device.id).toBeGreaterThan(1)
      expect(wire?.indicatorNormal, device.id).toBeDefined()
    }
}
