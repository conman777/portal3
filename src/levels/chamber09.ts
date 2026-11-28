import { atrium, panel, slab } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(11, 14, 4.5, 12, [], 24)
const slope = Math.atan2(4.5, 9)
export const chamber09: Chamber = {
  ...shell,
  id: 'chamber09',
  number: '09',
  title: 'Dead Drop',
  difficulty: 'grandmaster',
  brief: 'All transfers are final. A receipt will be issued to the remaining participant.',
  room: { min: [0, 0, 0], max: [24, 11, 14] },
  observationWall: 'observatory',
  probePosition: [6, 4, 7],
  spawn: { feet: [6, 0, 11.5], target: [4, 1, 6] },
  walls: [
    ...shell.walls,
    slab('projector-base', 2.05, 3.95, 0, 0.97, 3.51, 3.82),
    slab('bulkhead-north', 11.6, 12, 0, 11, 0, 1.8),
    slab('bulkhead-sill', 11.6, 12, 0, 1.1, 4.6, 14),
    slab('bulkhead-south', 11.6, 12, 1.1, 11, 4.6, 14),
    slab('bulkhead-header', 11.6, 12, 3, 11, 1.8, 4.6),
    slab('sight-sill', 14, 14.4, 0, 1.1, 0, 6.1),
    slab('sight-screen', 14, 14.4, 1.1, 11, 0, 6.1),
    slab('prism-vault-side', 20.7, 21, 0, 11, 0, 3.5),
    slab('prism-vault-header', 21, 24, 3, 11, 3.2, 3.5),
    slab('exit-deck-floor', 15, 24, 0, 4.5, 10, 14),
    {
      id: 'incline',
      center: [16.4, 2.25 - 0.1 * Math.cos(slope), 5.5 + 0.1 * Math.sin(slope)],
      size: [2.8, 0.2, Math.hypot(4.5, 9)],
      rotation: [-Math.sin(slope / 2), 0, 0, Math.cos(slope / 2)],
    },
  ],
  panels: [
    panel('P_BRIDGE_SRC', 'observatory', [3, 1.65, 0], [0, 0, 1], [1, 0, 0]),
    panel('P_SHELF_A', 'left', [0, 1.23, 8], [1, 0, 0], [0, 0, -1]),
    panel('P_B_LASER_SRC', 'east-north', [24, 7.45, 6.8], [-1, 0, 0], [0, 0, 1]),
    panel('P_B_LOW', 'east-north', [24, 1.13, 8], [-1, 0, 0], [0, 0, 1]),
  ],
  bridges: [{ id: 'shelf', origin: [3, 1.02, 3.5], direction: [0, 0, -1], up: [0, 1, 0], width: 2.1, thickness: 0.12 }],
  buttons: [{ id: 'B_A', center: [3.5, 0, 8], radius: 1 }],
  cubes: [
    { id: 'ballast', spawn: [5, 0.44, 6], size: 0.85 },
    { id: 'prism', kind: 'prism', spawn: [22.5, 0.44, 1.5], size: 0.85 },
  ],
  lasers: [{ id: 'thermal', origin: [12.18, 6.79, 6.8], direction: [1, 0, 0] }],
  receptacles: [{ id: 'R_B', center: [19, 0.47, 0.16], normal: [0, 0, 1], radius: 0.5 }],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['B_A', 'R_B'],
      wires: [
        {
          buttonId: 'B_A',
          points: [
            [3.5, 0.04, 8],
            [3.5, 0.04, 12],
            [11.58, 0.04, 12],
            [11.58, 0.04, 4.5],
            [12.04, 0.04, 4.5],
            [12.04, 0.04, 12],
            [14.96, 0.04, 12],
            [14.96, 4.55, 12],
            [14.96, 4.55, 13.7],
            [23.91, 4.55, 13.7],
            [23.91, 5.25, 13.7],
          ],
        },
        {
          buttonId: 'R_B',
          points: [
            [19, 0.47, 0.08],
            [19, 0.04, 0.08],
            [19, 0.04, 9.95],
            [19, 4.54, 9.95],
            [23.93, 4.54, 9.95],
            [23.93, 4.54, 10.89],
          ],
        },
      ],
    },
    {
      id: 'security',
      kind: 'shutter',
      center: [11.8, 0, 3.2],
      width: 2.8,
      height: 3,
      rotation: [0, -Math.SQRT1_2, 0, Math.SQRT1_2],
      inverted: true,
      requiredButtons: ['B_A'],
      wires: [
        {
          buttonId: 'B_A',
          points: [
            [3.5, 0.04, 8],
            [3.5, 0.04, 4.9],
            [11.56, 0.04, 4.9],
            [11.56, 1.3, 4.9],
          ],
        },
      ],
    },
    {
      id: 'prism-vault',
      kind: 'shutter',
      center: [22.5, 0, 3.35],
      width: 3,
      height: 3,
      inverted: true,
      requiredButtons: ['B_A'],
      wires: [
        {
          buttonId: 'B_A',
          points: [
            [12.04, 0.04, 4.9],
            [20.55, 0.04, 4.9],
            [20.55, 0.04, 3.53],
            [22.5, 0.04, 3.53],
          ],
        },
      ],
    },
  ],
  fizzlers: [{ id: 'transit-grill', center: [12.65, 5.5, 7], size: [0.1, 11, 14] }],
  glass: [],
  annotations: [],
}
