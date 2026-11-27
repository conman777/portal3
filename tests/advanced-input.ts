import { Vector3 } from 'three'
import { expect } from 'vitest'
import { ChamberPhysics, STEP } from '../src/physics/chamber'
import type { ColorKey } from '../src/portal/math'

export const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export function controls(sim: ChamberPhysics) {
  const forward = v(0, 0, 1)
  function tick(move = v(), look = forward, jump = false, crouch = false) {
    const warp = sim.step({ move, look, jump, crouch })
    if (sim.playerReset || sim.laserFatality) throw Error('Subject lost')
    return warp
  }
  function wait(seconds: number, look = forward) {
    for (let i = 0; i < Math.round(seconds / STEP); i++) tick(v(), look)
  }
  function walk(x: number, z: number, look = forward) {
    for (let i = 0; i < 900; i++) {
      const pos = sim.player.translation(),
        delta = v(x - pos.x, 0, z - pos.z)
      const distance = delta.length()
      if (distance < 0.045) {
        wait(0.15, look)
        return
      }
      const speed = Math.min(4.4, Math.max(1.6, 7 * distance))
      tick(delta.multiplyScalar(speed / distance), look)
    }
    throw Error('Walk to ' + [x, z] + ' blocked at ' + JSON.stringify(sim.player.translation()))
  }
  function shoot(color: ColorKey, id: string) {
    const target = sim.level.panels.find((p) => p.id === id)!
    expect(
      sim.shoot(
        color,
        v(...target.origin)
          .sub(sim.eye())
          .normalize(),
      ),
      id + ' hit ' + sim.shotPoint.toArray(),
    ).toBe(true)
    expect(sim.gates[color]?.panel.id).toBe(id)
  }
  function grab(index: number) {
    sim.interact(v().copy(sim.cubes[index].body.translation()).sub(sim.eye()).normalize())
    expect(sim.heldCube?.spec.id).toBe(sim.level.cubes[index].id)
  }
  function release(look = forward) {
    wait(0.65, look)
    sim.interact(look)
    expect(sim.held).toBe(false)
  }
  return { tick, wait, walk, shoot, grab, release }
}
