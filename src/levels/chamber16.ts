import { atrium, panel, slab } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(16, 18, 2, 10, [], 36)
export const chamber16: Chamber = {
  ...shell,
  id: 'chamber16',
  number: '16',
  title: 'The Quarantine',
  difficulty: 'architect',
  brief:
    'Personnel use the scrubbers. Equipment uses the inspection port. Restore forward flow before approaching the lock.',
  room: { min: [0, 0, 0], max: [36, 16, 18] },
  observationWall: 'observatory',
  spawn: { feet: [5, 2, 11], target: [10, 3, 5] },
  walls: [
    ...shell.walls,
    slab('decon-floor', 0, 24, 0, 2, 0, 18),
    slab('observation-floor', 30, 36, 0, 2, 0, 18),
    slab('inspection-spine', 10, 12.5, 2, 5.5, 3, 7),
    slab('slot-sill', 1.45, 1.6, 2, 2.73, 3, 7),
    slab('slot-roof', 0, 1.6, 5.5, 5.75, 3, 7),
    slab('slot-north', 0, 1.6, 2, 5.5, 3, 3.16),
    slab('slot-south', 0, 1.6, 2, 5.5, 6.84, 7),
    slab('socket-backing', 23.82, 24, 2, 3.4, 9.35, 10.65),
    slab('extractor', 20, 20.65, 2, 4.5, 4.3, 5.7),
    ...[12, 24].map((x) => slab('field-header-' + x, x - 0.2, x + 0.2, 5.5, 6, 12, 16)),
  ],
  glass: [
    { ...slab('inspection-slot', 1.45, 1.6, 3.73, 5.5, 3, 7), passesPortalShots: true },
    ...[12, 24].flatMap((x) => [
      slab('quarantine-north-' + x, x - 0.08, x + 0.08, 2, 16, 0, x === 12 ? 3 : 12),
      ...(x === 12
        ? [
            slab('above-spine', 11.92, 12.08, 5.5, 16, 3, 7),
            { ...slab('west-window', 11.92, 12.08, 2, 16, 7, 12), passesPortalShots: true },
          ]
        : []),
      slab('quarantine-south-' + x, x - 0.08, x + 0.08, 2, 16, 16, 18),
      slab('quarantine-transom-' + x, x - 0.08, x + 0.08, 6, 16, 12, 16),
    ]),
  ],
  panels: [
    panel('P_DECON', 'left', [0, 3.23, 5], [1, 0, 0], [0, 0, -1]),
    panel('P_VAULT', 'inspection-spine', [12.5, 3.23, 5], [1, 0, 0], [0, 0, -1]),
  ],
  // The operator sights the decontamination port through the diagnostic glazing.
  funnels: [
    {
      id: 'extract',
      origin: [19.98, 3.23, 5],
      direction: [-1, 0, 0],
      radius: 1.12,
      reversedBy: ['REVERSE'],
      wires: [
        {
          buttonId: 'REVERSE',
          points: [
            [18, 2.04, 8],
            [19.95, 2.04, 8],
            [19.95, 2.04, 5.5],
            [19.95, 3.23, 5.5],
          ],
        },
      ],
    },
  ],
  pedestals: [{ id: 'REVERSE', center: [18, 2, 8] }],
  cubes: [
    { id: 'sample', initial: [6, 2.45, 5], spawn: [6, 6, 5], dropper: [6, 16, 5], size: 0.85 },
    { id: 'prism', kind: 'prism', spawn: [8.3, 2.45, 5], size: 0.85 },
  ],
  buttons: [{ id: 'MASS', center: [21, 2, 8], radius: 1 }],
  lasers: [{ id: 'test-beam', origin: [15, 2.45, 0.16], direction: [0, 0, 1] }],
  receptacles: [{ id: 'OPTICS', center: [23.8, 2.44, 10], normal: [-1, 0, 0], radius: 0.55 }],
  bridges: [
    {
      id: 'observation-span',
      origin: [35.84, 2.015, 14],
      direction: [-1, 0, 0],
      up: [0, 1, 0],
      width: 2.2,
      thickness: 0.12,
      inverted: true,
      requiredButtons: ['REVERSE'],
      wires: [
        {
          buttonId: 'REVERSE',
          points: [
            [18, 2.04, 8],
            [18, 2.04, 17.95],
            [18, 2.46, 17.95],
            [35.93, 2.46, 17.95],
            [35.93, 2.46, 14.5],
            [35.93, 2.04, 14.5],
          ],
        },
      ],
    },
  ],
  fizzlers: [12, 24].map((x) => ({ id: 'scrubber-' + x, center: [x, 3.75, 14], size: [0.14, 3.5, 4] })),
  hazards: [{ min: [24, 0, 0], max: [30, 0.6, 18] }],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['MASS', 'OPTICS'],
      wires: [
        {
          buttonId: 'MASS',
          points: [
            [21, 2.05, 8],
            [21, 2.05, 0.06],
            [35.93, 2.05, 0.06],
            [35.93, 2.05, 6.5],
            [35.93, 3.2, 6.5],
          ],
        },
        {
          buttonId: 'OPTICS',
          points: [
            [23.8, 2.44, 10],
            [23.8, 2.05, 10],
            [23.8, 2.05, 17.93],
            [35.93, 2.05, 17.93],
            [35.93, 2.05, 12.45],
            [35.93, 3.2, 12.45],
          ],
        },
      ],
    },
  ],
  annotations: [
    {
      label: 'Remote inspection',
      paths: [
        [
          [6, 3.23, 5],
          [0, 3.23, 5],
        ],
      ],
    },
    {
      label: 'Ballast discharge',
      paths: [
        [
          [12.5, 3.23, 5],
          [19.98, 3.23, 5],
          [21, 2, 8],
        ],
      ],
    },
    {
      label: 'Optical validation',
      paths: [
        [
          [15, 2.45, 0],
          [15, 2.45, 10],
          [23.8, 2.44, 10],
        ],
      ],
    },
  ],
}
