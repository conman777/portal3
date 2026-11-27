import { Matrix4, PerspectiveCamera, Plane, Quaternion, Vector3, Vector4 } from 'three'
import type { Panel } from '../levels/schema'

export type ColorKey = 'blue' | 'red'
export interface Gate {
  panel: Panel
  center: Vector3
}
export type Pair = Record<ColorKey, Gate | null>
export const RX = 0.77,
  RY = 1.1
const halfTurn = new Matrix4().makeRotationY(Math.PI)
const _r = new Vector3(), _u = new Vector3(), _n = new Vector3(), _o = new Vector3()
const _entryMat = new Matrix4(), _crossPoint = new Vector3(), _warpQuat = new Quaternion()
export function panelFrame(panel: Panel, out = new Matrix4()) {
  return out
    .makeBasis(
      _r.fromArray(panel.right),
      _u.fromArray(panel.up),
      _n.fromArray(panel.normal),
    )
    .setPosition(_o.fromArray(panel.origin))
}
export function frame(g: Gate, out = new Matrix4()) {
  return panelFrame(g.panel, out).setPosition(g.center)
}
export function transfer(entry: Gate, exit: Gate, out = new Matrix4()) {
  return frame(exit, out).multiply(halfTurn).multiply(frame(entry, _entryMat).invert())
}
export function warpVelocity(v: Vector3, matrix: Matrix4, out = v.clone()) {
  return out.copy(v).applyQuaternion(_warpQuat.setFromRotationMatrix(matrix))
}
export function place(panel: Panel, point: Vector3, other: Gate | null): Gate | null {
  const basis = panelFrame(panel)
  const local = point.clone().applyMatrix4(_entryMat.copy(basis).invert())
  if (
    Math.abs(local.z) > 0.03 ||
    Math.abs(local.x) > panel.halfWidth + 1e-6 ||
    Math.abs(local.y) > panel.halfHeight + 1e-6 ||
    panel.halfWidth < RX ||
    panel.halfHeight < RY
  )
    return null
  const clamp = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v))
  const center = local
    .set(clamp(local.x, panel.halfWidth - RX), clamp(local.y, panel.halfHeight - RY), 0)
    .applyMatrix4(basis)
  if (other?.panel.id === panel.id) {
    const dx = center.x - other.center.x, dy = center.y - other.center.y, dz = center.z - other.center.z
    const [rx, ry, rz] = panel.right
    const [ux, uy, uz] = panel.up
    if (
      Math.hypot(
        (dx * rx + dy * ry + dz * rz) / (2 * RX + 0.04),
        (dx * ux + dy * uy + dz * uz) / (2 * RY + 0.04),
      ) < 1
    )
      return null
  }
  return { panel, center }
}
export function distance(p: Vector3, g: Gate) {
  const [nx, ny, nz] = g.panel.normal
  return (p.x - g.center.x) * nx + (p.y - g.center.y) * ny + (p.z - g.center.z) * nz
}
export function inOpening(p: Vector3, g: Gate, marginX = 0.22, marginY = 0.36) {
  if (marginX >= RX || marginY >= RY) return false
  const dx = p.x - g.center.x, dy = p.y - g.center.y, dz = p.z - g.center.z
  const [rx, ry, rz] = g.panel.right
  const [ux, uy, uz] = g.panel.up
  return (
    Math.hypot(
      (dx * rx + dy * ry + dz * rz) / (RX - marginX),
      (dx * ux + dy * uy + dz * uz) / (RY - marginY),
    ) <= 1
  )
}
export function crossed(before: Vector3, after: Vector3, g: Gate, marginX = 0.22, marginY = 0.36) {
  const a = distance(before, g),
    b = distance(after, g)
  return a > 0 && b <= 0 && inOpening(_crossPoint.lerpVectors(before, after, a / (a - b)), g, marginX, marginY)
}
// Lengyel's OpenGL clip-space construction: replace row three, retaining the far corner.
const clipPlane = new Vector4(), farCorner = new Vector4()
export function oblique(camera: PerspectiveCamera, plane: Plane) {
  const c = clipPlane.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
  const q = farCorner.set(Math.sign(c.x) || 1, Math.sign(c.y) || 1, 1, 1).applyMatrix4(
    camera.projectionMatrixInverse,
  )
  const denominator = c.dot(q)
  if (!Number.isFinite(denominator) || denominator < 1e-4 || Math.abs(c.w) < 1e-4) return false
  c.multiplyScalar(2 / denominator)
  const p = camera.projectionMatrix.elements
  p[2] = c.x - p[3]
  p[6] = c.y - p[7]
  p[10] = c.z - p[11]
  p[14] = c.w - p[15]
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  return true
}
