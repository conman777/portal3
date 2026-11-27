import { describe, expect, it } from 'vitest'
import { PerspectiveCamera, Plane, Quaternion, Vector3, Vector4 } from 'three'
import { chamber01 as l } from '../src/levels/chamber01'
import { crossed, oblique, place, RX, RY, transfer, warpVelocity } from '../src/portal/math'
const [main, vault] = l.panels
const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const entry = place(main, v(0, 1.1, 5), null)!,
  exit = place(vault, v(14, 3.8, 4), null)!
describe('portal frame transfer', () => {
  it('maps entry center to exit, and mirrors signed plane distance', () => {
    const m = transfer(entry, exit)
    expect(entry.center.clone().applyMatrix4(m).distanceTo(exit.center)).toBeLessThan(1e-9)
    expect(
      v(-0.25, 1.2, 5.3)
        .applyMatrix4(m)
        .distanceTo(v(13.75, 3.9, 4.3)),
    ).toBeLessThan(1e-9)
    expect(crossed(v(0.05, 1.1, 5), v(-0.05, 1.1, 5), entry)).toBe(true)
    expect(crossed(v(0.05, 1.1, 6), v(-0.05, 1.1, 6), entry)).toBe(false)
  })
  it('rotates facing and velocity together and preserves speed on a same-wall turn', () => {
    const second = place(main, v(0, 3.6, 3), entry)!,
      m = transfer(entry, second)
    const vel = v(-3, -2, 1),
      mapped = warpVelocity(vel, m)
    expect(mapped.length()).toBeCloseTo(vel.length())
    expect(mapped.distanceTo(v(3, -2, -1))).toBeLessThan(1e-9)
    expect(v(-1, 0, 0).applyQuaternion(new Quaternion().setFromRotationMatrix(m)).x).toBeCloseTo(1)
    expect(warpVelocity(mapped, transfer(second, entry)).distanceTo(vel)).toBeLessThan(1e-9)
  })
  it('retains the original projection for a clip plane through the eye or the far corner', () => {
    const cam = new PerspectiveCamera(73, 1.6, .025, 80)
    const projection = cam.projectionMatrix.clone(), inverse = cam.projectionMatrixInverse.clone()
    for (const offset of [0, -cam.far]) {
      expect(oblique(cam, new Plane(v(0,0,-1), offset))).toBe(false)
      expect(cam.projectionMatrix.equals(projection)).toBe(true)
      expect(cam.projectionMatrixInverse.equals(inverse)).toBe(true)
    }
  })
  it('maps an angled exit plane to clip-space near and discards its camera-facing side', () => {
    const camera = new PerspectiveCamera(73, 1.6, 0.025, 80)
    const normal = v(0.27, 0.11, -1).normalize(),
      p = v(0.2, 0.4, -2)
    oblique(camera, new Plane().setFromNormalAndCoplanarPoint(normal, p))
    const depth = (s: number) => {
      const pos = p.clone().addScaledVector(normal, s)
      const clip = new Vector4(pos.x, pos.y, pos.z, 1).applyMatrix4(camera.projectionMatrix)
      return clip.z / clip.w
    }
    expect(depth(0)).toBeCloseTo(-1)
    expect(depth(-0.1)).toBeLessThan(-1)
    expect(depth(0.1)).toBeGreaterThan(-1)
  })
})
describe('panel placement', () => {
  it('keeps the aperture inside every edge and rejects hits outside the panel', () => {
    for (const p of l.panels)
      for (const signX of [-1, 1])
        for (const signY of [-1, 1]) {
          const right = v(...p.right),
            up = v(...p.up),
            origin = v(...p.origin)
          const corner = origin
            .clone()
            .addScaledVector(right, p.halfWidth * signX)
            .addScaledVector(up, p.halfHeight * signY)
          const delta = place(p, corner, null)!.center.sub(origin)
          expect(delta.dot(right)).toBeCloseTo(signX * (p.halfWidth - RX))
          expect(delta.dot(up)).toBeCloseTo(signY * (p.halfHeight - RY))
        }
    expect(place(main, v(0, 1, -1), null)).toBeNull()
  })
  it('rejects overlaps after edge clamping and permits separated gates', () => {
    expect(place(main, v(0, 0.1, 5.2), entry)).toBeNull()
    expect(place(main, v(0, 1.1, 2.2), entry)).toBeTruthy()
    expect(place(vault, v(14, 1.1, 5), entry)).toBeTruthy()
  })
  it.each([2.8, 4.5])('clears the rail from x=%s and fits the upper vault panel', (x) => {
    const g = l.glass[0],
      rail = g.center[1] + g.size[1] / 2,
      nearX = g.center[0] - g.size[0] / 2
    const slope = (rail + 0.08 - 1.7) / (nearX - x),
      hitY = 1.7 + slope * (vault.origin[0] - x)
    const target = v(vault.origin[0], hitY, 4.5),
      gate = place(vault, target, null)!
    expect(gate.center.y).toBeCloseTo(hitY)
    expect(hitY).toBeGreaterThan(3.6)
    expect(hitY).toBeLessThan(4.4)
  })
})

it('transfers motion from floors, ceilings, and angled walls into a Z-wall exit', () => {
  const zWall = {
    ...main,
    origin: [4, 3, 8] as [number, number, number],
    normal: v(0, 0, 1).toArray(),
    right: v(1, 0, 0).toArray(),
  }
  const out = place(zWall, v(...zWall.origin), null)!
  for (const normal of [v(0, 1, 0), v(0, -1, 0), v(1, 0, 1).normalize()]) {
    const right = Math.abs(normal.y) > 0.99 ? v(1, 0, 0) : v(0, 1, 0).cross(normal).normalize()
    const panel = {
      ...main,
      right: right.toArray(),
      normal: normal.toArray(),
      up: normal.clone().cross(right).toArray(),
    }
    const center = v(...panel.origin)
    const gate = place(panel, center, null)!
    const velocity = normal.clone().multiplyScalar(-11)
    expect(crossed(center.clone().add(normal), center.clone().sub(normal), gate)).toBe(true)
    expect(warpVelocity(velocity, transfer(gate, out)).distanceTo(v(0, 0, 11))).toBeLessThan(1e-8)
  }
})
