import { beforeAll, beforeEach, afterEach, expect, it } from 'vitest'
import R from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { chamber03 as level } from '../src/levels/chamber03'
import { chambers, chamberShortcut, nextChamber } from '../src/levels/registry'
import { ChamberPhysics, STEP } from '../src/physics/chamber'
import type { ColorKey } from '../src/portal/math'

const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
let sim: ChamberPhysics
beforeAll(async () => {
  await R.init()
})
beforeEach(() => {
  sim = new ChamberPhysics(level)
})
afterEach(() => sim.world.free())

function tick(move = v(), look = v(0, 0, 1)) {
  sim.step({ move, look, jump: false })
}
function advance(seconds: number, move = v(), look = v(0, 0, 1)) {
  for (let t = 0; t < seconds; t += STEP) tick(move, look)
}
function walk(x: number, z: number, look = v(0, 0, 1)) {
  for (let i = 0; i < 1000; i++) {
    const pos = sim.player.translation()
    const delta = v(x - pos.x, 0, z - pos.z)
    if (delta.length() < 0.05) return
    tick(delta.normalize().multiplyScalar(3.6), look)
  }
  throw Error('Failed to walk to ' + [x, z] + ' from ' + JSON.stringify(sim.player.translation()))
}
function shoot(key: ColorKey, id: string) {
  const p = level.panels.find((p) => p.id === id)!
  expect(
    sim.shoot(
      key,
      v(...p.origin)
        .sub(sim.eye())
        .normalize(),
    ),
    id + ' hit ' + sim.shotPoint.toArray(),
  ).toBe(true)
  expect(sim.gates[key]?.panel.id).toBe(id)
}
function grab(index: number) {
  sim.toggleHold(v().copy(sim.cubes[index].body.translation()).sub(sim.eye()).normalize())
  expect(sim.heldCube).toBe(sim.cubes[index])
}
it('progresses in registry order to the final chamber', () => {
  for (const [i,level] of chambers.entries()) {
    expect(nextChamber(level)).toBe(chambers[i+1])
    expect(chamberShortcut(level,'BracketRight')).toBe(chambers[(i+1)%chambers.length])
    expect(chamberShortcut(level,'BracketLeft')).toBe(chambers[(i+chambers.length-1)%chambers.length])
    for (const [j,target] of chambers.slice(0, 10).entries()) expect(chamberShortcut(level,'Digit'+((j+1)%10))).toBe(target)
  }
  expect(chambers.slice(0, 10).map((c) => c.id)).toEqual(['chamber01', 'chamber02', 'chamber03', 'chamber04', 'chamber05', 'chamber06', 'chamber07', 'chamber08', 'chamber09', 'chamber10'])
})
it('keeps the vault sealed, shoots above a resting prism, and supplies no portal facing the exit socket', () => {
  sim.cubes[1].body.setTranslation(v(16.5, 3.45, 6.2), true)
  advance(1)
  expect(sim.laserSegments).toHaveLength(1)
  expect(sim.laserSegments[0].end.toArray()).toEqual([
    expect.closeTo(20),
    expect.closeTo(6.8),
    expect.closeTo(6.2),
  ])
  expect(sim.buttons.get('rec-1')).toBe(false)
  expect(sim.doors.get('prism-gate')).toBe(0)
  for (const panel of level.panels) expect(panel.normal[2]).toBeLessThanOrEqual(0)
  shoot('blue', 'P_CATCH')
  for (const panel of level.panels.filter((p) => p.id !== 'P_CATCH')) {
    // Exercise every possible exit orientation with the emitter captured.
    sim.gates.red = { panel, center: v(...panel.origin) }
    tick()
    expect(sim.buttons.get('rec-2')).toBe(false)
  }
})
it('transfers through the aperture and instantly drops receiver power when the link breaks', () => {
  shoot('blue', 'P_CATCH')
  shoot('red', 'P_SOUTH')
  advance(1)
  const [, out] = sim.laserSegments
  expect(out.start.y).toBeCloseTo(4.4)
  expect(out.end.z).toBeCloseTo(0.16)
  expect(sim.buttons.get('rec-1')).toBe(true)
  expect(sim.doors.get('prism-gate')).toBe(1)
  sim.gates.blue = null
  tick()
  expect(sim.buttons.get('rec-1')).toBe(false)
})
it('solves from spawn through movement, portal shots, pickups, a 90-degree turn and the chamberlock', () => {
  advance(0.25)
  shoot('blue', 'P_BALCONY')
  shoot('red', 'P_WEST_LOW')
  walk(1, 7.2)
  advance(0.55, v(-3.6, 0, 0))
  expect(sim.player.translation().y).toBeGreaterThan(6)
  walk(2.2, 2.6)
  grab(0)
  walk(3.2, 4.8)
  advance(0.8)
  const north = v(0, 0, -1)
  walk(3.2, 4.52, north)
  advance(0.65, v(), north)
  sim.toggleHold(north)
  advance(1)
  expect(sim.buttons.get('btn-exit')).toBe(true)
  walk(4, 7.5)
  shoot('blue', 'P_CATCH')
  shoot('red', 'P_SOUTH')
  walk(5.7, 10)
  walk(14.6, 10)
  walk(15, 7.2)
  walk(15.8, 6)
  advance(0.75)
  expect(sim.doors.get('prism-gate')).toBe(1)
  walk(15.8, 3.2)
  walk(16.5, 2.8)
  grab(1)
  walk(15.8, 3.1)
  walk(15.8, 5.5)
  walk(16.5, 5.48)
  advance(0.85)
  sim.toggleHold(v(0, 0, 1))
  advance(1)
  shoot('red', 'P_WEST_LOW')
  advance(1)
  const segments = sim.laserSegments
  expect(segments).toHaveLength(3)
  expect(segments[1].end.x).toBeCloseTo(16.5, 0)
  expect(segments[2].end.z).toBeCloseTo(11.84)
  expect(sim.buttons.get('rec-2')).toBe(true)
  expect(sim.buttons.get('rec-1')).toBe(false)
  expect(sim.doors.get('exit')).toBe(1)
  walk(18.1, 6)
  walk(18.6, 9.5)
  walk(22, 9.5)
  expect(sim.complete).toBe(true)
})
it('transmits through optical glass and fizzlers while portal shots still hit glass', () => {
  const divider = {
    id: 'optical-screen',
    center: [8, 5, 6.2] as [number, number, number],
    size: [0.12, 8, 6] as [number, number, number],
  }
  const test = new ChamberPhysics({
    ...level,
    glass: [...level.glass, divider],
    fizzlers: [{ ...divider, id: 'grill', center: [9, 5, 6.2] }],
  })
  try {
    expect(test.laserSegments[0].end.x).toBeCloseTo(20)
    expect(test.shoot('blue', v(20, 7.46, 6.2).sub(test.eye()).normalize())).toBe(false)
    expect(test.shotPoint.x).toBeCloseTo(7.94)
  } finally {
    test.world.free()
  }
})
it('bounds a beam looping between aligned wall portals', () => {
  const panel = level.panels.find((p) => p.id === 'P_WEST_LOW')!
  sim.gates.blue = { panel: level.panels[0], center: v(20, 6.8, 6.2) }
  sim.gates.red = { panel, center: v(0, 6.8, 6.2) }
  tick()
  expect(sim.laserSegments).toHaveLength(9)
})
it('aims the carried prism along the pitched sightline and levels it when placed', () => {
  sim.player.setTranslation(v(17.5, 3.91, 3.9), true)
  advance(0.2)
  grab(1)
  const sight = v(-0.6, 0.45, -0.68).normalize()
  advance(1.6, v(), sight)
  const forward = () => v(0, 0, 1).applyQuaternion(sim.cubes[1].rotation)
  expect(forward().dot(sight)).toBeGreaterThan(0.99)
  const yawDirection = forward().setY(0).normalize()
  sim.toggleHold(sight)
  advance(0.75)
  expect(Math.abs(forward().y)).toBeLessThan(0.02)
  expect(forward().dot(yawDirection)).toBeGreaterThan(.999)
})

it('requests a thermal reset on the 480th contact step and cools outside the beam', () => {
  shoot('blue', 'P_CATCH')
  shoot('red', 'P_WEST_LOW')
  const stand = (z: number) => sim.player.setTranslation(v(3, 3.9, z), true)
  stand(7.2)
  for (let i = 0; i < 180; i++) tick()
  expect(sim.laserBurn).toBe(1.5)
  expect(sim.laserFatality).toBe(false)
  stand(8.2)
  tick()
  expect(sim.laserBurn).toBeCloseTo(1.5 - 2 * STEP)
  for (let i = 0; i < 90; i++) tick()
  expect(sim.laserBurn).toBe(0)
  stand(7.2)
  for (let i = 0; i < 479; i++) tick()
  expect(sim.laserFatality).toBe(false)
  tick()
  expect(sim.laserBurn).toBe(4)
  expect(sim.laserFatality).toBe(true)
})
