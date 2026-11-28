import { atrium, panel, slab, transversePane } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(12, 18, 5, 12, [], 32)
export const chamber29: Chamber = {
  ...shell,
  id: 'chamber29',
  number: '29',
  title: 'Cold Start',
  difficulty: 'singularity',
  brief: 'Commission the plant and restore service to the upper lock.',
  room: { min: [0, 0, 0], max: [32, 12, 18] },
  observationWall: 'observatory',
  probePosition: [11, 6, 8],
  spawn: { feet: [8, 1, 8], target: [5, 1.5, 5] },
  walls: [
    ...shell.walls,
    slab('plant-floor', 0, 14, 0, 1, 0, 18),
    slab('machine-floor', 14, 32, 0, 5, 0, 18),
    slab('relay-cabinet', 0, 7, 0, 5, 13, 18),
    slab('relay-side', 6.8, 7, 5, 12, 13, 18),
    slab('west-pocket', 0, 9.8, 1, 4.6, 12, 12.4),
    slab('east-pocket', 12.2, 14, 1, 4.6, 12, 12.4),
    slab('shutter-header', 7, 14, 4, 12, 12, 12.4),
    slab('retaining-wall', 0, 7, 4, 5, 12, 13),
    slab('outlet-mount', 16, 16.4, 5, 10, 4, 8),
    slab('service-west-baffle', 21.95, 22.2, 5, 9, 12.5, 18),
    slab('service-east-baffle', 23.8, 24.05, 5, 9, 12.5, 18),
    slab('inspection-landing', 7, 9, 4.7, 5, 0, 3),
  ],
  glass: [
    { ...slab('feed-shield', 1.8, 2, 1, 12, 0, 12), passesPortalShots: true },
    { ...transversePane('relay-window', 0, 7, 5, 12, 12, 12.2), passesPortalShots: true },
    { ...slab('equipment-window', 13.9, 14, 5, 12, 0, 18), passesPortalShots: true },
  ],
  panels: [
    panel('FEED', 'left', [0, 2.13, 5], [1, 0, 0], [0, 0, -1]),
    panel('COMMISSION', 'south', [4, 6.13, 18], [0, 0, -1], [-1, 0, 0]),
    panel('FREIGHT', 'south', [11, 2.13, 18], [0, 0, -1], [-1, 0, 0]),
    panel('RECEIVE', 'south', [15.35, 6.13, 18], [0, 0, -1], [-1, 0, 0]),
    panel('BUS', 'outlet-mount', [16.4, 6.13, 6], [1, 0, 0], [0, 0, -1]),
    panel('BYPASS', 'left', [0, 2.13, 9], [1, 0, 0], [0, 0, -1]),
    panel('TEST', 'south', [2, 6.13, 18], [0, 0, -1], [-1, 0, 0]),
  ],
  cubes: [{ id: 'service-prism', kind: 'prism', size: 0.85, spawn: [6, 1.45, 5] }],
  lasers: [{ id: 'cold-feed', origin: [8, 1.5, 5], direction: [-1, 0, 0] }],
  receptacles: [
    { id: 'LIFT', center: [6, 1.45, 11.94], normal: [0, 0, -1], radius: 0.55 },
    { id: 'SERVICE', center: [23, 5.46, 17.94], normal: [0, 0, -1], radius: 0.65 },
  ],
  relays: [{ id: 'PERMIT', center: [4, 5, 15.5], latched: true, radius: 0.48 }],
  funnels: [
    {
      id: 'inspection-lift',
      origin: [10.35, 1.02, 2],
      direction: [0, 1, 0],
      radius: 1.5,
      orButtons: true,
      requiredButtons: ['LIFT', 'SERVICE'],
      wires: [
        {
          buttonId: 'SERVICE',
          indicatorNormal: [0, 1, 0],
          points: [
            [23, 5.46, 17.94],
            [23, 5.04, 17.94],
            [14, 5.04, 17.94],
            [13.94, 1.04, 17.94],
            [13.94, 1.04, 2],
            [11.6, 1.04, 2],
          ],
        },
        {
          buttonId: 'LIFT',
          indicatorNormal: [0, 1, 0],
          points: [
            [6, 1.5, 11.94],
            [6, 1.04, 11.94],
            [10.35, 1.04, 11.94],
            [10.35, 1.04, 2],
          ],
        },
      ],
    },
  ],
  buttons: [],
  // The survey slit admits both registration corners while recycling cargo
  // emerging through the optical return.
  fizzlers: [
    slab('lower-isolator', 0.04, 0.14, 1, 1.745, 3.6, 6.4),
    slab('upper-isolator', 0.04, 0.14, 2.56, 3.9, 3.6, 6.4),
  ],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['PERMIT', 'SERVICE'],
      wires: [
        {
          buttonId: 'SERVICE',
          points: [
            [23, 5.46, 17.94],
            [23, 5.04, 17.94],
            [31.94, 5.04, 17.94],
            [31.94, 5.04, 13.75],
            [31.94, 6.3, 13.75],
          ],
        },
        {
          buttonId: 'PERMIT',
          points: [
            [4, 5.04, 15.5],
            [4, 5.04, 17.94],
            [4, 9.8, 17.94],
            [31.94, 9.8, 17.94],
            [31.94, 9.8, 14.45],
            [31.94, 6.3, 14.45],
          ],
        },
      ],
    },
    {
      id: 'freight-shutter',
      kind: 'shutter',
      center: [11, 1, 12.2],
      width: 2.4,
      height: 3,
      requiredButtons: ['PERMIT'],
      wires: [
        {
          buttonId: 'PERMIT',
          indicatorNormal: [0, 0, -1],
          points: [
            [4, 5.04, 15.5],
            [4, 5.04, 13],
            [4, 5, 11.95],
            [4, 2.3, 11.95],
            [9.4, 2.3, 11.95],
          ],
        },
      ],
    },
  ],
  annotations: [],
}
