import type { Chamber, Panel, Point, Solid } from './schema'

function slab(id: string, x: number, X: number, y: number, Y: number, z: number, Z: number): Solid {
  return { id, center: [(x + X) / 2, (y + Y) / 2, (z + Z) / 2], size: [X - x, Y - y, Z - z] }
}
const q = Math.SQRT1_2
function panel(
  id: string,
  wall: string,
  origin: Point,
  normal: Point,
  right: Point,
  up: Point = [0, 1, 0],
  halfWidth = 0.88,
  halfHeight = 1.12,
): Panel {
  return { id, wall, origin, normal, right, up, halfWidth, halfHeight }
}
export const chamber03: Chamber = {
  id: 'chamber03',
  number: '03',
  title: 'The Refraction Chamber',
  brief:
    'Intercept the overhead beam to release the redirection prism. Align its lens with the shielded socket and supply ballast to the second circuit.',
  room: { min: [0, 0, 0], max: [20, 11, 12] },
  observationWall: 'observatory',
  spawn: { feet: [3, 3, 8.6], target: [15, 5.5, 5.8] },
  walls: [
    slab('floor', 0, 20, -0.24, 0, 0, 12),
    slab('ceiling', 0, 20, 11, 11.24, 0, 12),
    slab('left', -0.24, 0, 0, 11, 0, 12),
    slab('south', 0, 20, 0, 11, 12, 12.24),
    slab('observatory', 0, 13.5, 0, 11, -0.24, 0),
    slab('north-vault', 13.5, 20, 0, 11, -0.24, 0),
    slab('west-floor', 0, 6.5, 0, 3, 0, 12),
    slab('east-floor', 13.5, 20, 0, 3, 0, 12),
    slab('catwalk-floor', 6.5, 13.5, 2.64, 3, 9.2, 12),
    slab('balcony-floor', 0, 5.2, 5.48, 5.8, 0, 3.9),
    slab('east-north', 20, 20.24, 0, 11, 0, 8.4),
    slab('east-south', 20, 20.24, 0, 11, 10.6, 12),
    slab('lintel', 20, 20.24, 5.8, 11, 8.4, 10.6),
    slab('alcove-floor', 20, 22.8, 2.76, 3, 8.4, 10.6),
    slab('alcove-roof', 20, 22.8, 5.8, 6.04, 8.4, 10.6),
    slab('alcove-end', 22.8, 23.04, 3, 5.8, 8.4, 10.6),
    slab('alcove-north', 20, 22.8, 3, 5.8, 8.16, 8.4),
    slab('alcove-south', 20, 22.8, 3, 5.8, 10.6, 10.84),
    slab('socket-baffle', 15.55, 15.8, 3, 5.2, 9, 12),
    slab('vault-lintel', 14.75, 16.85, 5.8, 11, 4.5, 4.7),
  ],
  glass: [
    slab('vault-west', 13.4, 13.6, 3, 11, 0, 4.6),
    ...[
      [13.5, 14.75],
      [16.85, 20],
    ].map(([x, X], i) => ({
      id: 'vault-front-' + i,
      center: [(x + X) / 2, 7, 4.6] as Point,
      size: [0.15, 8, X - x] as Point,
      rotation: [0, q, 0, q] as Solid['rotation'],
    })),
  ],
  // The beam grazes the lower third of each aperture, clearing the deck by 45 cm.
  panels: [
    panel('P_CATCH', 'east-north', [20, 7.46, 6.2], [-1, 0, 0], [0, 0, 1]),
    panel('P_SOUTH', 'south', [10, 5.06, 12], [0, 0, -1], [-1, 0, 0]),
    panel('P_WEST_LOW', 'left', [0, 4.12, 7.2], [1, 0, 0], [0, 0, -1]),
    panel('P_BALCONY', 'left', [0, 7.03, 2], [1, 0, 0], [0, 0, -1]),
    panel('P_RESCUE', 'floor', [10, 0, 5], [0, 1, 0], [1, 0, 0], [0, 0, -1], 1.5, 1.5),
  ],
  cubes: [
    { id: 'cube-std', spawn: [1.5, 6.25, 1.8], size: 0.85 },
    { id: 'prism', kind: 'prism', spawn: [17.5, 3.45, 2.4], size: 0.85 },
  ],
  buttons: [{ id: 'btn-exit', center: [3.2, 3, 2.8], radius: 0.85 }],
  lasers: [{ id: 'laser-1', origin: [0.19, 6.8, 6.2], direction: [1, 0, 0] }],
  receptacles: [
    { id: 'rec-1', center: [10, 4.4, 0.16], normal: [0, 0, 1], radius: 0.38 },
    { id: 'rec-2', center: [16.5, 3.45, 11.84], normal: [0, 0, -1], radius: 0.38 },
  ],
  doors: [
    {
      id: 'prism-gate',
      kind: 'shutter',
      center: [15.8, 3, 4.6],
      width: 2.1,
      height: 2.8,
      requiredButtons: ['rec-1'],
      wires: [
        {
          buttonId: 'rec-1',
          // Drop down the pit lip and run outside the vault glass to the gate.
          points: [
            [10, 4.4, 0.05],
            [10, 2.9, 0.05],
            [13.47, 2.9, 0.05],
            [13.47, 2.9, 4.8],
            [13.47, 3.025, 4.8],
            [15.8, 3.025, 4.8],
            [15.8, 3.025, 4.6],
          ],
        },
      ],
    },
    {
      id: 'exit',
      kind: 'chamberlock',
      center: [20, 3, 9.5],
      width: 2.2,
      height: 2.8,
      rotation: [0, -q, 0, q],
      alcoveDepth: 2.8,
      requiredButtons: ['btn-exit', 'rec-2'],
      wires: [
        {
          buttonId: 'btn-exit',
          points: [
            [3.2, 3.025, 2.8],
            [3.2, 3.025, 11.5],
            [13.9, 3.025, 11.5],
            [13.9, 3.025, 8.75],
            [16.2, 3.025, 8.75],
            [16.2, 3.025, 11.5],
            [19.94, 3.025, 11.5],
            [19.94, 4.25, 11.5],
            [19.94, 4.25, 11.2],
          ],
        },
        {
          buttonId: 'rec-2',
          points: [
            [16.5, 3.45, 11.95],
            [16.5, 4.7, 11.95],
            [19.94, 4.7, 11.95],
            [19.94, 4.7, 11.2],
          ],
        },
      ],
    },
  ],
  fizzlers: [],
  exitTrigger: { min: [21.55, 3, 8.4], max: [22.8, 5.8, 10.6] },
  annotations: [
    {
      label: '01 · Intercept',
      paths: [
        [
          [20, 6.8, 6.2],
          [10, 5.06, 12],
          [10, 4.4, 0.16],
        ],
      ],
    },
    {
      label: '02 · Ballast',
      paths: [
        [
          [1.5, 5.8, 1.8],
          [3.2, 3, 2.8],
        ],
      ],
    },
    {
      label: '03 · Refract',
      paths: [
        [
          [0, 3.45, 7.2],
          [16.5, 3.45, 7.2],
          [16.5, 3.45, 11.84],
        ],
      ],
    },
  ],
}
