import { circuitPowered } from './circuits'
import { Funnels } from './funnels'
import { Bridges } from './bridges'
import R from '@dimforge/rapier3d-compat'
import { Box3, Matrix4, Quaternion, Vector3 } from 'three'
import type { Chamber, CubeSpec, DoorSpec, FizzlerSpec, LaserRelaySpec, PedestalSpec } from '../levels/schema'
import {
  crossed,
  RX,
  RY,
  distance,
  inOpening,
  place,
  transfer,
  warpVelocity,
  type ColorKey,
  type Pair,
  type Gate,
} from '../portal/math'

export const vec = (v: { x: number; y: number; z: number }, out = new Vector3()) => out.set(v.x, v.y, v.z)
const BODY = 1,
  STATIC = 2,
  PLAYER = 4,
  CUBE = 8,
  WALL_BLUE = 16,
  WALL_RED = 32,
  ALL = 0xffff
const groups = (member: number, mask = ALL) => (member << 16) | mask
const zero = { x: 0, y: 0, z: 0 },
  upright = new Quaternion()
export const STEP = 1 / 120
export const MAX_BEAM_SEGMENTS = 9
export const BEAM_RADIUS = 0.057
export const RUN_SPEED = 4.6
export const SPRINT_SPEED = 5.1
const footProbe = new R.Cylinder(0.025, 0.27)
const headProbe = new R.Ball(0.32)
const upAxis = new Vector3(0, 1, 0)
const downAxis = new Vector3(0, -1, 0)
const _supVec = new Vector3()
const _supQuat = new Quaternion()
const _axisVec = new Vector3()
const _marginTuple: [number, number] = [0, 0]
const _touchEnd = new Vector3()
const _touchDelta = new Vector3()
const _sockNormal = new Vector3()
const _sockCenter = new Vector3()
const _sockDelta = new Vector3()
const _sockHit = new Vector3()
const _maskNormal = new Vector3()
const _maskCross = new Vector3()
const _stepP = new Vector3()
const _stepVel = new Vector3()
const _stepProbe = new Vector3()
const _stepDir = new Vector3()
const _stepPos = new Vector3()
const _stepCubePos = new Vector3()
const _stepCubeVel = new Vector3()
const _plateDelta = new Vector3()
const _plateVel = new Vector3()
const _doorLocal = new Vector3()
const _leafPos = new Vector3()
const _leafQuat = new Quaternion()
const _laserStart = new Vector3()
const _laserDir = new Vector3()
const _laserEnd = new Vector3()
const _laserQuat = new Quaternion()
const _laserXform = new Matrix4()
const _laserRay = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })
const _shadowRay = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
export interface Input {
  move: Vector3
  look: Vector3
  crouch?: boolean
  jump: boolean
}
interface CubeState {
  releaseDelay?: number
  dropAge: number
  spec: CubeSpec
  body: R.RigidBody
  collider: R.Collider
  previous: Vector3
  rotation: Quaternion
  stepVelocity: Vector3
}
interface PrecomputedDoor {
  spec: DoorSpec
  origin: Vector3
  quat: Quaternion
  invQuat: Quaternion
  axisY: Vector3
  axisZ: Vector3
}
interface PrecomputedPlate {
  spec: NonNullable<Chamber['faithPlates']>[number]
  center: Vector3
  normal: Vector3
  velocity: Vector3
  forward: Vector3
  side: Vector3
}
export function leafPosition(d: DoorSpec, index: number, open: number, out = new Vector3()) {
  const rot = d.rotation
  out.set((index ? 1 : -1) * d.width * (0.25 + open * 0.52), d.height / 2, 0)
  if (rot) out.applyQuaternion(_leafQuat.set(rot[0], rot[1], rot[2], rot[3]))
  return out.set(out.x + d.center[0], out.y + d.center[1], out.z + d.center[2])
}
function support(c: R.Collider, n: Vector3) {
  if (c.shape instanceof R.Capsule) return c.radius() + c.halfHeight() * Math.abs(n.y)
  const r = c.rotation()
  _supVec.copy(n).applyQuaternion(_supQuat.set(r.x, r.y, r.z, r.w).invert())
  const half = c.halfExtents()
  return Math.abs(_supVec.x) * half.x + Math.abs(_supVec.y) * half.y + Math.abs(_supVec.z) * half.z
}
// Inset the center crossing window in the panel frame. Leave some edge
// tolerance so a floor-resting cube can enter the bottom of a wall portal.
function openingMargins(c: R.Collider, gate: Gate): [number, number] {
  const w = support(c, _axisVec.fromArray(gate.panel.right))
  const h = support(c, _axisVec.fromArray(gate.panel.up))
  _marginTuple[0] = w >= RX ? RX : w * 0.65
  _marginTuple[1] = h >= RY ? RY : h * 0.4
  return _marginTuple
}
function touchesField(field: R.Collider, collider: R.Collider, before: Vector3) {
  vec(collider.translation(), _touchEnd)
  const fTrans = field.translation()
  const fRot = field.rotation()
  const cRot = collider.rotation()
  return (
    field.shape.intersectsShape(fTrans, fRot, collider.shape, _touchEnd, cRot) ||
    !!collider.shape.castShape(
      before,
      cRot,
      _touchDelta.subVectors(_touchEnd, before),
      field.shape,
      fTrans,
      fRot,
      zero,
      0,
      1,
      true,
    )
  )
}
// Clip the finite segment to the crystal height, then test its closest horizontal approach.
function crossesRelay(a: Vector3, b: Vector3, relay: LaserRelaySpec) {
  const [x, y, z] = relay.center
  const top = y + (relay.height ?? 1)
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z
  let lo = 0, hi = 1
  if (Math.abs(dy) < 1e-8) {
    if (a.y < y || a.y > top) return false
  } else {
    const t0 = (y - a.y) / dy, t1 = (top - a.y) / dy
    lo = Math.max(0, Math.min(t0, t1))
    hi = Math.min(1, Math.max(t0, t1))
    if (lo > hi) return false
  }
  const lengthSq = dx * dx + dz * dz
  const t = lengthSq ? Math.max(lo, Math.min(hi, ((x-a.x)*dx + (z-a.z)*dz) / lengthSq)) : lo
  return (a.x + t*dx - x)**2 + (a.z + t*dz - z)**2 <= relay.radius**2
}
export interface CoolantImpact {
  center: Vector3
  rotation: Quaternion
  surfaceY: number
  size: number
}
export class ChamberPhysics {
  world = new R.World({ x: 0, y: -18, z: 0 })
  player: R.RigidBody
  cubes: CubeState[] = []
  heldCube: CubeState | null = null
  get held() {
    return !!this.heldCube
  }
  get cube() {
    return (this.heldCube ?? this.cubes[0]).body
  }
  private get crate() {
    return this.heldCube!.collider
  }
  private capsule: R.Collider
  laserBurn = 0
  get laserFatality() { return this.laserBurn >= 4 }
  // Expand the capsule by the beam radius so grazing contact also breaks the circuit.
  private readonly beamTarget: R.Capsule
  readonly laserSegments: { start: Vector3; end: Vector3; sparks?: Vector3 }[] = []
  private readonly laserPool: { start: Vector3; end: Vector3; sparkVec: Vector3; sparks?: Vector3 }[] = []
  private readonly opticalGlass = new Set<number>()
  readonly funnels: Funnels
  private doorColliders = new Set<number>()
  private doorsDirty = true
  private precomputedDoors: PrecomputedDoor[] = []
  private precomputedPlates: PrecomputedPlate[] = []
  private funnelExit = 0
  readonly bridges: Bridges
  private shotGlass = new Set<number>()
  readonly plateAges = new Map<string, number>()
  readonly launches: Vector3[] = []
  private launchCooldown = new Map<string, number>()
  private flight = false
  private launchInput = new Vector3()
  private steering = false
  alignedLaunch = false
  playerFizzled = false
  cushionedLanding = false
  playerReset = false
  private leaves = new Map<string, R.RigidBody[]>()
  private walls = new Map<number, string>()
  private wallColliders = new Map<string, R.Collider>()
  private wallBits = new Map<string, number>()
  // Keep the trailing side clear until the body has fully emerged at a glancing exit.
  private emerging = new Map<number, Gate>()
  private hosts: (string | undefined)[] = []
  private recoveryBounds: Box3
  private fields: R.Collider[] = []
  private occupied = new Set<number>()
  readonly pedestalTimers = new Map<string, number>()
  readonly pedestalTicks: PedestalSpec[] = []
  private pedestalColliders = new Map<number, PedestalSpec>()
  fieldActive(f: FizzlerSpec) {
    if (!f.disabledBy?.length) return true
    return !f.disabledBy[f.disableMode === 'all' ? 'every' : 'some'](id => this.buttons.get(id))
  }
  readonly splashes: CoolantImpact[] = []
  fizzles: Vector3[] = []
  impactPoint = new Vector3()
  buttons = new Map<string, boolean>()
  doors = new Map<string, number>()
  get pressed() {
    return this.buttons.get(this.level.buttons[0]?.id) ?? false
  }
  get doorOpen() {
    return this.doors.get(this.level.doors[0]?.id) ?? 0
  }
  gates: Pair = { blue: null, red: null }
  complete = false
  previousEye = new Vector3()
  private crouchDrop = 0
  private jumpSpeedLimit = Infinity
  private jumpBuffer = 0
  private coyoteTime = 0
  private fallSpeed = 0
  grounded = false
  landingSpeed = 0
  impactSpeed = 0
  shotPoint = new Vector3()
  shotNormal = new Vector3()
  private heldAcross: Gate | null = null
  constructor(readonly level: Chamber) {
    this.recoveryBounds = new Box3(new Vector3(...level.room.min), new Vector3(...level.room.max))
      .expandByPoint(new Vector3(...level.exitTrigger.min))
      .expandByPoint(new Vector3(...level.exitTrigger.max))
      .expandByScalar(0.1)
    for (const zone of level.hazards ?? []) this.recoveryBounds.expandByPoint(new Vector3(...zone.min))
    this.world.timestep = STEP

    for (const s of [...level.walls, ...level.glass]) {
      const collider = this.world.createCollider(
        R.ColliderDesc.cuboid(s.size[0] / 2, s.size[1] / 2, s.size[2] / 2)
          .setTranslation(...s.center)
          .setRotation(s.rotation ? new Quaternion(...s.rotation) : upright)
          .setCollisionGroups(groups(STATIC)),
      )
      if (level.glass.includes(s)) this.opticalGlass.add(collider.handle)
      this.wallColliders.set(s.id, collider)
      this.walls.set(collider.handle, s.id)
    }
    for (const g of level.glass)
      if (g.passesPortalShots) this.shotGlass.add(this.wallColliders.get(g.id)!.handle)
    this.funnels = new Funnels(this.world, this.walls, this.doorColliders, level.funnels ?? [], this.buttons)
    this.bridges = new Bridges(this.world, this.walls, level.bridges ?? [], this.buttons)
    for (const relay of level.relays ?? []) {
      const [x,y,z] = relay.center, halfHeight = (relay.height ?? 1)/2
      const crystal = this.world.createCollider(R.ColliderDesc.cylinder(halfHeight, relay.radius)
        .setTranslation(x,y+halfHeight,z).setCollisionGroups(groups(STATIC)))
      this.opticalGlass.add(crystal.handle)
    }
    for (const p of level.pedestals ?? []) {
      const axis = new Vector3(...(p.normal ?? [0, 1, 0])).normalize()
      const center = new Vector3(...p.center).addScaledVector(axis, .49)
      const collider = this.world.createCollider(R.ColliderDesc.cylinder(.49, .25)
        .setTranslation(center.x, center.y, center.z).setRotation(new Quaternion().setFromUnitVectors(upAxis, axis)))
      this.pedestalColliders.set(collider.handle, p)
      this.pedestalTimers.set(p.id, 0)
      this.buttons.set(p.id, false)
    }
    for (const f of level.fizzlers) {
      this.fields.push(
        this.world.createCollider(
          R.ColliderDesc.cuboid(f.size[0] / 2, f.size[1] / 2, f.size[2] / 2)
            .setTranslation(...f.center)
            .setRotation(new Quaternion(...(f.rotation ?? [0, 0, 0, 1])))
            .setSensor(true),
        ),
      )
    }
    for (const d of level.doors) {
      const open = Number(circuitPowered(d, this.buttons))
      this.doors.set(d.id, open)
      const q = new Quaternion(...(d.rotation ?? [0, 0, 0, 1]))
      this.precomputedDoors.push({
        spec: d,
        origin: new Vector3(...d.center),
        quat: q,
        invQuat: q.clone().invert(),
        axisY: upAxis.clone().applyQuaternion(q),
        axisZ: new Vector3(0, 0, 1).applyQuaternion(q),
      })
      this.leaves.set(
        d.id,
        [0, 1].map((i) => {
          const p = leafPosition(d, i, open)
          const leaf = this.world.createRigidBody(
            R.RigidBodyDesc.kinematicPositionBased()
              .setTranslation(p.x, p.y, p.z)
              .setRotation(q),
          )
          const collider = this.world.createCollider(
            R.ColliderDesc.cuboid(d.width / 4, d.height / 2, 0.095).setCollisionGroups(groups(STATIC)),
            leaf,
          )
          this.doorColliders.add(collider.handle)
          return leaf
        }),
      )
    }
    for (const plate of level.faithPlates ?? []) {
      const center = new Vector3(...plate.center)
      const normal = new Vector3(...plate.normal).normalize()
      const velocity = new Vector3(...plate.launchVelocity)
      const forward = velocity.clone().addScaledVector(normal, -normal.dot(velocity)).normalize()
      const side = forward.clone().cross(normal)
      this.precomputedPlates.push({ spec: plate, center, normal, velocity, forward, side })
    }
    const [x, y, z] = level.spawn.feet
    this.player = this.world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(x, y + 0.9, z)
        .lockRotations()
        .setCcdEnabled(true)
        .setCanSleep(false),
    )
    this.capsule = this.world.createCollider(
      R.ColliderDesc.capsule(0.58, 0.32).setMass(78).setFriction(0).setCollisionGroups(groups(PLAYER)),
      this.player,
    )
    this.beamTarget = new R.Capsule(this.capsule.halfHeight(), this.capsule.radius() + BEAM_RADIUS)
    for (const spec of level.cubes) {
      const body = this.world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(...(spec.initial ?? spec.spawn))
          .setCcdEnabled(true),
      )
      const h = spec.size / 2
      const collider = this.world.createCollider(
        R.ColliderDesc.cuboid(h, h, h).setMass(14).setFriction(0.72).setCollisionGroups(groups(CUBE)),
        body,
      )
      this.cubes.push({ dropAge: spec.dropper && !spec.initial && spec.spawn[1] > spec.dropper[1] - 2 ? 0 : Infinity, spec, body, collider, previous: new Vector3(), rotation: new Quaternion(), stepVelocity: new Vector3() })
    }
    for (const b of level.buttons) {
      this.buttons.set(b.id, false)
      // Bury the lower half of the rounded rim so the capsule rolls onto the flat plate.
      this.world.createCollider(
        R.ColliderDesc.roundCylinder(0.02, b.radius - 0.15, 0.2)
          .setContactSkin(0.00125)
          .setTranslation(b.center[0], b.center[1] + 0.109 - 0.22, b.center[2])
          .setCollisionGroups(groups(BODY)),
      )
    }
    this.world.step()
    this.sampleFloorButtons(vec(this.player.translation()), this.capsule.radius() + this.capsule.halfHeight())
    this.bridges.update(this.gates)
    this.traceLasers()
    this.syncCircuits()
    for (const door of level.doors) {
      const open = Number(circuitPowered(door, this.buttons))
      this.doors.set(door.id, open)
      this.leaves.get(door.id)!.forEach((leaf, i) => leaf.setTranslation(leafPosition(door, i, open), true))
    }
    this.funnels.trace(this.gates)
    this.savePose()
  }
  private sampleFloorButtons(pos: Vector3, footHeight: number) {
    for (const b of this.level.buttons) {
      const bx = b.center[0], by = b.center[1] + 0.109, bz = b.center[2], r = b.radius
      let active = Math.hypot(pos.x - bx, pos.z - bz) < r && Math.abs(pos.y - footHeight - by) < 0.09
      if (!active) {
        for (const c of this.cubes) {
          if (c === this.heldCube) continue
          const t = c.body.translation()
          if (Math.hypot(t.x - bx, t.z - bz) < r && Math.abs(t.y - support(c.collider, upAxis) - by) < 0.09) {
            active = true
            break
          }
        }
      }
      this.buttons.set(b.id, active)
    }
  }
  private syncCircuits() {
    this.fields.forEach((field, i) => {
      const active = this.fieldActive(this.level.fizzlers[i])
      if (active !== field.isEnabled()) {
        field.setEnabled(active)
        this.occupied.delete(field.handle)
      }
    })
    this.bridges.update(this.gates)
  }
  private savePose() {
    this.previousEye.copy(this.eye())
    for (const c of this.cubes) {
      c.previous.copy(c.body.translation())
      c.rotation.copy(c.body.rotation())
    }
  }
  get eyeHeight() { return 1.7 - this.crouchDrop }
  eye(out = new Vector3()) {
    out.copy(this.player.translation()).y += 0.8 - this.crouchDrop / 2
    return out
  }
  private updateStance(crouch: boolean) {
    const target = crouch ? 0.55 : 0
    if (this.crouchDrop === target) return
    const p = vec(this.player.translation())
    if (!crouch) {
      const head = p.clone().addScaledVector(upAxis, this.capsule.halfHeight())
      const obstruction = this.world.castShape(
        head, upright, upAxis, headProbe, 0, this.crouchDrop, false,
        R.QueryFilterFlags.EXCLUDE_SENSORS, this.capsule.collisionGroups(), this.capsule,
      )
      if (obstruction) return
    }
    const delta = Math.sign(target - this.crouchDrop) * Math.min(Math.abs(target - this.crouchDrop), 3.6 * STEP)
    this.crouchDrop += delta
    this.capsule.setShape(new R.Capsule(0.58 - this.crouchDrop / 2, 0.32))
    this.player.setTranslation(p.addScaledVector(upAxis, -delta / 2), true)
  }
  private ray(look: Vector3, range: number, ignoreHeld: boolean, origin = this.eye()) {
    const hit = this.world.castRayAndGetNormal(
      new R.Ray(origin, look),
      range,
      true,
      undefined,
      undefined,
      this.capsule,
      undefined,
      (c) => !(ignoreHeld && (this.bridges.contains(c) || this.shotGlass.has(c.handle))) && !(ignoreHeld && this.held && c.handle === this.crate.handle),
    )
    return (
      hit && {
        collider: hit.collider,
        normal: hit.normal,
        range: hit.timeOfImpact,
        point: origin.addScaledVector(look, hit.timeOfImpact),
      }
    )
  }
  shoot(key: ColorKey, look: Vector3) {
    const hit = this.ray(look, 40, true)
    this.shotPoint.copy(hit?.point ?? this.eye().addScaledVector(look, 40))
    this.shotNormal.copy(hit?.normal ?? look.clone().negate())
    if (!hit) return false
    const other = this.gates[key === 'blue' ? 'red' : 'blue']
    const g = this.level.panels
      .filter((p) => p.wall === this.walls.get(hit.collider.handle) && look.dot(new Vector3(...p.normal)) < 0)
      .map((p) => place(p, hit.point, other))
      .find(Boolean)
    if (!g) return false
    if (this.heldAcross && this.gates[key]) this.toggleHold(look)
    this.gates[key] = g
    this.syncHosts()
    this.bridges.update(this.gates)
    this.funnels.trace(this.gates)
    return true
  }
  clearPortals() {
    if (this.heldAcross) this.release()
    this.gates = { blue: null, red: null }
    this.emerging.clear()
    this.syncHosts()
    this.traceLasers()
    this.syncCircuits()
    this.funnels.trace(this.gates)
  }
  carryView(position: Vector3) {
    const entry = this.heldAcross,
      { blue, red } = this.gates
    return entry && blue && red
      ? position.applyMatrix4(transfer(entry, entry === blue ? red : blue))
      : position
  }
  interact(look: Vector3) {
    if (this.pedestalColliders.size) {
      const eye = this.eye()
      let p: PedestalSpec | undefined
      for (const candidate of this.pedestalColliders.values()) {
        const target = new Vector3(...candidate.center)
          .addScaledVector(new Vector3(...(candidate.normal ?? [0, 1, 0])), .88)
        const delta = target.sub(eye)
        const range = candidate.interactionRange ?? 2.4
        const aimed = candidate.interactionRange && delta.length() <= range && delta.angleTo(look) < .22
        const direction = aimed ? delta.normalize() : look
        const hit = this.world.castRay(new R.Ray(eye, direction), range, true,
          R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, this.capsule, undefined,
          collider => !(aimed && this.cubes.some(cube => cube.collider.handle === collider.handle))
            && !(this.heldCube && this.heldCube.collider.handle === collider.handle))
        if (hit && this.pedestalColliders.get(hit.collider.handle) === candidate) {
          p = candidate
          break
        }
      }
      if (p) {
        if (p.duration !== undefined) this.pedestalTimers.set(p.id, p.duration)
        this.buttons.set(p.id, p.duration !== undefined || !this.buttons.get(p.id))
        return p.id
      }
    }
    this.toggleHold(look)
  }
  toggleHold(look: Vector3) {
    if (this.heldCube) {
      let v = vec(this.player.linvel())
      const across = this.heldAcross
      if (across && this.gates.blue && this.gates.red)
        v = warpVelocity(v, transfer(across === this.gates.blue ? this.gates.red : this.gates.blue, across))
      if (this.heldCube.spec.kind === 'prism') {
        const forward = new Vector3(0, 0, 1).applyQuaternion(new Quaternion().copy(this.cube.rotation()))
        this.cube.setRotation(new Quaternion().setFromAxisAngle(upAxis, Math.atan2(forward.x, forward.z)), true)
      }
      this.cube.setLinvel(v, true)
      this.cube.setAngvel(zero, true)
      this.release()
      return
    }
    const reach = 2.85
    let hit = this.ray(look, reach, false)
    let across: Gate | null = null
    const { blue, red } = this.gates
    if (hit && blue && red) {
      const surface = hit
      const entry = [blue, red].find(g => g.panel.wall === this.walls.get(surface.collider.handle)
        && look.dot(new Vector3(...g.panel.normal)) < 0 && inOpening(surface.point, g, 0, 0))
      if (entry && hit.range + .002 < reach) {
        across = entry === blue ? red : blue
        const matrix = transfer(entry, across)
        const direction = look.clone().transformDirection(matrix)
        const origin = hit.point.clone().applyMatrix4(matrix).addScaledVector(direction, .002)
        hit = this.ray(direction, reach - hit.range - .002, false, origin)
      }
    }
    this.heldCube = this.cubes.find((c) => c.collider.handle === hit?.collider.handle) ?? null
    if (this.heldCube) {
      this.heldAcross = across
      this.funnels.leave(this.cube)
      this.cube.setGravityScale(0, true)
      this.crate.setCollisionGroups(groups(CUBE, ALL ^ PLAYER))
    }
  }
  private release() {
    this.heldCube?.body.setGravityScale(1, true)
    this.heldCube?.collider.setCollisionGroups(groups(CUBE))
    this.heldCube = null
    this.heldAcross = null
  }
  private litPrismHeight?: number
  private carry(look: Vector3) {
    const half = this.heldCube!.spec.size / 2
    const right = new Vector3(-look.z, 0, look.x).normalize()
    if (!right.lengthSq()) right.set(1, 0, 0)
    const down = new Vector3().crossVectors(look, right)
    const localDown = down.clone().applyQuaternion(new Quaternion().copy(this.cube.rotation()).invert())
    const extent = half * (Math.abs(localDown.x) + Math.abs(localDown.y) + Math.abs(localDown.z))
    const start = this.eye().addScaledVector(down, extent + 0.08)
    const { blue, red } = this.gates
    const linked =
      blue && red
        ? [
            [blue, red],
            [red, blue],
          ]
        : []
    const reach = 1.72
    const end = start.clone().addScaledVector(look, reach)
    const crossing = linked.find(([entry]) =>
      crossed(start, end, entry, ...openingMargins(this.crate, entry)),
    )
    const near =
      crossing?.[0] ??
      linked
        .map(([g]) => g)
        .find(
          (g) =>
            inOpening(start, g, ...openingMargins(this.crate, g)) &&
            Math.abs(distance(start, g)) < half + 0.05,
        )
    const sweep = (origin: Vector3, direction: Vector3, length: number, ignoreWall?: string) => {
      const hit = this.world.castShape(
        origin,
        this.cube.rotation(),
        direction,
        this.crate.shape,
        0.035,
        length,
        true,
        undefined,
        undefined,
        this.crate,
        undefined,
        (c) =>
          !c.isSensor() &&
          c.handle !== this.capsule.handle &&
          (!ignoreWall || this.walls.get(c.handle) !== ignoreWall),
      )
      return origin.clone().addScaledVector(direction, Math.max(0, hit?.time_of_impact ?? length))
    }
    let p = sweep(start, look, reach, near?.panel.wall)
    let portal = near
    if (crossing && crossed(start, p, crossing[0], ...openingMargins(this.crate, crossing[0]))) {
      const [entry, exit] = crossing,
        matrix = transfer(entry, exit)
      const remaining = distance(p, entry) / look.dot(new Vector3(...entry.panel.normal))
      const onPlane = p.clone().addScaledVector(look, -remaining).applyMatrix4(matrix)
      p = sweep(onPlane, warpVelocity(look, matrix), remaining, exit.panel.wall)
      portal = exit
    }
    // Apply the spring in the cube's physical space until its center actually crosses.
    const targetAcross = crossing && portal === crossing[1] ? crossing[1] : null
    if (blue && red) {
      const partner = (g: Gate) => (g === blue ? red : blue)
      if (targetAcross !== this.heldAcross) {
        if (targetAcross) p.applyMatrix4(transfer(targetAcross, partner(targetAcross)))
        if (this.heldAcross) p.applyMatrix4(transfer(partner(this.heldAcross), this.heldAcross))
      }
    }
    if (this.litPrismHeight !== undefined && !portal && !this.heldAcross) p.y = this.litPrismHeight
    const velocity = vec(this.cube.linvel())
    const acceleration = p
      .sub(vec(this.cube.translation()))
      .multiplyScalar(680)
      .addScaledVector(velocity, -49)
    this.cube.setLinvel(velocity.addScaledVector(acceleration, STEP).clampLength(0, 20), true)
    if (this.heldCube!.spec.kind === 'prism') return
    const facing = look.clone()
    if (this.heldAcross && blue && red)
      facing.transformDirection(transfer(this.heldAcross === blue ? red : blue, this.heldAcross))
    const target = new Quaternion().setFromAxisAngle(upAxis, Math.atan2(-facing.x, -facing.z))
    const error = target
      .multiply(new Quaternion().copy(this.cube.rotation()).invert())
    const sign = error.w < 0 ? -1 : 1
    const angular = vec(this.cube.angvel())
    angular
      .multiplyScalar(1 - 18 * STEP)
      .addScaledVector(new Vector3(error.x, error.y, error.z), sign * 180 * STEP)
    this.cube.setAngvel(angular, true)
  }
  private aimPrism(look: Vector3) {
    const eye = this.eye()
    const hit = this.world.castRay(new R.Ray(eye, look), 100, true, R.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined, this.crate, this.player)
    const range = hit?.timeOfImpact ?? 100
    const socket = this.firstSocket(eye, look, range)
    const target = eye.addScaledVector(look, socket?.range ?? range)
    const { blue, red } = this.gates
    if (blue && red && this.heldAcross)
      target.applyMatrix4(transfer(this.heldAcross === blue ? red : blue, this.heldAcross))
    const rotation = new Matrix4().lookAt(target, vec(this.cube.translation()), upAxis)
    const orientation = new Quaternion().copy(this.cube.rotation())
    orientation.slerp(new Quaternion().setFromRotationMatrix(rotation), 1 - Math.exp(-22 * STEP))
    this.cube.setRotation(orientation, true)
    this.cube.setAngvel(zero, true)
  }
  private syncHosts() {
    const blue = this.gates.blue?.panel.wall,
      red = this.gates.red?.panel.wall
    if (blue === this.hosts[0] && red === this.hosts[1]) return
    for (const id of this.wallBits.keys()) this.wallColliders.get(id)?.setCollisionGroups(groups(STATIC))
    this.wallBits.clear()
    if (blue) this.wallBits.set(blue, WALL_BLUE)
    if (red && red !== blue) this.wallBits.set(red, WALL_RED)
    for (const [id, bit] of this.wallBits) this.wallColliders.get(id)?.setCollisionGroups(groups(bit))
    this.hosts = [blue, red]
  }
  private transitMargins(collider: R.Collider, gate: Gate) {
    const margins = openingMargins(collider, gate)
    if (collider.handle === this.capsule.handle && gate.panel.up[1] === 1 && this.bridges.traversed.has(gate))
      margins[1] = -0.35
    return margins
  }
  private mask(p: Vector3, collider: R.Collider, velocity: Vector3) {
    let mask = ALL
    const { blue, red } = this.gates
    if (blue && red) {
      for (let gi = 0; gi < 2; gi++) {
        const g = gi === 0 ? blue : red
        const n = _maskNormal.fromArray(g.panel.normal),
          speed = velocity.dot(n),
          dist = distance(p, g)
        const extent = support(collider, n)
        if (this.emerging.get(collider.handle) === g) {
          if (dist >= 0 && dist < extent + 0.025 && speed >= 0 && inOpening(p, g, 0, 0)) {
            mask &= ~this.wallBits.get(g.panel.wall)!
            continue
          }
          this.emerging.delete(collider.handle)
        }
        if (Math.abs(dist) > extent + 0.06 + Math.abs(speed) * STEP) continue
        const floor = n.y > 0.999
        const travel = floor && collider === this.capsule ? dist - extent : dist
        let time = speed < -0.001 && travel > 0 ? -travel / speed : 0
        if (floor) {
          const gravity = -this.world.gravity.y * (collider.parent()?.gravityScale() ?? 1)
          if (travel < -0.03 || speed > 0 || (speed === 0 && gravity <= 0)) continue
          if (travel > 0 && gravity > 0)
            time = 2 * travel / (Math.sqrt(speed * speed + 2 * gravity * travel) - speed)
        }
        const crossingPoint = time ? _maskCross.copy(p).addScaledVector(velocity, time) : p
        const [mx, my] = this.transitMargins(collider, g)
        if (inOpening(crossingPoint, g, mx, my))
          mask &= ~this.wallBits.get(g.panel.wall)!
      }
    }
    return mask
  }
  private warp(body: R.RigidBody, before: Vector3) {
    const { blue, red } = this.gates
    if (!blue || !red) return null
    const after = vec(body.translation())
    for (const [entry, exit] of [
      [blue, red],
      [red, blue],
    ]) {
      // Use the same floor crossing datum as mask(), regardless of exit orientation.
      const feetFirst = body === this.player && entry.panel.normal[1] > 0.999
      const footOffset = feetFirst ? 0.9 - this.crouchDrop / 2 : 0
      const start = before.clone(),
        end = after.clone()
      start.y -= footOffset
      end.y -= footOffset
      // Rapier permits slight resting penetration. Walking onto a linked
      // opening from its rim must still produce a downward crossing.
      if (feetFirst && start.y <= entry.center.y && start.y >= entry.center.y - 0.03 && end.y < start.y)
        start.y = entry.center.y + 1e-6
      if (!crossed(start, end, entry, ...this.transitMargins(body.collider(0), entry))) continue
      after.copy(end)
      if (feetFirst) {
        const impact = distance(start, entry) / (distance(start, entry) - distance(end, entry))
        after.lerpVectors(start, end, impact)
      }
      const matrix = transfer(entry, exit)
      after.applyMatrix4(matrix)
      const normal = new Vector3(...exit.panel.normal)
      const clearance = body === this.player && Math.abs(normal.y) > 1e-6 ? support(this.capsule, normal) : 0
      if (feetFirst && normal.y > 0) {
        after.y += footOffset
        // Clear the ramp horizontally so capsule clearance adds no launch height.
        const horizontal = normal.clone().setY(0)
        if (horizontal.lengthSq() > 1e-6)
          after.addScaledVector(horizontal, (clearance - normal.y * footOffset) / horizontal.lengthSq())
      } else after.addScaledVector(normal, clearance)
      after.addScaledVector(normal, 0.012)
      this.emerging.set(body.collider(0).handle, exit)
      body.setTranslation(after, true)
      const velocity = warpVelocity(vec(body.linvel()), matrix)
      if (feetFirst && exit.panel.launchSpeed) {
        velocity.copy(normal).multiplyScalar(Math.max(exit.panel.launchSpeed, velocity.dot(normal)))
        this.alignedLaunch = true
        this.flight = true
      }
      body.setLinvel(velocity, true)
      const q = body.rotation()
      if (body !== this.player)
        body.setRotation(
          new Quaternion(q.x, q.y, q.z, q.w).premultiply(new Quaternion().setFromRotationMatrix(matrix)),
          true,
        )
      body.setAngvel(warpVelocity(vec(body.angvel()), matrix), true)
      return { matrix, entry, exit }
    }
    return null
  }
  shadowHit(p: Vector3, cube?: CubeState) {
    _shadowRay.origin.x = p.x
    _shadowRay.origin.y = p.y
    _shadowRay.origin.z = p.z
    return this.world.castRayAndGetNormal(
      _shadowRay,
      3,
      true,
      R.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      cube?.collider ?? this.capsule,
      undefined,
      (c) =>
        this.bridges.contains(c) || this.walls.has(c.handle) ||
        c.collisionGroups() === groups(BODY) ||
        c.parent()?.isKinematic() === true,
    )
  }
  // Socket faces are optical targets and have no rigid collider. The eye and
  // the beam must both intersect the same disk, including at close range.
  private firstSocket(start: Vector3, direction: Vector3, range: number) {
    let nearest: NonNullable<Chamber['receptacles']>[number] | undefined
    let nearestRange = range
    for (const socket of this.level.receptacles ?? []) {
      const normal = _sockNormal.fromArray(socket.normal)
      const incidence = direction.dot(normal)
      if (incidence >= -1e-6) continue
      const center = _sockCenter.fromArray(socket.center)
      const dist = _sockDelta.subVectors(center, start).dot(normal) / incidence
      if (dist < 0 || dist > nearestRange + 1e-5) continue
      if (_sockHit.copy(start).addScaledVector(direction, dist).distanceToSquared(center) <= socket.radius ** 2) {
        nearest = socket
        nearestRange = dist
      }
    }
    return nearest ? { id: nearest.id, center: nearest.center, range: nearestRange } : undefined
  }
  private traceLasers() {
    this.litPrismHeight = undefined
    this.laserSegments.length = 0
    const sockets = this.level.receptacles ?? []
    for (const socket of sockets) this.buttons.set(socket.id, false)
    let touchingPlayer = false
    const playerCenter = this.player.translation()
    this.beamTarget.halfHeight = this.capsule.halfHeight()
    let poolIndex = 0
    const pushSeg = (start: Vector3, end: Vector3, hasSparks: boolean) => {
      const entry = (this.laserPool[poolIndex++] ??= {
        start: new Vector3(),
        end: new Vector3(),
        sparkVec: new Vector3(),
        sparks: undefined,
      })
      entry.start.copy(start)
      entry.end.copy(end)
      if (hasSparks) {
        entry.sparkVec.copy(end)
        entry.sparks = entry.sparkVec
      } else {
        entry.sparks = undefined
      }
      this.laserSegments.push(entry)
    }
    for (const emitter of this.level.lasers ?? []) {
      const start = _laserStart.fromArray(emitter.origin)
      const direction = _laserDir.fromArray(emitter.direction).normalize()
      let ignore: R.Collider | undefined
      for (let hop = 0; hop < MAX_BEAM_SEGMENTS; hop++) {
        _laserRay.origin.x = start.x
        _laserRay.origin.y = start.y
        _laserRay.origin.z = start.z
        _laserRay.dir.x = direction.x
        _laserRay.dir.y = direction.y
        _laserRay.dir.z = direction.z
        const hit = this.world.castRay(_laserRay, 100, true, R.QueryFilterFlags.EXCLUDE_SENSORS,
          undefined, ignore, this.player, c => !this.opticalGlass.has(c.handle) && !this.bridges.contains(c))
        const hitRange = hit?.timeOfImpact ?? 100
        const socket = this.firstSocket(start, direction, hitRange)
        const powered = socket?.id, range = socket?.range ?? hitRange
        const playerRange = this.beamTarget.castRay(_laserRay, playerCenter, upright, range, true)
        const feedingHeldPrism = !powered && this.heldCube?.spec.kind === 'prism' &&
          hit?.collider.handle === this.heldCube.collider.handle
        if (!feedingHeldPrism && playerRange >= 0 && playerRange <= range) {
          pushSeg(start, _laserEnd.copy(start).addScaledVector(direction, playerRange), false)
          touchingPlayer = true
          break
        }
        const end = _laserEnd.copy(start).addScaledVector(direction, range)
        if (socket) {
          this.buttons.set(socket.id, true)
          pushSeg(start, end.fromArray(socket.center), true)
          break
        }
        if (!hit) {
          pushSeg(start, end, false)
          break
        }
        const prism = this.cubes.find(c => c.collider.handle === hit.collider.handle && c.spec.kind === 'prism')
        if (prism) {
          const pt = prism.body.translation()
          if (prism === this.heldCube) this.litPrismHeight = start.y + direction.y * range
          end.set(pt.x, pt.y, pt.z)
          pushSeg(start, end, false)
          start.copy(end)
          const pr = prism.body.rotation()
          direction.set(0, 0, 1).applyQuaternion(_laserQuat.set(pr.x, pr.y, pr.z, pr.w))
          ignore = prism.collider
          continue
        }
        const { blue, red } = this.gates
        const wallId = this.walls.get(hit.collider.handle)
        const entry =
          blue && red
            ? blue.panel.wall === wallId &&
              direction.dot(_axisVec.fromArray(blue.panel.normal)) < 0 &&
              inOpening(end, blue, 0, 0)
              ? blue
              : red.panel.wall === wallId &&
                  direction.dot(_axisVec.fromArray(red.panel.normal)) < 0 &&
                  inOpening(end, red, 0, 0)
                ? red
                : null
            : null
        if (!entry || !blue || !red) {
          pushSeg(start, end, true)
          break
        }
        pushSeg(start, end, false)
        const matrix = transfer(entry, entry === blue ? red : blue, _laserXform)
        direction.transformDirection(matrix)
        start.copy(end).applyMatrix4(matrix).addScaledVector(direction, 0.002)
        ignore = undefined
      }
    }
    for (const relay of this.level.relays ?? []) {
      if (relay.latched && this.buttons.get(relay.id)) continue
      this.buttons.set(relay.id, this.laserSegments.some(s => crossesRelay(s.start, s.end, relay)))
    }
    return touchingPlayer
  }
  private launchPlates(move: Vector3) {
    this.launches.length = 0
    for (const { spec: plate, center, normal, velocity, forward, side } of this.precomputedPlates) {
      this.plateAges.set(plate.id, (this.plateAges.get(plate.id) ?? Infinity) + STEP)
      const checkBody = (body: R.RigidBody, isPlayer: boolean) => {
        const key = plate.id + '/' + body.handle
        const cooldown = (this.launchCooldown.get(key) ?? 0) - STEP
        this.launchCooldown.set(key, Math.max(0, cooldown))
        const cycling = plate.singleOccupant && this.plateAges.get(plate.id)! < (plate.cooldown ?? 0.65)
        if (cycling || cooldown > 0 || vec(body.linvel(), _plateVel).dot(normal) > 1) return
        const extent = support(body.collider(0), normal)
        const delta = vec(body.translation(), _plateDelta).sub(center)
        const feet = delta.dot(normal) - extent
        if (feet < -0.12 || feet > plate.size[1] + 0.06 ||
            Math.abs(delta.dot(forward)) > plate.size[0]/2 || Math.abs(delta.dot(side)) > plate.size[2]/2) return
        // The moving carriage registers both payloads on the same firing axis.
        body.setTranslation(_plateDelta.copy(center).addScaledVector(normal, plate.size[1] + extent), true)
        body.setLinvel(velocity, true)
        body.setAngvel(zero, true)
        if (isPlayer) {
          this.launchInput.copy(move)
          this.steering = false
          this.flight = true
          this.grounded = false
          this.jumpBuffer = this.coyoteTime = 0
        } else body.setRotation(upright, true)
        this.launchCooldown.set(key, plate.cooldown ?? 0.65)
        this.plateAges.set(plate.id, 0)
        this.launches.push(center)
      }
      if (!plate.singleOccupant || !this.heldCube) checkBody(this.player, true)
      for (const c of this.cubes) if (c !== this.heldCube) checkBody(c.body, false)
    }
  }
  private respawnCube(cube: CubeState) {
    if (cube === this.heldCube) this.release()
    this.funnels.leave(cube.body)
    this.emerging.delete(cube.collider.handle)
    cube.body.setTranslation(new Vector3(...cube.spec.spawn),true)
    cube.body.setRotation(upright,true)
    cube.body.setLinvel(zero,true)
    cube.body.setAngvel(zero,true)
    cube.releaseDelay = Math.max(0, (cube.spec.dropInterval ?? 0) - cube.dropAge)
    cube.dropAge = cube.releaseDelay ? Infinity : 0
    cube.body.setEnabled(!cube.releaseDelay)
    cube.previous.copy(cube.body.translation())
    cube.rotation.copy(upright)
  }
  private hazard(pos: Vector3, extent: number, player = false) {
    return this.level.hazards?.find(({min,max,playerOnly}) =>
      (!playerOnly || player) && pos.x >= min[0] && pos.x <= max[0] && pos.z >= min[2] && pos.z <= max[2]
      && pos.y - extent <= max[1] && pos.y + extent >= min[1])
  }
  step(input: Input): Matrix4 | null {
    this.syncHosts()
    this.pedestalTicks.length = 0
    for (const pedestal of this.level.pedestals ?? []) {
      const id = pedestal.id, seconds = this.pedestalTimers.get(id)!
      if (!seconds || pedestal.duration === undefined) continue
      const elapsedSteps = Math.round((pedestal.duration - seconds) / STEP) + 1
      const remaining = Math.max(0, pedestal.duration - elapsedSteps * STEP)
      if (elapsedSteps % Math.round(1 / STEP) === 0) this.pedestalTicks.push(pedestal)
      this.pedestalTimers.set(id, remaining)
      this.buttons.set(id, remaining > 0)
    }
    this.bridges.update(this.gates)
    this.funnels.trace(this.gates, this.doorsDirty)
    this.doorsDirty = false
    this.alignedLaunch = false
    this.playerFizzled = false
    this.playerReset = false
    for (const cube of this.cubes) {
      cube.dropAge += STEP
      if (cube.releaseDelay) {
        cube.releaseDelay = Math.max(0, cube.releaseDelay - STEP)
        if (cube.releaseDelay < 1e-9) {
          cube.releaseDelay = 0
          cube.dropAge = 0
          cube.body.setEnabled(true)
        }
      }
    }
    this.fizzles.length = 0
    this.splashes.length = 0
    this.launchPlates(input.move)
    this.savePose()
    this.updateStance(!!input.crouch)
    const p = vec(this.player.translation(), _stepP)
    const velocity = vec(this.player.linvel(), _stepVel)
    if (velocity.y < -1.5 && this.gates.blue && this.gates.red) {
      for (let gi = 0; gi < 2; gi++) {
        const gate = gi === 0 ? this.gates.blue : this.gates.red
        const height = p.y - gate.center.y
        if (gate.panel.normal[1] < 0.999 || height < 0 || height > 4) continue
        const dx = gate.center.x - p.x, dz = gate.center.z - p.z
        if (Math.hypot(dx, dz) > RX + 0.15) continue
        velocity.x += (dx * 5 - velocity.x) * 12 * STEP
        velocity.z += (dz * 5 - velocity.z) * 12 * STEP
      }
    }
    const playerMask = this.mask(p, this.capsule, velocity)
    const footHeight = 0.9 - this.crouchDrop / 2
    const hit = this.world.castShape(
      _stepProbe.copy(p).addScaledVector(upAxis, 0.18 - footHeight), upright, downAxis, footProbe,
      0, 0.185, true, R.QueryFilterFlags.EXCLUDE_SENSORS, groups(PLAYER, playerMask), this.capsule,
    )
    const onFloor = !!hit && hit.normal1.y > 0.65 && velocity.dot(hit.normal1) <= 0.12
    this.cushionedLanding = this.flight || this.funnelExit > 0
    this.landingSpeed = onFloor && !this.grounded ? this.fallSpeed : 0
    this.fallSpeed = onFloor ? 0 : Math.max(this.fallSpeed, -velocity.y)
    this.coyoteTime = onFloor ? 0.09 : Math.max(0, this.coyoteTime - STEP)
    this.jumpBuffer = input.jump ? 0.11 : Math.max(0, this.jumpBuffer - STEP)
    const jumping = this.jumpBuffer > 0 && this.coyoteTime > 0
    this.grounded = onFloor && !jumping
    if (onFloor) this.jumpSpeedLimit = Infinity
    if (jumping) {
      this.jumpSpeedLimit = Math.max(
        this.crouchDrop > 0 ? 2.1 : RUN_SPEED,
        Math.hypot(velocity.x, velocity.z),
      )
      velocity.y = 6.15
      this.jumpBuffer = this.coyoteTime = 0
    }
    // The probe still grants a jump at a lip after the capsule has started falling.
    const traction = this.grounded && velocity.y > -0.02
    if (traction) {
      const speed = Math.hypot(velocity.x, velocity.z)
      const braking = input.move.lengthSq() === 0 ? 10 : 0
      const drop = (Math.max(speed, 1.6) * 6 + braking) * STEP
      const friction = speed ? Math.max(0, speed - drop) / speed : 0
      velocity.x *= friction
      velocity.z *= friction
    }
    const wishSpeed = Math.min(input.move.length(), this.crouchDrop > 0 ? 2.1 : SPRINT_SPEED)
    if (onFloor) this.flight = false
    // Walking onto a plate should preserve its surveyed arc until the player steers.
    if (this.flight && input.move.distanceToSquared(this.launchInput) > .04) this.steering = true
    if (wishSpeed && this.flight && this.steering) {
      const direction = _stepDir.copy(input.move).normalize()
      const speed = Math.hypot(velocity.x, velocity.z)
      if (speed > 1.3) {
        const sideX = -velocity.z / speed, sideZ = velocity.x / speed
        const lateral = direction.x * sideX + direction.z * sideZ
        const push = Math.sign(lateral) * Math.max(0, Math.abs(lateral) - .1) * 2.4 * STEP
        velocity.x += sideX * push
        velocity.z += sideZ * push
      } else {
        const add = Math.min(wishSpeed, 1.3) - velocity.dot(direction)
        velocity.addScaledVector(direction, Math.max(0, Math.min(add, 2.4 * STEP)))
      }
    }
    if (wishSpeed && !this.flight) {
      const direction = _stepDir.copy(input.move).normalize()
      const cap = traction ? wishSpeed : Math.min(1.3, wishSpeed)
      const add = cap - velocity.dot(direction)
      const maxSpeed = Math.max(wishSpeed, traction ? Math.hypot(velocity.x, velocity.z) : this.jumpSpeedLimit)
      velocity.addScaledVector(direction, Math.max(0, Math.min(add, cap * (traction ? 10 : 13) * STEP)))
      const speed = Math.hypot(velocity.x, velocity.z)
      if (speed > maxSpeed) {
        velocity.x *= maxSpeed / speed
        velocity.z *= maxSpeed / speed
      }
    }
    this.funnelExit = Math.max(0, this.funnelExit - STEP)
    const tube = this.funnelExit === 0 && this.funnels.at(p)
    if (tube) this.cushionedLanding = true
    if (tube && !input.jump) {
      vec(this.player.linvel(), velocity)
      this.funnels.transport(this.player, p, velocity, tube, STEP, input.move)
      this.grounded = false
    } else {
      this.funnels.leave(this.player)
      if (tube && input.jump) {
        this.funnelExit = .85
        if (Math.abs(tube.direction.y) > .7 && input.move.lengthSq() < .01) {
          const outward = _stepDir.copy(input.look).setY(0)
          if (outward.lengthSq() < .001) outward.set(1, 0, 0)
          velocity.addScaledVector(outward.normalize(), 3.6)
        } else velocity.addScaledVector(input.move, .85)
        velocity.y = 6.15
      }
    }
    // Use the final movement input for the contact filter as well as the sweep.
    this.capsule.setCollisionGroups(groups(PLAYER, this.mask(p, this.capsule, velocity)))
    this.player.setLinvel(velocity, true)
    if (this.held) this.carry(input.look)
    for (const c of this.cubes) {
      const v = vec(c.body.linvel(), c.stepVelocity)
      if (c !== this.heldCube) {
        const tube = this.funnels.at(c.previous)
        if (tube) {
          this.funnels.transport(c.body, c.previous, v, tube, STEP)
          c.body.setLinvel(v, true)
        } else this.funnels.leave(c.body)
      }
      c.collider.setCollisionGroups(
        groups(CUBE, this.mask(c.previous, c.collider, v) & (c === this.heldCube ? ~PLAYER : ALL)),
      )
    }
    this.world.step()
    for (const f of this.fields) {
      if (!f.isEnabled()) continue
      if (touchesField(f, this.capsule, p)) {
        if (!this.occupied.has(f.handle)) {
          this.clearPortals()
          this.playerFizzled = true
          this.fizzles.push(vec(f.translation()))
        }
        this.occupied.add(f.handle)
      } else this.occupied.delete(f.handle)
    }
    const warped = this.warp(this.player, p)
    if (warped) {
      this.launchInput.copy(input.move)
      this.steering = false
      this.previousEye.copy(this.eye(_stepPos))
      this.coyoteTime = this.fallSpeed = 0
      this.jumpSpeedLimit = Infinity
    }
    this.impactSpeed = 0
    for (const c of this.cubes) {
      const field = this.fields.find((f) => f.isEnabled() && touchesField(f, c.collider, c.previous))
      const transit = field ? null : this.warp(c.body, c.previous)
      const pos = vec(c.body.translation(), _stepCubePos)
      const impact = c.stepVelocity.distanceTo(vec(c.body.linvel(), _stepCubeVel))
      if (!transit && c !== this.heldCube && impact > this.impactSpeed) {
        this.impactSpeed = impact
        this.impactPoint.copy(pos)
      }
      const coolant = this.hazard(pos, support(c.collider, upAxis))
      if (field || coolant || !this.recoveryBounds.containsPoint(pos)) {
        const snapshot = pos.clone()
        if (coolant) this.splashes.push({
          center: snapshot, rotation: new Quaternion().copy(c.body.rotation()),
          surfaceY: coolant.max[1], size: c.spec.size,
        })
        this.fizzles.push(snapshot)
        this.respawnCube(c)
      } else if (c === this.heldCube && !!warped !== !!transit) {
        this.heldAcross = this.heldAcross ? null : (transit?.exit ?? warped!.entry)
      } else if (!transit) continue
      c.previous.copy(c.body.translation())
      c.rotation.copy(c.body.rotation())
    }
    const pos = vec(this.player.translation(), _stepPos)
    if (pos.y < this.level.room.min[1] - 1.2 || this.hazard(pos, footHeight, true) || (this.level.hazards && !this.recoveryBounds.containsPoint(pos))) {
      if (this.heldCube) this.respawnCube(this.heldCube)
      this.funnels.leave(this.player)
      this.funnelExit = 0
      this.playerReset = true
      this.flight = this.grounded = false
      this.crouchDrop = this.jumpBuffer = this.coyoteTime = this.fallSpeed = 0
      this.capsule.setShape(new R.Capsule(0.58, 0.32))
      pos.set(...this.level.spawn.feet).addScaledVector(upAxis, 0.9)
      this.player.setTranslation(pos, true)
      this.player.setLinvel(zero, true)
      this.emerging.delete(this.capsule.handle)
      this.previousEye.copy(this.eye(_stepCubePos))
    }
    if (this.heldCube?.spec.kind === 'prism') this.aimPrism(warped ? warpVelocity(input.look, warped.matrix) : input.look)
    const touchingBeam = this.traceLasers()
    // Count fixed ticks so the 480th contact step reaches exactly four seconds.
    this.laserBurn = Math.max(0, Math.round(this.laserBurn / STEP) + (touchingBeam ? 1 : -2)) * STEP
    this.sampleFloorButtons(pos, footHeight)
    this.syncCircuits()
    for (const door of this.precomputedDoors) {
      const d = door.spec
      const open = this.doors.get(d.id)!
      let stayOpen = circuitPowered(d, this.buttons)
      if (!stayOpen && open > 0) {
        const inside = (c: R.Collider) => {
          const v = vec(c.translation(), _doorLocal).sub(door.origin).applyQuaternion(door.invQuat)
          return (
            Math.abs(v.z) < support(c, door.axisZ) + 0.055 &&
            Math.abs(v.x) < d.width / 2 &&
            v.y > -support(c, door.axisY) &&
            v.y < d.height + support(c, door.axisY)
          )
        }
        stayOpen = inside(this.capsule) || this.cubes.some((c) => inside(c.collider))
      }
      const next = Math.max(0, Math.min(1, open + STEP * (stayOpen ? 1.45 : -5.5)))
      if (next !== open) {
        this.doors.set(d.id, next)
        this.doorsDirty = true
        const leaves = this.leaves.get(d.id)!
        leaves[0].setNextKinematicTranslation(leafPosition(d, 0, next, _leafPos))
        leaves[1].setNextKinematicTranslation(leafPosition(d, 1, next, _leafPos))
      }
    }
    const trigger = this.level.exitTrigger
    this.complete ||=
      pos.x >= trigger.min[0] && pos.x <= trigger.max[0] &&
      pos.y >= trigger.min[1] && pos.y <= trigger.max[1] &&
      pos.z >= trigger.min[2] && pos.z <= trigger.max[2]
    return warped?.matrix ?? null
  }
}
