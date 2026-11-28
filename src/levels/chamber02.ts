import type { Chamber, Panel, Point, Solid } from './schema'

// Author axis-aligned masonry by its surveyed bounds. All consumers receive the same solids.
function block(id: string, x: number, X: number, y: number, Y: number, z: number, Z: number): Solid {
  return { id, center: [(x + X) / 2, (y + Y) / 2, (z + Z) / 2], size: [X - x, Y - y, Z - z] }
}
const up: Point = [0, 1, 0]
function panel(
  id: string,
  wall: string,
  origin: Point,
  normal: Point,
  right: Point,
  width: number,
  height: number,
  vertical: Point = up,
): Panel {
  return { id, wall, origin, normal, right, up: vertical, halfWidth: width / 2, halfHeight: height / 2 }
}
const q = Math.SQRT1_2
const rampRotation: Solid['rotation'] = [0, 0, -Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)]
export const chamber02: Chamber = {
  id: 'chamber02',
  number: '02',
  title: 'The Conduit',
  brief:
    'Two circuits cross the divide. Recover both weighted cubes and use the depth of the pit to reach the eastern chamberlock.',
  room: { min: [0, 0, 0], max: [22, 14, 12] },
  dropperFeed: { panel: 'P_RAMP', cube: 'cube-2' },
  observationWall: 'observatory',
  spawn: { feet: [2.2, 5, 6], target: [15.8, 7.9, 6.8] },
  walls: [
    block('floor', 0, 22, -0.24, 0, 0, 12),
    block('ceiling', 0, 22, 14, 14.24, 0, 12),
    block('left', -0.24, 0, 0, 14, 0, 12),
    block('south', 0, 22, 0, 14, 12, 12.24),
    block('north-west', 0, 6.5, 0, 14, -0.24, 0),
    block('observatory', 6.5, 15, 0, 14, -0.24, 0),
    block('north-sanctuary', 15, 22, 0, 14, -0.24, 0),
    block('west-floor', 0, 6.5, 0, 5, 0, 12),
    block('gallery-floor', 0, 6.5, 7.84, 8.2, 0, 4.2),
    block('gallery-screen', 0, 4.7, 8.2, 11.5, 4.12, 4.2),
    block('gallery-sill', 4.7, 6.5, 8.2, 8.84, 4.12, 4.2),
    block('pit-west', 7.02, 7.2, 0, 4.9, 1.32, 5.24),
    block('pit-east', 10.4, 10.58, 0, 4.9, 1.32, 5.24),
    block('pit-north', 7.2, 10.4, 0, 4.9, 1.32, 1.5),
    block('pit-south-left', 7.2, 8, 0, 4.9, 5.06, 5.24),
    block('pit-south-right', 9.6, 10.4, 0, 4.9, 5.06, 5.24),
    block('pit-access-lintel', 8, 9.6, 2.35, 4.9, 5.06, 5.24),
    block('spur-floor', 6.5, 14.8, 4.67, 5, 9, 12),
    block('east-floor', 15, 22, 0, 9.2, 0, 12),
    block('wing', 15, 15.24, 9.2, 14, 0, 4.5),
    block('wing-return', 15, 20.75, 9.2, 14, 3.72, 3.94),
    block('east-north', 22, 22.24, 9.2, 14, 0, 4.9),
    block('east-south', 22, 22.24, 9.2, 14, 7.1, 12),
    block('lintel', 22, 22.24, 12, 14, 4.9, 7.1),
    block('alcove-floor', 22, 24.8, 8.96, 9.2, 4.9, 7.1),
    block('alcove-roof', 22, 24.8, 12, 12.24, 4.9, 7.1),
    block('alcove-end', 24.8, 25.04, 9.2, 12, 4.9, 7.1),
    block('alcove-north', 22, 24.8, 9.2, 12, 4.66, 4.9),
    block('alcove-south', 22, 24.8, 9.2, 12, 7.1, 7.34),
    { id: 'launch', center: [5 - 0.1 * q, 6.2 - 0.1 * q, 7.7], size: [2.6, 0.2, 3], rotation: rampRotation },
  ],
  glass: [
    { id: 'spur-north', center: [11.65, 6.3, 9.0], size: [0.12, 2.6, 6.3], rotation: [0, q, 0, q] },
    block('spur-east', 14.68, 14.8, 5, 7.6, 9, 12),
  ],
  panels: [
    panel('P_NW', 'left', [0, 9.7, 2.1], [1, 0, 0], [0, 0, -1], 2.6, 3),
    panel('P_SPUR', 'south', [12.8, 6.5, 12], [0, 0, -1], [-1, 0, 0], 3.2, 3),
    panel('P_PIT', 'floor', [8.8, 0, 3.28], [0, 1, 0], [1, 0, 0], 3.2, 3.56, [0, 0, -1]),
    { ...panel('P_RAMP', 'launch', [5, 6.2, 7.7], [q, q, 0], [0, 0, -1], 3, 2.6, [-q, q, 0]), launchSpeed: 17.2 },
    panel('P_EAST', 'north-sanctuary', [19, 10.7, 0], [0, 0, 1], [1, 0, 0], 3, 3),
    panel('P_LOW', 'west-floor', [6.5, 1.5, 5.75], [1, 0, 0], [0, 0, -1], 3, 3),
    panel('P_W_RESCUE', 'south', [3, 6.4, 12], [0, 0, -1], [-1, 0, 0], 3, 2.8),
  ],
  cubes: [
    { id: 'cube-1', spawn: [2.2, 8.65, 2.1], size: 0.85 },
    { id: 'cube-2', spawn: [12.6, 5.45, 10.5], size: 0.85, dropper: [12.6, 13.5, 10.5] },
  ],
  buttons: [
    { id: 'btn-a', center: [3.6, 5, 2.2], radius: 0.85 },
    { id: 'btn-b', center: [18.5, 9.2, 6], radius: 0.85 },
  ],
  fizzlers: [block('grill', 8.45, 8.55, 5, 14, 9, 12)],
  doors: [
    {
      id: 'pit-shutter',
      kind: 'shutter',
      center: [8.8, 5, 1.5],
      width: 3.2,
      height: 3.56,
      rotation: [q, 0, 0, q],
      requiredButtons: ['btn-a'],
      wires: [
        {
          buttonId: 'btn-a',
          points: [
            [3.6, 5.025, 2.2],
            [6.52, 5.025, 2.2],
            [6.52, 0.025, 2.2],
            [7.00, 0.025, 2.2],
            [7.00, 4.92, 2.2],
            [7.18, 4.92, 2.2],
          ],
        },
      ],
    },
    {
      id: 'exit',
      kind: 'chamberlock',
      center: [22, 9.2, 6],
      width: 2.2,
      height: 2.8,
      alcoveDepth: 2.8,
      rotation: [0, -q, 0, q],
      requiredButtons: ['btn-a', 'btn-b'],
      wires: [
        {
          buttonId: 'btn-a',
          points: [
            [3.6, 5.025, 2.2],
            [3.6, 5.025, 0.022],
            [6.8, 5.025, 0.022],
            [6.8, 12.7, 0.022],
            [21.978, 12.7, 0.022],
            [21.978, 12.7, 4.55],
            [21.978, 10.75, 4.55],
          ],
        },
        {
          buttonId: 'btn-b',
          points: [
            [18.5, 9.225, 6],
            [18.5, 9.225, 7.5],
            [21.978, 9.225, 7.5],
            [21.978, 10.75, 7.5],
          ],
        },
      ],
    },
  ],
  exitTrigger: { min: [23.55, 9.2, 4.9], max: [24.8, 12, 7.1] },
  annotations: [
    {
      label: '01 · Transfer',
      paths: [
        [
          [12.8, 6.5, 12],
          [0, 9.7, 2.1],
        ],
      ],
    },
    {
      label: '02 · Circuit A',
      paths: [
        [
          [2.2, 8.65, 2.1],
          [6.2, 8.2, 4.3],
          [3.6, 5, 2.2],
        ],
      ],
    },
    {
      label: '03 · Super-drop',
      paths: [
        [
          [6.5, 8.2, 3.1],
          [8.8, 0, 3.1],
        ],
        [
          [5, 6.2, 7.7],
          [12, 10.3, 7.7],
          [17.4, 9.2, 7.7],
        ],
      ],
    },
    {
      label: '04 · Freight return',
      paths: [
        [
          [19, 10.7, 0],
          [12.8, 6.5, 12],
        ],
      ],
    },
    {
      label: '05 · Circuit B',
      paths: [
        [
          [18.5, 9.2, 6],
          [23.55, 9.2, 6],
        ],
      ],
    },
  ],
}
