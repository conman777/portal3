import { expect } from 'vitest'
import type { ColorKey } from '../src/portal/math'
import type { ChamberPhysics } from '../src/physics/chamber'
import { controls, shotCorners, v } from './advanced-input'

export const assignments = (['blue', 'red'] as const).flatMap((first) =>
  ([[0, 0], ...shotCorners] as const).map((offset) => ({
    first,
    other: first === 'blue' ? ('red' as const) : ('blue' as const),
    offset,
  })),
)

export function traverse(sim: ChamberPhysics, id: string) {
  const p = sim.level.panels.find((panel) => panel.id === id)!
  const normal = v(...p.normal),
    pos = v(...p.origin).addScaledVector(normal, 0.85)
  const input = controls(sim)
  input.walk(pos.x, pos.z, normal.clone().negate())
  for (let i = 0; i < 180; i++) if (input.tick(normal.clone().multiplyScalar(-4), normal.clone().negate())) return
  throw Error('Transit failed at ' + id)
}
export function exitWires(sim: ChamberPhysics) {
  const door = sim.level.doors[0],
    ends = door.wires.map((w) => v(...w.points.at(-1)!))
  for (const id of door.requiredButtons)
    expect(door.wires.some((w) => w.buttonId === id && w.points.length >= 2)).toBe(true)
  // The rotated exit placard sits on the north side of each chamberlock.
  const placardZ = door.center[2] - door.width / 2 - 1.12
  const placardY = door.center[1] + 2.12
  for (const [i, end] of ends.entries()) {
    expect(Math.abs(end.z - placardZ) > 0.58 + 0.14 || Math.abs(end.y - placardY) > 0.855 + 0.14).toBe(true)
    for (const other of ends.slice(0, i))
      expect(Math.max(Math.abs(end.z - other.z), Math.abs(end.y - other.y))).toBeGreaterThan(0.28)
  }
  for (const machine of [...sim.level.doors.slice(1), ...(sim.level.funnels ?? []), ...(sim.level.bridges ?? [])])
    for (const id of machine.requiredButtons ?? [])
      expect(machine.wires?.some((w) => w.buttonId === id && w.points.length >= 2 && w.indicatorNormal)).toBe(true)
}

export function stagedControls(sim: ChamberPhysics, offset: readonly [number, number]) {
  const input = controls(sim, offset)
  return {
    ...input,
    shoot(color: ColorKey, panel: string) {
      input.shoot(color, panel)
      input.wait(5)
    },
  }
}
