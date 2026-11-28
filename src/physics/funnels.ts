import R from '@dimforge/rapier3d-compat'
import { Matrix4, Vector3 } from 'three'
import type { FunnelEmitterSpec } from '../levels/schema'
import { inOpening, transfer, type Gate, type Pair } from '../portal/math'
import { circuitPowered } from './circuits'

export interface FunnelSegment {
  emitter: FunnelEmitterSpec
  start: Vector3
  end: Vector3
  direction: Vector3
  length: number
  reversed: boolean
}

export class Funnels {
  readonly segments: FunnelSegment[] = []
  private offset = new Vector3()
  private target = new Vector3()
  private rayStart = new Vector3()
  private rayDir = new Vector3()
  private ray = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 })
  private xform = new Matrix4()
  private floating = new Set<R.RigidBody>()
  private powered: boolean[] = []
  private reversedState: boolean[] = []
  private lastPair?: [Gate | null, Gate | null]

  constructor(
    private world: R.World,
    private walls: Map<number, string>,
    private doors: Set<number>,
    private emitters: FunnelEmitterSpec[],
    private buttons: ReadonlyMap<string, boolean>,
  ) {}

  trace({ blue, red }: Pair, force = false) {
    if (!this.emitters.length) return
    let changed = force || !this.lastPair || this.lastPair[0] !== blue || this.lastPair[1] !== red
    for (let i = 0; i < this.emitters.length; i++) {
      const emitter = this.emitters[i]
      const on = circuitPowered(emitter, this.buttons)
      const rev = !!emitter.reversedBy?.length && emitter.reversedBy.every((id) => this.buttons.get(id))
      if (this.powered[i] !== on || this.reversedState[i] !== rev) {
        changed = true
        this.powered[i] = on
        this.reversedState[i] = rev
      }
    }
    if (!changed) return
    this.lastPair = [blue, red]
    let count = 0
    for (let i = 0; i < this.emitters.length; i++) {
      if (!this.powered[i]) continue
      const emitter = this.emitters[i]
      const reversed = this.reversedState[i]
      const start = this.rayStart.fromArray(emitter.origin),
        direction = this.rayDir.fromArray(emitter.direction).normalize()
      if (!direction.lengthSq()) continue
      let remaining = emitter.maxLength ?? Infinity
      for (let hop = 0; hop <= 4; hop++) {
        this.ray.origin.x = start.x
        this.ray.origin.y = start.y
        this.ray.origin.z = start.z
        this.ray.dir.x = direction.x
        this.ray.dir.y = direction.y
        this.ray.dir.z = direction.z
        const hit = this.world.castRay(
          this.ray,
          100,
          true,
          undefined,
          undefined,
          undefined,
          undefined,
          (c) => this.walls.has(c.handle) || this.doors.has(c.handle),
        )
        if (!hit || hit.timeOfImpact <= 0) break
        const segment = (this.segments[count] ??= {
          emitter,
          reversed,
          start: new Vector3(),
          end: new Vector3(),
          direction: new Vector3(),
          length: 0,
        })
        count++
        segment.emitter = emitter
        segment.reversed = reversed
        segment.length = Math.min(hit.timeOfImpact, remaining)
        segment.start.copy(start)
        segment.direction.copy(direction)
        segment.end.copy(start).addScaledVector(direction, segment.length)
        remaining -= segment.length
        if (remaining <= 0) break
        if (!blue || !red) break
        const wallId = this.walls.get(hit.collider.handle)
        const entry =
          blue.panel.wall === wallId &&
          direction.dot(this.offset.fromArray(blue.panel.normal)) < 0 &&
          inOpening(segment.end, blue, 0, 0)
            ? blue
            : red.panel.wall === wallId &&
                direction.dot(this.offset.fromArray(red.panel.normal)) < 0 &&
                inOpening(segment.end, red, 0, 0)
              ? red
              : null
        if (!entry) break
        const transform = transfer(entry, entry === blue ? red : blue, this.xform)
        direction.transformDirection(transform)
        start.copy(segment.end).applyMatrix4(transform).addScaledVector(direction, 0.002)
      }
    }
    this.segments.length = count
    for (const body of this.floating) {
      if (!this.at(this.rayStart.copy(body.translation()))) this.leave(body)
    }
  }

  at(position: Vector3) {
    for (const s of this.segments) {
      const offset = this.offset.copy(position).sub(s.start),
        along = offset.dot(s.direction)
      if (
        along >= 0 &&
        along <= s.length &&
        offset.addScaledVector(s.direction, -along).lengthSq() <= s.emitter.radius ** 2
      )
        return s
    }
  }

  leave(body: R.RigidBody) {
    if (this.floating.delete(body)) body.setGravityScale(1, true)
  }

  transport(
    body: R.RigidBody,
    position: Vector3,
    velocity: Vector3,
    s: FunnelSegment,
    dt: number,
    steer?: Vector3,
  ) {
    if (!this.floating.has(body)) {
      body.setGravityScale(0, true)
      this.floating.add(body)
    }
    const radial = this.offset.copy(s.start).sub(position)
    radial.addScaledVector(s.direction, -radial.dot(s.direction))
    const dist = radial.length()
    // For the player, keep the inner core loose and viscous like floating in zero-G liquid
    // so WASD lets you swim freely around the tube while a soft outer cushion keeps you inside.
    const edgeRatio = Math.min(1, dist / Math.max(0.2, s.emitter.radius))
    const centerPull = steer ? 0.55 + 1.85 * edgeRatio * edgeRatio : 2.35
    const target = this.target.copy(radial).multiplyScalar(centerPull)
    if (steer) {
      const alongSteer = steer.dot(s.direction)
      target.addScaledVector(steer, 0.92).addScaledVector(s.direction, -alongSteer * 0.52)
    }
    target.addScaledVector(s.direction, s.reversed ? -2.9 : 2.9)
    velocity.lerp(target, 1 - Math.exp(-(steer ? 4.8 : 8.5) * dt))
  }
}
