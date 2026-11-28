import { atrium, panel, slab } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(16, 18, 7, 3.4, [], 34)
export const chamber13: Chamber = {
  ...shell,
  id: 'chamber13',
  number: '13',
  title: 'The Split Beam',
  difficulty: 'architect',
  brief: 'Security accepts either department’s authorization. The control mezzanine requires a permanent transfer.',
  room: { min: [0, 0, 0], max: [34, 16, 18] },
  observationWall: 'observatory',
  spawn: { feet: [7, 2, 11], target: [3, 3, 6] },
  walls: [
    ...shell.walls,
    slab('bay-floor', 0, 34, 0, 2, 0, 18),
    slab('laser-mount', 8.16, 8.85, 2, 3.1, 2.5, 3.5),
    slab('handoff-north-pocket', 14.72, 15.28, 2, 5.4, 6.82, 9),
    slab('handoff-south-pocket', 14.72, 15.28, 2, 5.4, 13, 15.18),
    slab('shutter-header', 14.8, 15.2, 5.2, 8.8, 9, 13),
    slab('low-receiver-mount', 14.8, 15.2, 2, 5.6, 5, 7),
    slab('control-backing', 17.35, 19.85, 7, 10.35, 4.75, 5),
    slab('control-deck', 17, 23, 6.65, 7, 0, 7),
    slab('lock-deck', 30, 34, 6.65, 7, 0, 7),
  ],
  glass: [
    {
      id: 'laser-guard',
      center: [4.5, 3.75, 4.115],
      size: [0.13, 3.5, 9],
      rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
      passesPortalShots: true,
    },
    { ...slab('laser-end', 9, 9.14, 2, 5.5, 1.8, 4.18), passesPortalShots: true },
    {
      id: 'laser-rear',
      center: [4.57, 3.75, 1.75],
      size: [0.1, 3.5, 9.14],
      rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
      passesPortalShots: true,
    },
    slab('north-partition', 14.88, 15.12, 2, 16, 0, 5),
    slab('bay-window', 14.88, 15.12, 5.6, 16, 5, 7),
    slab('door-side', 14.88, 15.12, 5.4, 16, 7, 9),
    slab('door-transom', 14.88, 15.12, 8.8, 16, 9, 13),
    slab('south-transom', 14.88, 15.12, 5.4, 16, 13, 15.18),
    slab('south-partition', 14.88, 15.12, 2, 16, 15.18, 18),
    slab('control-balustrade', 22.88, 23, 7, 8.1, 0, 2.5),
  ],
  panels: [
    panel('P_LOW', 'left', [0, 3.22, 3], [1, 0, 0], [0, 0, -1]),
    panel('P_FEED', 'observatory', [5, 3.22, 0], [0, 0, 1], [1, 0, 0]),
    panel('P_SWITCH', 'south', [21, 3.23, 18], [0, 0, -1], [-1, 0, 0]),
    panel('P_CONTROL', 'control-backing', [18.6, 8.33, 5], [0, 0, 1], [1, 0, 0]),
  ],
  lasers: [
    { id: 'low', origin: [8, 2.48, 3], direction: [-1, 0, 0] },
    { id: 'high', origin: [20, 7.47, 0.15], direction: [0, 0, 1] },
  ],
  cubes: [
    { id: 'routing-prism', kind: 'prism', spawn: [8, 2.44, 7.5], size: 0.85 },
    { id: 'switch-prism', kind: 'prism', spawn: [19, 2.44, 12], size: 0.85 },
  ],
  buttons: [{ id: 'B_TRANSFER', center: [22, 2, 13], radius: 1 }],
  receptacles: [
    { id: 'R_LOW', center: [14.67, 2.44, 6], normal: [-1, 0, 0], radius: 0.52 },
    { id: 'R_HIGH', center: [33.84, 7.44, 5.8], normal: [-1, 0, 0], radius: 0.53 },
  ],
  bridges: [
    {
      id: 'upper-crossing',
      origin: [15.28, 7.01, 3.4],
      direction: [1, 0, 0],
      up: [0, 1, 0],
      width: 1.9,
      thickness: 0.12,
      inverted: true,
      requiredButtons: ['R_LOW'],
    },
  ],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['B_TRANSFER', 'R_HIGH'],
      wires: [
        {
          buttonId: 'B_TRANSFER',
          points: [
            [22, 2.05, 13],
            [33.91, 2.05, 13],
            [33.91, 7.06, 13],
            [33.91, 7.06, 6.8],
            [33.91, 8.2, 6.8],
          ],
        },
        {
          buttonId: 'R_HIGH',
          points: [
            [33.91, 7.44, 5.8],
            [33.91, 8.2, 5.8],
          ],
        },
      ],
    },
    {
      id: 'handoff',
      kind: 'shutter',
      center: [15, 2, 11],
      width: 4,
      height: 3.2,
      rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
      requiredButtons: ['R_LOW', 'B_TRANSFER'],
      orButtons: true,
      wires: [
        {
          buttonId: 'R_LOW',
          points: [
            [14.67, 2.44, 6],
            [14.67, 2.05, 6],
            [14.67, 2.05, 8.6],
            [14.8, 2.05, 8.6],
          ],
        },
        {
          buttonId: 'B_TRANSFER',
          points: [
            [22, 2.05, 13],
            [22, 2.05, 14],
            [15.18, 2.05, 14],
            [15.18, 2.05, 13.4],
          ],
        },
      ],
    },
  ],
  fizzlers: [
    {
      id: 'entry-scrubber',
      center: [15.44, 3.6, 11],
      size: [0.12, 3.2, 4],
      disabledBy: ['R_LOW', 'B_TRANSFER'],
    },
  ],
  annotations: [
    {
      label: 'Low circuit',
      paths: [
        [
          [8, 2.48, 3],
          [0, 2.48, 3],
        ],
        [
          [5, 2.48, 0],
          [5, 2.43, 6],
          [14.67, 2.44, 6],
        ],
      ],
    },
    {
      label: 'Shutter handoff',
      paths: [
        [
          [19, 2.44, 12],
          [22, 2.44, 13],
        ],
      ],
    },
    {
      label: 'Mezzanine circuit',
      paths: [
        [
          [20, 7.47, 0.15],
          [20, 7.44, 5.8],
          [33.84, 7.44, 5.8],
        ],
      ],
    },
  ],
}
