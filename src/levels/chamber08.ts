import { atrium, panel, slab } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(15, 16, 4.5, 4, [], 26)

export const chamber08: Chamber = {
  ...shell,
  id: 'chamber08',
  number: '08',
  title: 'The Paradox Core',
  difficulty: 'master',
  brief: 'Your previous result is required before this assessment can begin.',
  room: { min: [0, 0, 0], max: [26, 15, 16] },
  observationWall: 'observatory',
  spawn: { feet: [2.4, 0, 6.2], target: [11, 1.1, 4.4] },
  walls: [
    ...shell.walls.filter((w) => !['floor', 'observatory'].includes(w.id)),
    slab('observatory', 0, 13, 0, 15, -0.24, 0),
    slab('north-bay', 13, 26, 0, 15, -0.24, 0),
    slab('west-floor', 0, 12, -2, 0, 0, 16),
    slab('relay-floor', 12, 26, -2, 0, 12, 16),
    slab('east-floor', 17.1, 26, 4.05, 4.5, 0, 6),
    slab('button-bay-floor', 15.65, 17.15, 1.3, 1.6, 9.15, 10.85),
    slab('bay-pier', 16.08, 16.72, -2, 1.3, 9.68, 10.32),
    slab('brake-upright', 16.87, 17.04, 1.6, 5.03, 9.18, 9.35),
    slab('catch-brake', 16.87, 17.04, 5.03, 5.65, 9.15, 10.85),
  ],
  glass: [],
  panels: [
    panel('P_SOURCE', 'left', [0, 1.12, 12.5], [1, 0, 0], [0, 0, -1]),
    panel('P_HIGH_BAY', 'north-bay', [16.29, 5.51, 0], [0, 0, 1], [1, 0, 0]),
  ],
  lasers: [{ id: 'thermal', origin: [0.12, 0.43, 3], direction: [1, 0, 0] }],
  // A prism registered at (6,3) threads the crystals on a 1:1 diagonal.
  relays: [
    { id: 'R_FIZZ', center: [9, 0, 6], radius: 0.36, height: 0.95 },
    { id: 'R_BRIDGE', center: [16, 0, 13], radius: 0.36, height: 0.95 },
  ],
  receptacles: [{ id: 'R_EXIT', center: [18.84, 0.43, 15.84], normal: [0, 0, -1], radius: 0.30 }],
  fizzlers: [
    {
      id: 'grill',
      center: [13, 7.5, 8.5],
      size: [0.12, 15, 26],
      rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
      disabledBy: ['R_FIZZ'],
      wires: [
        {
          buttonId: 'R_FIZZ',
          points: [
            [9, 0.03, 6],
            [9, 0.03, 8.5],
            [0.12, 0.03, 8.5],
          ],
        },
      ],
    },
  ],
  bridges: [
    {
      id: 'receiving-bridge',
      origin: [3.4, 0.16, 12.5],
      direction: [-1, 0, 0],
      up: [0, 1, 0],
      width: 3.45,
      thickness: 0.12,
      requiredButtons: ['R_BRIDGE'],
      wires: [
        {
          buttonId: 'R_BRIDGE',
          points: [
            [16, 0.03, 13],
            [3.4, 0.03, 13],
            [3.4, 0.03, 12.5],
          ],
        },
      ],
    },
  ],
  faithPlates: [
    {
      id: 'cube-launcher',
      center: [5.8, 0, 10],
      size: [1.8, 0.18, 1.5],
      normal: [0, 1, 0],
      launchVelocity: [8.5, 14, 0],
    },
  ],
  cubes: [
    { id: 'prism', kind: 'prism', spawn: [5, 0.45, 4.85], size: 0.85 },
    { id: 'ballast', spawn: [10.8, 13.8, 5.7], dropper: [10.8, 15, 5.7], size: 0.85 },
  ],
  hazards: [{ min: [12, -2, 0], max: [26, -0.6, 12] }],
  buttons: [{ id: 'B_HIGH', center: [16.4, 1.6, 10], radius: 0.83 }],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['R_FIZZ', 'R_EXIT', 'B_HIGH'],
      wires: [
        {
          buttonId: 'R_FIZZ',
          points: [
            [9, 0.03, 8.5],
            [9, 0.03, 15.95],
            [25.75, 0.03, 15.95],
            [25.75, 5.35, 15.95],
            [25.75, 5.35, 5.72],
          ],
        },
        {
          buttonId: 'R_EXIT',
          points: [
            [18.84, 0.43, 15.95],
            [25.94, 0.43, 15.95],
            [25.94, 5.7, 15.95],
            [25.94, 5.7, 5.72],
          ],
        },
        {
          buttonId: 'B_HIGH',
          points: [
            [16.4, 1.63, 10],
            [17.12, 1.63, 10],
            [17.12, 1.32, 10],
            [17.12, 1.32, 9.2],
            [16.96, 1.32, 9.2],
            [16.96, 1.63, 9.2],
            [16.96, 5.06, 9.2],
          ],
        },
      ],
    },
  ],
  annotations: [
    {
      label: 'Thread the crystals',
      paths: [
        [
          [0.12, 0.43, 3],
          [6, 0.43, 3],
          [18.84, 0.43, 15.84],
        ],
      ],
    },
    {
      label: 'Interrupt the catch',
      paths: [
        [
          [5.8, 0.18, 10],
          [14, 5.7, 10],
          [16.4, 4.55, 10],
          [16.4, 1.6, 10],
        ],
      ],
    },
  ],
}
