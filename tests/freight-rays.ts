// Static ray construction for the search. The box layout, panel bases and
// emitters are inputs. This never steps Rapier or uses the player input script.
import { Box3, Matrix4, Quaternion, Ray, Vector3 } from 'three'
import type { Chamber, LaserEmitterSpec, Solid } from '../src/levels/schema'
import { place, transfer, type Gate } from '../src/portal/math'

type Segment = { ray: Ray; length: number }
const vector = (a: [number, number, number]) => new Vector3(...a)

function bounds(solid: Solid) {
  const rotation = new Quaternion(...(solid.rotation ?? [0, 0, 0, 1]))
  const world = new Matrix4().compose(vector(solid.center), rotation, new Vector3(1, 1, 1))
  return new Box3().setFromCenterAndSize(new Vector3(), vector(solid.size)).applyMatrix4(world)
}

export function freightRays(level: Chamber) {
  const masonry = level.walls.map((s) => ({ id: s.id, box: bounds(s) }))
  const transportStops = [...masonry, ...level.glass.map((s) => ({ id: s.id, box: bounds(s) }))]
  const solidBounds = (id: string) => masonry.find((s) => s.id === id)!.box
  // Grant arbitrary prism aim throughout the entire open sorting hall. Its
  // boundaries are the intake baffle, bulkhead, raised head and lamp enclosure.
  const sortingHall = level.funnels?.length
    ? new Box3(
        new Vector3(0, solidBounds('deck').max.y, solidBounds('receiving-baffle').max.z),
        new Vector3(
          solidBounds('header').min.x,
          solidBounds('tractor-tray').min.y,
          solidBounds('west-lamp-back').min.z,
        ),
      )
    : undefined
  // Independently vary each aperture across its clamped registration rectangle.
  // Unioning their effects grants the search free sub-panel adjustments.
  const placements = new Map(
    level.panels.map((p) => {
      const gates = [
        [0, 0],
        [-0.35, -0.35],
        [-0.35, 0.35],
        [0.35, -0.35],
        [0.35, 0.35],
      ].map(([dx, dy]) =>
        place(p, vector(p.origin).addScaledVector(vector(p.right), dx).addScaledVector(vector(p.up), dy), null)!,
      )
      return [p.id, gates] as const
    }),
  )
  function trace(source: LaserEmitterSpec, pair: (Gate | null)[], transport = false) {
    const segments: Segment[] = []
    let ray = new Ray(vector(source.origin), vector(source.direction))
    for (let hop = 0; hop <= 4; hop++) {
      let length = 100,
        wall = ''
      for (const { id, box } of transport ? transportStops : masonry) {
        const hit = ray.intersectBox(box, new Vector3())
        if (!hit) continue
        const range = hit.distanceTo(ray.origin)
        if (range < length) {
          length = range
          wall = id
        }
      }
      segments.push({ ray, length })
      const end = ray.at(length, new Vector3())
      const idx = pair.findIndex((gate) => {
        if (!gate || gate.panel.wall !== wall || vector(gate.panel.normal).dot(ray.direction) >= 0) return false
        const delta = end.clone().sub(gate.center)
        return Math.hypot(delta.dot(vector(gate.panel.right)) / 0.77, delta.dot(vector(gate.panel.up)) / 1.1) < 1
      })
      const exit = pair[1 - idx]
      if (idx < 0 || !exit) break
      const transform = transfer(pair[idx]!, exit)
      const dir = ray.direction.clone().transformDirection(transform)
      ray = new Ray(end.applyMatrix4(transform).addScaledVector(dir, 0.002), dir)
    }
    return segments
  }
  function touches({ ray, length }: Segment, center: Vector3, radius: number) {
    return ray.origin.distanceTo(center) <= length + radius && ray.distanceToPoint(center) <= radius
  }
  function rays(pair: (Gate | null)[]) {
    const light = level.lasers!.flatMap((source) => trace(source, pair))
    const receiver = level.receptacles![0]
    const stamped = light.some(
      (s) =>
        s.ray.direction.dot(vector(receiver.normal)) < -0.99 && touches(s, vector(receiver.center), receiver.radius),
    )
    const funnel = level.funnels?.[0]
    const cube = vector(level.cubes[0].spawn)
    const pullsThroughSlot =
      !!funnel &&
      trace(funnel, pair, true).some(
        (s) => s.ray.origin.x < sortingHall!.max.x && s.ray.direction.x > 0.99 && touches(s, cube, funnel.radius),
      )
    // A prism receiving a low unobstructed beam in the sorting hall can be
    // turned toward the manifest. Include every open desk line and decoy.
    const relay = level.relays?.[0]
    const directManifest =
      !!relay &&
      light.some((s) => {
        const height = s.ray.origin.y - relay.center[1]
        return (
          height >= 0 &&
          height <= (relay.height ?? 1) &&
          touches(s, vector(relay.center).setY(s.ray.origin.y), relay.radius)
        )
      })
    const deskBeam =
      !!sortingHall &&
      light.some(({ ray, length }) => {
        if (sortingHall.containsPoint(ray.origin)) return true
        const hit = ray.intersectBox(sortingHall, new Vector3())
        return !!hit && hit.distanceTo(ray.origin) < length
      })
    return { stamped, pullsThroughSlot, deskBeam, directManifest }
  }
  return ([a, b]: string[]) => {
    const result = { stamped: false, pullsThroughSlot: false, deskBeam: false, directManifest: false }
    for (const first of placements.get(a) ?? [null]) {
      for (const second of placements.get(b) ?? [null]) {
        const path = rays([first, second])
        result.stamped ||= path.stamped
        result.pullsThroughSlot ||= path.pullsThroughSlot
        result.deskBeam ||= path.deskBeam
        result.directManifest ||= path.directManifest
      }
    }
    return result
  }
}
