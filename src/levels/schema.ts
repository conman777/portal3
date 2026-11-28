export type Point = [number, number, number]
export interface Solid {
  /** Fit ceiling suspension rods to this elevated equipment frame. */
  ceilingHung?: boolean
  id: string
  center: Point
  rotation?: [number, number, number, number]
  size: Point
}
export interface Panel {
  id: string
  wall: string
  origin: Point
  right: Point
  up: Point
  normal: Point
  /** Minimum outward speed for an assisted floor-to-ramp launch. */
  launchSpeed?: number
  halfWidth: number
  halfHeight: number
}
export interface Annotation {
  label: string
  paths: Point[][]
}
export interface LaserEmitterSpec {
  id: string
  origin: Point
  direction: Point
}
export interface LaserReceptacleSpec {
  id: string
  center: Point
  normal: Point
  radius: number
}
export type CircuitWire = { buttonId: string; points: Point[]; indicatorNormal?: Point }
export interface LaserRelaySpec {
  /** Retain the first beam contact until the chamber is reset. */
  latched?: boolean
  id: string
  /** Floor mount, with the crystal extending upward. */
  center: Point
  radius: number
  height?: number
}
export interface PedestalSpec {
  interactionRange?: number
  id: string
  center: Point
  normal?: Point
  /** Timed when specified. A maintained switch toggles on each activation. */
  duration?: number
}
export interface BridgeEmitterSpec extends LaserEmitterSpec {
  up: Point
  width: number
  inverted?: boolean
  requiredButtons?: string[]
  wires?: CircuitWire[]
  thickness: number
}
export interface FunnelEmitterSpec extends LaserEmitterSpec {
  orButtons?: boolean
  /** Surveyed free-flight cutoff measured from the projector. */
  maxLength?: number
  radius: number
  requiredButtons?: string[]
  inverted?: boolean
  reversedBy?: string[]
  wires?: CircuitWire[]
}
export interface FaithPlateSpec {
  /** Freight carriages rated for either one passenger or one loose payload. */
  singleOccupant?: boolean
  id: string
  center: Point
  normal: Point
  size: Point
  launchVelocity: Point
  cooldown?: number
}
export interface CubeSpec {
  kind?: 'standard' | 'prism'
  id: string
  initial?: Point
  spawn: Point
  size: number
  dropInterval?: number
  dropper?: Point
}
export interface ButtonSpec {
  id: string
  center: Point
  radius: number
}
export interface DoorSpec {
  id: string
  kind: 'chamberlock' | 'shutter'
  wall?: string
  /** Bottom-center in the door's local upright frame. */
  center: Point
  width: number
  height: number
  rotation?: Solid['rotation']
  alcoveDepth?: number
  requiredButtons: string[]
  inverted?: boolean
  orButtons?: boolean
  wires: CircuitWire[]
}
export interface FizzlerSpec extends Solid {
  disabledBy?: string[]
  disableMode?: 'any' | 'all'
  wires?: CircuitWire[]
}
export interface Chamber {
  id: string
  number: string
  difficulty?: 'standard' | 'hard' | 'very-hard' | 'master' | 'grandmaster' | 'architect' | 'singularity'
  title: string
  brief?: string
  room: { min: Point; max: Point }
  dropperFeed?: { panel: string; cube: string }
  probePosition?: Point
  observationWall?: string
  walls: Solid[]
  glass: (Solid & { passesPortalShots?: boolean })[]
  panels: Panel[]
  spawn: { feet: Point; target: Point }
  cubes: CubeSpec[]
  funnels?: FunnelEmitterSpec[]
  bridges?: BridgeEmitterSpec[]
  faithPlates?: FaithPlateSpec[]
  hazards?: { min: Point; max: Point; playerOnly?: boolean }[]
  relays?: LaserRelaySpec[]
  pedestals?: PedestalSpec[]
  lasers?: LaserEmitterSpec[]
  receptacles?: LaserReceptacleSpec[]
  buttons: ButtonSpec[]
  doors: DoorSpec[]
  fizzlers: FizzlerSpec[]
  exitTrigger: { min: Point; max: Point }
  annotations: Annotation[]
}
