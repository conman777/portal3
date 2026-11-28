import { atrium, panel, slab } from './atrium.ts'
import type { Chamber, CircuitWire, FizzlerSpec } from './schema'

const shell = atrium(15, 16, 2, 12, [], 34)
function airlock(id: string, x: number, wires: CircuitWire[]): FizzlerSpec {
  return {
    id,
    center: [x, 3.6, 11],
    size: [0.12, 3.2, 4],
    disabledBy: wires.map((w) => w.buttonId),
    wires,
    disableMode: 'all',
  }
}
export const chamber12: Chamber = {
  ...shell,
  id: 'chamber12',
  number: '12',
  title: 'Airlock Cascade',
  difficulty: 'architect',
  brief: 'Commission both relay stations before moving optical equipment through customs.',
  room: { min: [0, 0, 0], max: [34, 15, 16] },
  observationWall: 'observatory',
  spawn: { feet: [2, 2, 9], target: [8, 2.7, 5] },
  walls: [
    ...shell.walls,
    slab('vault-floor', 0, 22, 0, 2, 0, 16),
    slab('inspection-lip', 22, 24, 0, 2, 0, 16),
    slab('wing-floor', 30, 34, 0, 2, 0, 16),
    slab('prism-bin-north', 0, 2.7, 2, 5, 10.3, 10.5),
    slab('prism-bin-south', 0, 2.7, 2, 5, 13.5, 13.7),
    slab('prism-bin-roof', 0, 2.7, 5, 5.2, 10.3, 13.7),
    ...[11, 22].flatMap((x) => [
      slab('lintel-' + x, x - 0.25, x + 0.25, 5.2, 6, 0, 16),
      slab('jamb-' + x, x - 0.25, x + 0.25, 2, 5.2, 13, 16),
    ]),
  ],
  hazards: [{ min: [24, 0, 0], max: [30, 0.6, 16] }],
  glass: [
    { ...slab('prism-bin-glazing', 2.58, 2.7, 2, 5, 10.5, 13.5), passesPortalShots: true },
    ...[11, 22].flatMap((x) => [
      slab('relay-window-' + x, x - 0.12, x + 0.12, 2, 5.2, 0, 9),
      slab('clerestory-' + x, x - 0.12, x + 0.12, 6, 15, 0, 16),
    ]),
  ],
  panels: [
    panel('P_VAULT', 'left', [0, 3.3, 12], [1, 0, 0], [0, 0, -1]),
    panel('P_PICKUP', 'south', [7.5, 3.3, 16], [0, 0, -1], [-1, 0, 0]),
  ],
  fizzlers: [
    airlock('west-field', 11, [
      {
        buttonId: 'R_ENTRY',
        points: [
          [9, 2.045, 5],
          [9, 2.045, 9.05],
          [10.89, 2.045, 9.05],
        ],
      },
    ]),
    airlock('east-field', 22, [
      {
        buttonId: 'R_ENTRY',
        points: [
          [9, 2.045, 5],
          [9, 2.045, 1.3],
          [21.68, 2.045, 1.3],
          [21.68, 2.045, 9.05],
          [21.88, 2.045, 9.05],
        ],
      },
      {
        buttonId: 'R_WING',
        points: [
          [23, 2.045, 3.9],
          [23, 2.045, 9.12],
          [22.13, 2.045, 9.12],
        ],
      },
    ]),
  ],
  lasers: [{ id: 'thermal', origin: [5, 2.45, 0.16], direction: [0, 0, 1] }],
  relays: [
    { id: 'R_ENTRY', center: [9, 2, 5], radius: 0.32 },
    { id: 'R_WING', center: [23, 2, 3.9], radius: 0.34 },
  ],
  receptacles: [{ id: 'R_LOCK', center: [33.84, 2.43, 1.5], normal: [-1, 0, 0], radius: 0.44 }],
  cubes: [
    { id: 'entry-prism', kind: 'prism', spawn: [3, 2.45, 6.6], size: 0.85 },
    { id: 'relay-prism', kind: 'prism', spawn: [1.25, 2.45, 12], size: 0.85 },
  ],
  bridges: [
    {
      id: 'inspection-walk',
      origin: [33.84, 2.012, 9.65],
      direction: [-1, 0, 0],
      up: [0, 1, 0],
      width: 2,
      thickness: 0.12,
      requiredButtons: ['R_WING'],
    },
  ],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['R_ENTRY', 'R_WING', 'R_LOCK'],
      wires: [
        {
          buttonId: 'R_ENTRY',
          points: [
            [9, 2.05, 5],
            [9, 2.05, 0.06],
            [32.6, 2.05, 0.06],
            [32.6, 2.05, 6.8],
            [33.93, 2.05, 6.8],
            [33.93, 3.2, 6.8],
          ],
        },
        {
          buttonId: 'R_WING',
          points: [
            [23, 2.05, 3.9],
            [23, 2.05, 0.16],
            [23, 2.19, 0.05],
            [30.04, 2.19, 0.05],
            [30.04, 2.05, 0.16],
            [32.1, 2.05, 0.16],
            [32.1, 2.05, 7.35],
            [33.93, 2.05, 7.35],
            [33.93, 3.2, 7.35],
          ],
        },
        {
          buttonId: 'R_LOCK',
          points: [
            [33.93, 2.43, 1.5],
            [33.93, 2.43, 6.25],
            [33.93, 3.2, 6.25],
          ],
        },
      ],
    },
  ],
  buttons: [],
  annotations: [
    {
      label: 'Registered pickup',
      paths: [
        [
          [7.5, 3.3, 16],
          [1.25, 2.45, 12],
        ],
      ],
    },
    {
      label: 'Permanent optical path',
      paths: [
        [
          [5, 2.45, 0.16],
          [5, 2.43, 5],
          [18, 2.43, 5],
          [33.84, 2.43, 1.5],
        ],
      ],
    },
  ],
}
