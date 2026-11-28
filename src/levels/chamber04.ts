import type { Chamber } from './schema'
import { atrium, panel, slab } from './atrium.ts'

const shell = atrium(11, 12, 4.6, 1.8, [
  [18.7, 4.63, 1.45],
  [18.7, 4.63, 0.35],
  [21.95, 4.63, 0.35],
  [21.95, 5.05, 0.35],
])
export const chamber04: Chamber = {
  ...shell,
  id: 'chamber04',
  number: '04',
  title: 'The Span',
  brief:
    'Catch the suspended ballast on a hard light bridge. Ferry it across the void, then raise the span to reach the chamberlock.',
  room: { min: [0, 0, 0], max: [22, 11, 12] },
  observationWall: 'observatory',
  spawn: { feet: [4.8, 2.5, 9.9], target: [9, 3.3, 5.8] },
  walls: [
    ...shell.walls,
    slab('west-floor', 0, 6, 0, 2.5, 0, 12),
    slab('east-floor', 16, 22, 0, 2.5, 0, 12),
    slab('ledge-floor', 16, 22, 2.5, 4.6, 0, 3.1),
    slab('step-floor', 16, 17.8, 2.5, 3.38, 8.2, 10.8),
    slab('riser-floor', 17.8, 18.3, 2.5, 3.95, 9, 10.8),
  ],
  glass: [],
  panels: [
    panel('P_BRIDGE_SRC', 'observatory', [3, 3.18, 0], [0, 0, 1], [1, 0, 0]),
    panel('P_SPAN_LOW', 'left', [0, 3.18, 6], [1, 0, 0], [0, 0, -1]),
    panel('P_SPAN_HIGH', 'south', [19.25, 5.12, 12], [0, 0, -1], [-1, 0, 0]),
  ],
  bridges: [
    {
      id: 'projector',
      origin: [3, 2.58, 11.87],
      direction: [0, 0, -1],
      up: [0, 1, 0],
      width: 2.2,
      thickness: 0.12,
    },
  ],
  hazards: [{ min: [6, -1, 0], max: [16, 0.06, 12] }],
  cubes: [{ id: 'ballast-cube', dropInterval: 4, spawn: [11, 9.5, 6], dropper: [11, 11, 6], size: 0.85 }],
  buttons: [{ id: 'ballast', center: [18.7, 4.6, 1.45], radius: 0.9 }],
  fizzlers: [],
  annotations: [
    {
      label: 'Catch and ferry',
      paths: [
        [
          [0, 2.58, 6],
          [11, 2.58, 6],
          [17, 2.58, 6],
        ],
      ],
    },
    {
      label: 'Raise the span',
      paths: [
        [
          [19.25, 4.59, 11],
          [19.25, 4.59, 2],
        ],
      ],
    },
  ],
}
