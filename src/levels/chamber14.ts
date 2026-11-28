import { atrium, panel, slab } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(18, 16, 9, 11.5, [], 36)
export const chamber14: Chamber = {
  ...shell,
  id: 'chamber14',
  number: '14',
  title: 'Countercurrent',
  difficulty: 'architect',
  brief: 'Recover the ballast from cold storage. Apply the optical brake before the delivery current times out.',
  room: { min: [0, 0, 0], max: [36, 18, 16] },
  observationWall: 'observatory',
  spawn: { feet: [6, 3, 8], target: [3, 4.3, 4] },
  walls: [
    ...shell.walls,
    slab('dispatch-floor', 0, 10, 0, 3, 0, 16),
    slab('ballast-mount', 7.9, 8.25, 3, 5.6, 2.8, 5.2),
    slab('storage-floor', 30, 36, 0, 3, 0, 7),
    slab('button-island', 16.4, 18.65, 2.35, 2.75, 8.85, 11.15),
    slab('island-suspension', 18.48, 18.63, 2.75, 18, 10.94, 11.09),
    // Storage accepts a ballast cube through its letterbox. A subject emerging
    // from the portal stays inside the sealed service pocket.
    slab('store-jamb-north', 35.1, 36, 3, 5.8, 2.45, 2.62),
    slab('store-jamb-south', 35.1, 36, 3, 5.8, 5.38, 5.55),
    slab('store-cap', 35.1, 36, 5.8, 6, 2.45, 5.55),
    slab('store-sill', 35.1, 35.24, 3, 3.72, 2.62, 5.38),
    slab('dispatch-sill', 9.92, 10.08, 3, 4.14, 8, 16),
    slab('lock-deck', 28, 36, 8.6, 9, 8, 16),
  ],
  glass: [
    { ...slab('store-screen', 35.1, 35.24, 4.74, 5.8, 2.62, 5.38), passesPortalShots: true },
    { ...slab('dispatch-screen', 9.92, 10.08, 5.16, 6.6, 8, 16), passesPortalShots: true },
    { ...slab('dispatch-window', 9.92, 10.08, 3, 18, 0, 8), passesPortalShots: true },
    { ...slab('storage-window', 29.85, 30, 3, 18, 0, 7), passesPortalShots: true },
    { ...slab('dispatch-transom', 9.92, 10.08, 6.6, 18, 8, 16), passesPortalShots: true },
    { ...slab('shaft-window', 27.92, 28.08, 0, 8.6, 7, 16), passesPortalShots: true },
  ],
  panels: [
    panel('P_INTAKE', 'left', [0, 4.23, 4], [1, 0, 0], [0, 0, -1]),
    panel('P_STORE', 'east-north', [36, 4.23, 4], [-1, 0, 0], [0, 0, 1]),
    panel('P_BRAKE_SOURCE', 'observatory', [25, 4.65, 0], [0, 0, 1], [1, 0, 0]),
    panel('P_BRAKE', 'south', [18, 4.65, 16], [0, 0, -1], [-1, 0, 0]),
    panel('P_ASCENT', 'south', [32, 10.24, 16], [0, 0, -1], [-1, 0, 0]),
  ],
  funnels: [
    {
      id: 'recovery',
      origin: [7.8, 4.23, 4],
      direction: [-1, 0, 0],
      radius: 1.11,
      reversedBy: ['B_REVERSE'],
      wires: [
        {
          buttonId: 'B_REVERSE',
          points: [
            [5, 3.05, 6],
            [7.85, 3.05, 6],
            [7.85, 3.05, 4],
            [7.85, 4.23, 4],
          ],
        },
      ],
    },
    {
      id: 'dispatch',
      origin: [0.16, 4.65, 10],
      direction: [1, 0, 0],
      radius: 1.35,
      requiredButtons: ['B_SEND'],
      wires: [
        {
          buttonId: 'B_SEND',
          points: [
            [8, 3.05, 12],
            [0.08, 3.05, 12],
            [0.08, 3.05, 10],
            [0.08, 4.65, 10],
          ],
        },
      ],
    },
  ],
  bridges: [
    { id: 'brake', origin: [25, 4.65, 15.82], direction: [0, 0, -1], up: [1, 0, 0], width: 2.4, thickness: 0.12 },
  ],
  pedestals: [
    { id: 'B_REVERSE', center: [5, 3, 6] },
    { id: 'B_SEND', center: [8, 3, 12], duration: 7 },
  ],
  cubes: [{ id: 'ballast', initial: [32.1, 3.44, 4], spawn: [32.1, 6.2, 4], dropper: [32.1, 18, 4], size: 0.85 }],
  hazards: [{ min: [10, 0, 0], max: [36, 0.7, 16] }],
  buttons: [{ id: 'B_DOCK', center: [17.49, 2.75, 10], radius: 0.87 }],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['B_DOCK'],
      wires: [
        {
          buttonId: 'B_DOCK',
          points: [
            [17.49, 2.8, 10],
            [18.55, 2.8, 10],
            [18.55, 2.8, 10.92],
            [18.55, 17.94, 10.92],
            [35.91, 17.94, 10.92],
            [35.91, 17.94, 8.35],
            [35.91, 10.2, 8.35],
          ],
        },
      ],
    },
  ],
  fizzlers: [
    { id: 'storage-seal', center: [33, 5.8, 7], size: [0.12, 5.6, 6], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] },
  ],
  annotations: [
    {
      label: 'Reverse recovery',
      paths: [
        [
          [32.1, 4.23, 4],
          [36, 4.23, 4],
        ],
        [
          [0, 4.23, 4],
          [7.8, 4.23, 4],
        ],
      ],
    },
    {
      label: 'Brake and discharge',
      paths: [
        [
          [7, 4.65, 10],
          [17.49, 4.65, 10],
          [17.49, 2.75, 10],
        ],
        [
          [18, 4.65, 16],
          [18, 4.65, 10],
        ],
      ],
    },
  ],
}
