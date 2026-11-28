import { circuitPowered } from './circuits'
import R from '@dimforge/rapier3d-compat'
import { Matrix4, Quaternion, Vector3 } from 'three'
import { inOpening, transfer, type Gate, type Pair } from '../portal/math'
import type { BridgeEmitterSpec } from '../levels/schema'

export interface BridgeSegment {
  start: Vector3
  end: Vector3
  rotation: Quaternion
  width: number
  thickness: number
}

export class Bridges {
  readonly segments: BridgeSegment[] = []
  readonly traversed = new Set<Gate>()
  private colliders = new Set<number>()
  private powered: boolean[] = []
  private lastPair?: [Gate | null, Gate | null]

  constructor(
    private world: R.World,
    private walls: Map<number, string>,
    private emitters: BridgeEmitterSpec[],
    private buttons: ReadonlyMap<string, boolean>,
  ) {}

  contains(c: R.Collider) {
    return this.colliders.has(c.handle)
  }

  update({ blue, red }: Pair) {
    let changed = false
    for (const [i, emitter] of this.emitters.entries()) {
      const on = circuitPowered(emitter, this.buttons)
      changed ||= this.powered[i] !== on
      this.powered[i] = on
    }
    if (!this.emitters.length || (!changed && this.lastPair && this.lastPair[0] === blue && this.lastPair[1] === red))
      return
    this.lastPair = [blue, red]
    for (const handle of this.colliders) this.world.removeCollider(this.world.getCollider(handle), true)
    this.colliders.clear()
    this.traversed.clear()
    this.segments.length = 0
    for (const [i, emitter] of this.emitters.entries()) {
      if (!this.powered[i]) continue
      let origin = new Vector3(...emitter.origin)
      const forward = new Vector3(...emitter.direction).normalize(),
        up = new Vector3(...emitter.up).normalize()
      for (let hop = 0; hop <= 4; hop++) {
        const hit = this.world.castRay(
          new R.Ray(origin, forward),
          100,
          true,
          undefined,
          undefined,
          undefined,
          undefined,
          (c) => this.walls.has(c.handle),
        )
        if (!hit || hit.timeOfImpact <= 0) break
        const end = origin.clone().addScaledVector(forward, hit.timeOfImpact)
        const side = up.clone().cross(forward).normalize()
        const rotation = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(side, up, forward))
        const { width, thickness } = emitter
        this.segments.push({ start: origin, end, rotation, width, thickness })
        const mid = origin.clone().lerp(end, 0.5)
        const collider = this.world.createCollider(
          R.ColliderDesc.cuboid(width / 2, thickness / 2, hit.timeOfImpact / 2)
            .setTranslation(mid.x, mid.y, mid.z)
            .setRotation(rotation)
            .setFriction(0.72),
        )
        this.colliders.add(collider.handle)
        const entry =
          blue &&
          red &&
          [blue, red].find(
            (g) =>
              g.panel.wall === this.walls.get(hit.collider.handle) &&
              forward.dot(new Vector3(...g.panel.normal)) < 0 &&
              inOpening(end, g, 0, 0),
          )
        if (!entry || !blue || !red) break
        this.traversed.add(entry)
        this.traversed.add(entry === blue ? red : blue)
        const matrix = transfer(entry, entry === blue ? red : blue)
        forward.transformDirection(matrix)
        up.transformDirection(matrix)
        origin = end.clone().applyMatrix4(matrix).addScaledVector(forward, 0.002)
      }
    }
  }
}
