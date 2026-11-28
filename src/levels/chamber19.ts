import { atrium, panel, slab } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(18, 18, 7, 14, [], 38)
export const chamber19: Chamber = {
  ...shell,
  id: 'chamber19',
  number: '19',
  title: 'Suspended Sentence',
  difficulty: 'architect',
  brief: 'Load the basement suspension column, then align the remote cutoff in the upper atrium.',
  room: { min: [0, 0, 0], max: [38, 18, 18] },
  observationWall: 'observatory',
  probePosition: [18, 8.8, 8],
  spawn: { feet: [4, 0, 12], target: [7, 2, 8] },
  walls: [
    ...shell.walls,
    { ...slab('suspension-head', 5, 9, 5, 5.4, 6, 10), ceilingHung: true },
    slab('store-north-pocket', 17, 21, 7, 10, 10.3, 12),
    slab('store-south-pocket', 17, 21, 7, 10, 14, 15.7),
    slab('store-back', 20.8, 21, 7, 10, 12, 14),
    slab('store-roof', 17, 21, 9.8, 10, 12, 14),
    slab('atrium-deck', 12, 28, 6.65, 7, 0, 18),
    slab('vault-deck', 28, 38, 6.65, 7, 0, 18),
    slab('vault-north-pocket', 27.6, 28.4, 7, 10.2, 9, 12),
    slab('vault-south-pocket', 27.6, 28.4, 7, 10.2, 15, 18),
    slab('vault-transom', 27.6, 28.4, 10, 13, 12, 15),
    slab('basement-terminal', 11.6, 12, 0, 5.15, 7.4, 8.6),
    slab('cutoff-north', 34.8, 38, 7, 9, 3.8, 5),
    slab('cutoff-south', 34.8, 38, 7, 9, 7, 8.2),
    slab('cutoff-cap', 34.8, 38, 8.8, 9.1, 5, 7),
  ],
  glass: [
    { ...slab('atrium-balustrade', 11.85, 12, 7, 8.3, 0, 18), passesPortalShots: true },
    slab('vault-view', 27.9, 28.1, 7, 18, 0, 9),
    slab('vault-clerestory', 27.9, 28.1, 10.2, 18, 9, 18),
    slab('basement-end', 11.85, 12, 0, 6.65, 8, 18),
  ],
  panels: [
    panel('P_BASE', 'left', [0, 1.25, 13], [1, 0, 0], [0, 0, -1]),
    panel('P_ATRIUM', 'south', [13.4, 8.25, 18], [0, 0, -1], [-1, 0, 0]),
  ],
  cubes: [
    { id: 'ballast', spawn: [5, 0.45, 11], size: 0.85 },
    { id: 'cutoff-prism', kind: 'prism', spawn: [20, 7.45, 13], size: 0.85 },
  ],
  funnels: [
    {
      id: 'suspension',
      origin: [7, 4.98, 8],
      direction: [0, -1, 0],
      radius: 1.35,
      reversedBy: ['ARM'],
      requiredButtons: ['CUT'],
      inverted: true,
    },
  ],
  pedestals: [{ id: 'ARM', center: [4, 0, 8] }],
  buttons: [{ id: 'DROP', center: [7, 0, 8], radius: 1 }],
  lasers: [
    { id: 'atrium-feed', origin: [19, 7.48, 0.18], direction: [0, 0, 1] },
    { id: 'load-scan', origin: [0.18, 4.55, 8], direction: [1, 0, 0] },
    { id: 'vault-interlock', origin: [7, 0.56, 0.18], direction: [0, 0, 1] },
  ],
  relays: [
    { id: 'CUT', center: [36.7, 7, 6], radius: 0.45, latched: true },
    { id: 'COMMAND', center: [24, 7, 6], radius: 0.45 },
  ],
  receptacles: [
    { id: 'EMPTY', center: [11.54, 4.55, 8], normal: [-1, 0, 0], radius: 0.52 },
    { id: 'CLEAR', center: [7, 0.56, 17.84], normal: [0, 0, -1], radius: 0.34 },
  ],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['ARM', 'CUT', 'DROP', 'COMMAND'],
      wires: [
        {
          buttonId: 'ARM',
          points: [
            [4, 0.05, 8],
            [4, 0.05, 0.06],
            [4, 11.2, 0.06],
            [37.94, 11.2, 0.06],
            [37.94, 11.2, 10.95],
            [37.94, 8.3, 10.95],
          ],
        },
        {
          buttonId: 'COMMAND',
          points: [
            [24, 7.05, 6],
            [24, 7.05, 5.5],
            [37.94, 7.05, 5.5],
            [37.94, 9, 5.5],
            [37.94, 9, 9.55],
            [37.94, 8.3, 9.55],
          ],
        },
        {
          buttonId: 'CUT',
          points: [
            [36.7, 7.05, 6],
            [36.7, 7.05, 8.6],
            [37.94, 7.05, 8.6],
            [37.94, 7.05, 10.25],
            [37.94, 8.3, 10.25],
          ],
        },
        {
          buttonId: 'DROP',
          points: [
            [7, 0.05, 8],
            [7, 0.05, 17.96],
            [37.94, 0.05, 17.96],
            [37.94, 7.05, 17.96],
            [37.94, 7.05, 16.35],
            [37.94, 8.3, 16.35],
          ],
        },
      ],
    },
    {
      id: 'store',
      kind: 'shutter',
      center: [17.3, 7, 13],
      rotation: shell.doors[0].rotation,
      width: 2,
      height: 2.8,
      inverted: true,
      requiredButtons: ['EMPTY'],
      wires: [],
    },
    {
      id: 'cutoff',
      kind: 'shutter',
      center: [35, 7, 6],
      rotation: shell.doors[0].rotation,
      width: 2,
      height: 1.8,
      inverted: true,
      requiredButtons: ['EMPTY'],
      wires: [
        {
          buttonId: 'EMPTY',
          points: [
            [11.54, 4.55, 8],
            [11.54, 4.55, 7.65],
            [11.54, 0.05, 7.65],
            [37.94, 0.05, 7.65],
            [37.94, 7.05, 7.65],
            [37.94, 7.05, 8.25],
            [34.75, 7.05, 8.25],
            [34.75, 7.05, 7.65],
            [34.75, 8.2, 7.65],
          ],
        },
      ],
    },
    {
      id: 'vault',
      kind: 'shutter',
      center: [28, 7, 13.5],
      width: 3,
      height: 3,
      rotation: shell.doors[0].rotation,
      inverted: true,
      requiredButtons: ['CLEAR'],
      wires: [
        {
          buttonId: 'CLEAR',
          points: [
            [7, 0.56, 17.94],
            [7, 0.06, 17.94],
            [28.5, 0.06, 17.94],
            [28.5, 7.05, 17.94],
            [28.5, 7.05, 16.25],
            [28.45, 7.05, 16.25],
            [28.45, 8.2, 16.25],
          ],
        },
      ],
    },
  ],
  fizzlers: [],
  annotations: [
    {
      label: 'Remote release',
      paths: [
        [
          [19, 7.48, 0],
          [19, 7.48, 6],
          [36.7, 7.48, 6],
        ],
        [
          [7, 4.98, 8],
          [7, 0, 8],
        ],
      ],
    },
  ],
}
