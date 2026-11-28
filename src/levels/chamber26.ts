import { atrium, panel, slab, transversePane } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(10, 24, 1, 10, [], 46)
export const chamber26: Chamber = {
  ...shell,
  id: 'chamber26',
  number: '26',
  title: 'Counterweight',
  difficulty: 'singularity',
  brief: 'Establish alternate power and cross to the exit.',
  room: { min: [0, 0, 0], max: [46, 10, 24] },
  observationWall: 'observatory',
  probePosition: [20, 5, 12],
  spawn: { feet: [3, 1, 10], target: [6, 1.5, 6] },
  walls: [
    ...shell.walls,
    slab('dispatch-deck', 0, 30, 0, 1, 0, 16),
    slab('receiving-deck', 40, 46, 0, 1, 0, 16),
    slab('cargo-terminal', 21, 21.4, 0, 10, 16, 24),
    slab('cargo-catch', 16, 21, 0, 2.9, 16, 24),
    slab('bridge-pier', 21.9, 22.1, 1, 10, 3, 13),
    slab('south-bulkhead', 21.4, 46, 0, 10, 15.9, 16.1),
    slab('catch-west-pocket', 16, 17.9, 2.9, 10, 18.8, 19.2),
    slab('catch-header', 17.9, 20.1, 5.9, 10, 18.8, 19.2),
    slab('catch-east-pocket', 20.1, 21.4, 2.9, 10, 18.8, 19.2),
  ],
  glass: [
    { ...transversePane('cargo-divider', 0, 16, 0, 10, 18.88, 19.12), passesPortalShots: true },
    { ...slab('dispatch-sight', 11.9, 12.1, 1, 10, 0, 3), passesPortalShots: true },
    slab('dispatch-window', 11.9, 12.1, 1, 10, 3, 16),
    slab('switch-window', 21.9, 22.1, 1, 10, 0, 3),
    { ...slab('switch-sight', 21.9, 22.1, 1, 10, 13, 16), passesPortalShots: true },
    { ...transversePane('cargo-sight', 0, 11.9, 0, 10, 15.9, 16.1), passesPortalShots: true },
    transversePane('cargo-window', 11.9, 21.4, 0, 10, 15.9, 16.1),
  ],
  panels: [
    panel('INLET', 'observatory', [7, 2.13, 0], [0, 0, 1], [1, 0, 0]),
    panel('CATCH', 'left', [0, 4.45, 21], [1, 0, 0], [0, 0, -1]),
    panel('TRANSFER', 'observatory', [17, 2.13, 0], [0, 0, 1], [1, 0, 0]),
    panel('LANDING', 'observatory', [26, 2.13, 0], [0, 0, 1], [1, 0, 0]),
    panel('SUPPLY', 'bridge-pier', [22.1, 2.13, 5], [1, 0, 0], [0, 0, -1]),
    panel('SPAN', 'bridge-pier', [22.1, 2.13, 10], [1, 0, 0], [0, 0, -1]),
    panel('UNLOAD', 'left', [0, 2.13, 11], [1, 0, 0], [0, 0, -1]),
    panel('FINAL', 'cargo-terminal', [21, 4.45, 17.5], [-1, 0, 0], [0, 0, 1]),
    panel('INSPECT', 'south', [5, 4.45, 24], [0, 0, -1], [-1, 0, 0]),
  ],
  cubes: [{ id: 'ballast', spawn: [4, 1.56, 6], size: 0.85 }],
  buttons: [
    { id: 'DISPATCH', center: [4, 1, 6], radius: 1.1 },
    { id: 'ALTERNATE', center: [20.1, 2.9, 21], radius: 1.25 },
  ],
  funnels: [
    {
      id: 'freight',
      origin: [7, 2.13, 5.4],
      direction: [0, 0, -1],
      radius: 1.02,
      requiredButtons: ['DISPATCH'],
      wires: [
        {
          buttonId: 'DISPATCH',
          indicatorNormal: [0, 0, 1],
          points: [
            [4, 1.04, 6],
            [7, 1.04, 6],
            [7, 1.04, 5.45],
            [7, 1.84, 5.45],
          ],
        },
      ],
    },
  ],
  bridges: [
    {
      id: 'alternate-span',
      origin: [27, 1.27, 5],
      direction: [-1, 0, 0],
      up: [0, 1, 0],
      width: 2.2,
      thickness: 0.12,
      requiredButtons: ['ALTERNATE'],
      wires: [
        {
          buttonId: 'ALTERNATE',
          indicatorNormal: [1, 0, 0],
          points: [
            [20.1, 2.94, 21],
            [20.1, 2.94, 16.18],
            [20.1, 1.04, 15.82],
            [27, 1.04, 15.82],
            [27, 1.04, 5],
            [27, 1.27, 5],
          ],
        },
      ],
    },
  ],
  hazards: [
    { min: [0, 0, 16], max: [16, 0.9, 24] },
    { min: [30, 0, 0], max: [40, 0.7, 16] },
  ],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['ALTERNATE'],
      wires: [
        {
          buttonId: 'ALTERNATE',
          points: [
            [20.1, 2.94, 21],
            [20.1, 2.94, 16.16],
            [20.1, 4.45, 16.16],
            [20.1, 4.45, 15.82],
            [45.94, 4.45, 15.82],
            [45.94, 4.45, 12.2],
            [45.94, 2.3, 12.2],
          ],
        },
      ],
    },
    {
      id: 'catch-shutter',
      kind: 'shutter',
      center: [19, 2.9, 19],
      width: 2.2,
      height: 3,
      requiredButtons: ['ALTERNATE'],
      wires: [
        {
          buttonId: 'ALTERNATE',
          indicatorNormal: [0, 0, 1],
          points: [
            [20.1, 2.94, 21],
            [20.5, 2.94, 21],
            [20.5, 2.94, 19.24],
            [20.5, 4.1, 19.24],
          ],
        },
      ],
    },
  ],
  fizzlers: [],
  annotations: [],
}
