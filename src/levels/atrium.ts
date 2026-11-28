import type { Chamber, DoorSpec, Panel, Point, Solid } from './schema'

export function slab(id: string, x: number, X: number, y: number, Y: number, z: number, Z: number): Solid {
  return { id, center: [(x + X) / 2, (y + Y) / 2, (z + Z) / 2], size: [X - x, Y - y, Z - z] }
}

/** Transverse glazing use local Z for their span and local X for the frame thickness. */
export function transversePane(id: string, x: number, X: number, y: number, Y: number, z: number, Z: number): Solid {
  const pane = slab(id, x, X, y, Y, z, Z)
  pane.size = [Z - z, Y - y, X - x]
  pane.rotation = [0, Math.SQRT1_2, 0, Math.SQRT1_2]
  return pane
}

export function panel(
  id: string,
  wall: string,
  origin: Point,
  normal: Point,
  right: Point,
  up: Point = [0, 1, 0],
): Panel {
  // Registration surfaces precisely constrain the aperture, including off-centre shots.
  return { id, wall, origin, normal, right, up, halfWidth: 0.8, halfHeight: 1.13 }
}

export function atrium(height: number, depth: number, exitY: number, exitZ: number, wire: Point[], width = 22) {
  const lo = exitZ - 1.1,
    hi = exitZ + 1.1,
    top = exitY + 2.8
  const walls = [
    slab('floor', 0, width, -0.24, 0, 0, depth),
    slab('ceiling', 0, width, height, height + 0.24, 0, depth),
    slab('left', -0.24, 0, 0, height, 0, depth),
    slab('south', 0, width, 0, height, depth, depth + 0.24),
    slab('observatory', 0, width, 0, height, -0.24, 0),
    slab('east-north', width, width + 0.24, 0, height, 0, lo),
    slab('east-south', width, width + 0.24, 0, height, hi, depth),
    slab('lintel', width, width + 0.24, top, height, lo, hi),
    slab('sill', width, width + 0.24, 0, exitY, lo, hi),
    slab('alcove-floor', width, width + 2.8, exitY - 0.24, exitY, lo, hi),
    slab('alcove-roof', width, width + 2.8, top, top + 0.24, lo, hi),
    slab('alcove-end', width + 2.8, width + 3, exitY, top, lo, hi),
    slab('alcove-north', width, width + 2.8, exitY, top, lo - 0.2, lo),
    slab('alcove-south', width, width + 2.8, exitY, top, hi, hi + 0.2),
  ]
  const door: DoorSpec = {
    id: 'exit',
    kind: 'chamberlock',
    center: [width, exitY, exitZ],
    width: 2.2,
    height: 2.8,
    rotation: [0, -Math.SQRT1_2, 0, Math.SQRT1_2],
    alcoveDepth: 2.8,
    requiredButtons: ['ballast'],
    wires: [{ buttonId: 'ballast', points: wire }],
  }
  const exitTrigger: Chamber['exitTrigger'] = { min: [width + 1.5, exitY, lo], max: [width + 2.8, top, hi] }
  return { walls, doors: [door], exitTrigger }
}
