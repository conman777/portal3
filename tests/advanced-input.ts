import { Quaternion, Vector3 } from 'three'
import { expect } from 'vitest'
import type { Chamber } from '../src/levels/schema'
import { ChamberPhysics, leafPosition, STEP } from '../src/physics/chamber'
import type { ColorKey } from '../src/portal/math'

export const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
export function controls(sim: ChamberPhysics, shotOffset: readonly [number, number] = [0, 0]) {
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
    // Opposite corners stress the relative alignment of both ends of the pair.
    const sign = color === 'blue' ? 1 : -1
    const target = sim.level.panels.find((p) => p.id === id)!
    expect(
      sim.shoot(
        color,
        v(...target.origin)
          .addScaledVector(v(...target.right), sign * shotOffset[0])
          .addScaledVector(v(...target.up), sign * shotOffset[1])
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
  function press(id: string) {
    const pedestal = sim.level.pedestals!.find(p => p.id === id)!
    const target = v(...pedestal.center).addScaledVector(v(...(pedestal.normal ?? [0, 1, 0])), 0.88)
    expect(sim.interact(target.sub(sim.eye()).normalize())).toBe(id)
  }
  return { tick, wait, walk, shoot, grab, release, press }
}

export const shotCorners = [[-0.35, -0.35], [-0.35, 0.35], [0.35, -0.35], [0.35, 0.35]] as const


export function expectPocketed(level: Chamber, shutter: string, wallIds: [string, string]) {
  const door = level.doors.find(d => d.id === shutter)!
  const rotation = new Quaternion(...(door.rotation ?? [0, 0, 0, 1]))
  for (const index of [0, 1]) {
    const center = leafPosition(door, index, 1)
    const wall = level.walls.find(w => w.id === wallIds[index])!
    for (const x of [-door.width / 4, door.width / 4]) {
      for (const y of [-door.height / 2, door.height / 2]) {
        for (const z of [-.09,.09]) {
          const local = v(x,y,z).applyQuaternion(rotation).add(center).sub(v(...wall.center))
          for (const [axis, coordinate] of local.toArray().entries())
            expect(Math.abs(coordinate), shutter + ' inside ' + wall.id).toBeLessThanOrEqual(wall.size[axis] / 2 + .001)
        }
      }
    }
  }
}
