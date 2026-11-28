import { atrium, panel, slab } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(16, 18, 5, 14, [], 36)
const q = Math.SQRT1_2
export const chamber15: Chamber = {
  ...shell,
  id: 'chamber15',
  number: '15',
  title: 'Relay Race',
  difficulty: 'architect',
  brief:
    'Register the receiving span before starting the clock. Deliver the ballast and acknowledge arrival at the far station.',
  room: { min: [0, 0, 0], max: [36, 16, 18] },
  probePosition: [15, 6.8, 13.7],
  observationWall: 'observatory',
  spawn: { feet: [3, 2, 7], target: [16, 4, 9] },
  walls: [
    ...shell.walls,
    slab('west-apron', 0, 11, 0, 2, 0, 18),
    slab('north-return-gallery', 11, 30, 0, 2, 0, 4),
    slab('launch-wing', 11, 19, 0, 2, 11, 18),
    slab('relay-deck', 30, 36, 0, 5, 0, 18),
    slab('core-plinth', 11, 23, 0, 2.2, 5, 11),
    slab('core-crown', 11, 23, 12, 12.5, 5, 11),
    slab('gate-header', 10.6, 11.4, 5.6, 9.4, 12, 16),
    slab('gate-north', 10.6, 11.4, 2, 9.4, 10.2, 12.8),
    slab('gate-south', 10.6, 11.4, 2, 9.4, 15.2, 16.6),
    slab('register-pocket', 6, 9.3, 2, 5.3, 4.4, 4.9),
    slab('register-header', 0, 6, 5.2, 8.5, 4.45, 4.85),
    slab('register-cap', 0, 6, 5.2, 5.45, 0, 4.45),
    slab('register-end', 6, 6.3, 2, 5.45, 0, 4.85),
    slab('source-plinth', 5.4, 6, 2, 3, 2.4, 3.6),
    slab('receive-ledge', 27, 30, 4.7, 5, 12, 16),
  ],
  glass: [
    { ...slab('sighting-window', 10.88, 11.12, 2, 9.4, 16.6, 18), passesPortalShots: true },
    slab('west-glazing', 11, 11.12, 2.2, 12, 5, 11),
    slab('east-glazing', 22.88, 23, 2.2, 12, 5, 11),
    { id: 'core-north', center: [17, 7.1, 5.06], size: [0.12, 9.8, 11.76], rotation: [0, q, 0, q] },
    { id: 'core-south', center: [17, 7.1, 10.94], size: [0.12, 9.8, 11.76], rotation: [0, q, 0, q] },
  ],
  panels: [
    panel('P_SOURCE', 'left', [0, 3.22, 3], [1, 0, 0], [0, 0, -1]),
    panel('P_CATCH', 'south', [26, 5.98, 18], [0, 0, -1], [-1, 0, 0]),
  ],
  bridges: [
    {
      id: 'catch',
      origin: [5.38, 2.24, 3],
      direction: [-1, 0, 0],
      up: [0, 1, 0],
      width: 2.8,
      thickness: 0.12,
    },
  ],
  faithPlates: [
    {
      id: 'handoff',
      center: [12.85, 2, 14],
      size: [1.8, 0.18, 1.8],
      normal: [0, 1, 0],
      launchVelocity: [5.2, 7, 0],
    },
    {
      id: 'courier',
      center: [17, 2, 14],
      size: [2.1, 0.18, 2],
      normal: [0, 1, 0],
      launchVelocity: [6.5, 15, 0],
    },
  ],
  pedestals: [
    { id: 'A', center: [6, 2, 9], duration: 42 },
    { id: 'B', center: [32, 5, 10], duration: 18 },
  ],
  cubes: [{ id: 'ballast', spawn: [7, 2.45, 13], size: 0.85 }],
  buttons: [{ id: 'LOAD', center: [33, 5, 6], radius: 1 }],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['A', 'B', 'LOAD'],
      wires: [
        {
          buttonId: 'A',
          points: [
            [6, 2.05, 9],
            [6, 2.05, 8.3],
            [9.7, 2.05, 8.3],
            [9.7, 2.05, 0.06],
            [29.94, 2.05, 0.06],
            [29.94, 5.05, 0.06],
            [35.93, 5.05, 0.06],
            [35.93, 5.1, 0.06],
            [35.93, 5.1, 10.35],
            [35.93, 6.2, 10.35],
          ],
        },
        {
          buttonId: 'B',
          points: [
            [32, 5.05, 10],
            [32, 5.05, 10.95],
            [35.93, 5.05, 10.95],
            [35.93, 6.2, 10.95],
          ],
        },
        {
          buttonId: 'LOAD',
          points: [
            [33, 5.05, 6],
            [34, 5.05, 6],
            [34, 5.05, 9.75],
            [35.93, 5.05, 9.75],
            [35.93, 6.2, 9.75],
          ],
        },
      ],
    },
    {
      id: 'dispatch',
      kind: 'shutter',
      center: [11, 2, 14],
      width: 2.4,
      height: 3.6,
      rotation: [0, q, 0, q],
      requiredButtons: ['A'],
      wires: [
        {
          buttonId: 'A',
          points: [
            [6, 2.04, 9],
            [8, 2.04, 9],
            [8, 2.04, 11.5],
            [10.6, 2.04, 11.5],
          ],
        },
      ],
    },
    {
      id: 'register-interlock',
      kind: 'shutter',
      center: [3, 2, 4.65],
      width: 6,
      height: 3.2,
      requiredButtons: ['A'],
      inverted: true,
      wires: [
        {
          buttonId: 'A',
          points: [
            [6, 2.045, 9],
            [6, 2.045, 10.2],
            [5, 2.045, 10.2],
            [5, 2.045, 5.1],
            [7.15, 2.045, 5.1],
            [7.15, 2.045, 4.91],
            [7.15, 3.2, 4.91],
          ],
        },
      ],
    },
  ],
  hazards: [{ min: [11, 0, 0], max: [30, 0.6, 18] }],
  fizzlers: [],
  annotations: [
    {
      label: 'Register the catch',
      paths: [
        [
          [0, 2.24, 3],
          [26, 5, 18],
          [26, 5, 14],
        ],
      ],
    },
    {
      label: 'Timed dispatch',
      paths: [
        [
          [6, 2, 9],
          [17, 2, 14],
          [22, 8, 14],
          [26, 5, 14],
          [32, 5, 10],
        ],
      ],
    },
  ],
}
