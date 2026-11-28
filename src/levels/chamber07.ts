import { atrium, panel, slab } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(18, 16, 12.5, 10.5, [], 26)
const q = Math.SQRT1_2

export const chamber07: Chamber = {
  ...shell,
  id: 'chamber07',
  number: '07',
  title: 'Velocity Inversion',
  difficulty: 'very-hard',
  brief: 'The floor has been informed of your anticipated arrival.',
  room: { min: [0, -5.5, 0], max: [26, 18, 16] },
  observationWall: 'observatory',
  spawn: { feet: [2, 2.5, 13.5], target: [13, 7, 7] },
  walls: [
    ...shell.walls.filter((w) => w.id !== 'floor'),
    slab('west-floor', 0, 6, 0, 2.5, 0, 16),
    slab('east-floor', 18, 26, 11.95, 12.5, 8.2, 13.5),
    slab('runway-north-rail', 18.3, 25.9, 12.5, 13.4, 8.2, 8.3),
    slab('runway-south-rail', 18.3, 25.9, 12.5, 13.4, 13.4, 13.5),
    slab('mezzanine-floor', 9, 17, 6.05, 6.5, 4, 7.5),
    slab('pit-west', 10.6, 11, -5.5, 6.5, 0.6, 4),
    slab('pit-east', 14.4, 14.8, -5.5, 6.5, 0.6, 4),
    slab('pit-north', 11, 14.4, -5.5, 6.5, 0.4, 0.6),
    slab('pit-south', 11, 14.4, -5.5, 6.05, 4, 4.2),
    slab('pit-floor', 11, 14.4, -5.74, -5.5, 0.6, 4),
    slab('ramp-arm', 5.6, 7.15, 4.96, 5.25, 10.1, 10.9),
    slab('ramp-post', 5.66, 6, 2.5, 4.96, 10.1, 10.9),
    slab('ramp-piston', 6.83, 7.13, 5.25, 7.58, 10.23, 10.77),
    slab('catch-bracket', 14.6, 14.8, 6.26, 6.7, 7.42, 10.1),
    slab('catch-stop', 14.6, 14.8, 6.7, 7.6, 8.1, 10.1),
    {
      id: 'launch',
      center: [7 - 0.1 * q, 7.8 - 0.1 * q, 10.5],
      size: [2.8, 0.2, 3.1],
      rotation: [0, 0, -Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)],
    },
  ],
  panels: [
    panel('P_HIGH_BRIDGE', 'left', [0, 3.6, 12], [1, 0, 0], [0, 0, -1]),
    panel('P_CATCH_MID', 'south', [13, 7.52, 16], [0, 0, -1], [-1, 0, 0]),
    panel('P_PIT_FLOOR', 'pit-floor', [12.7, -5.5, 2.3], [0, 1, 0], [1, 0, 0], [0, 0, -1]),
    panel('P_RAMP_LAUNCH', 'launch', [7, 7.8, 10.5], [q, q, 0], [0, 0, -1], [-q, q, 0]),
  ],
  bridges: [
    {
      id: 'catch-span',
      origin: [3.6, 2.62, 12],
      direction: [-1, 0, 0],
      up: [0, 1, 0],
      width: 3.4,
      thickness: 0.12,
    },
  ],
  faithPlates: [
    {
      id: 'plate-a',
      center: [4, 2.5, 8.25],
      size: [2.1, 0.18, 1.5],
      normal: [0, 1, 0],
      launchVelocity: [7, 14, 0],
    },
  ],
  cubes: [{ id: 'ballast', spawn: [3, 16.8, 6.8], dropper: [3, 18, 6.8], size: 0.85 }],
  hazards: [
    { min: [6, -5.5, 4.21], max: [26, -0.35, 16] },
    { min: [6, -5.5, 0], max: [10.58, -0.35, 4.21] },
    { min: [14.81, -5.5, 0], max: [26, -0.35, 4.21] },
  ],
  buttons: [{ id: 'B_PIT', center: [10.5, 6.5, 5.9], radius: 0.9 }],
  pedestals: [{ id: 'PED_SKY', center: [15, 6.5, 4.6], duration: 8 }],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['PED_SKY'],
      wires: [
        {
          buttonId: 'PED_SKY',
          points: [
            [15, 6.53, 4.6],
            [15, 6.53, 4.02],
            [14.65, 6.53, 4.02],
            [14.65, 6.53, 0.44],
            [14.65, 6.45, 0.035],
            // Under the observation window, up past its east jamb, then below
            // the 07 placard to an indicator clear of the chamberlock frame.
            [19.9, 6.45, 0.035],
            [19.9, 12.95, 0.035],
            [25.94, 12.95, 0.035],
            [25.94, 12.95, 9.0],
          ],
        },
      ],
    },
    {
      id: 'pit-shutter',
      kind: 'shutter',
      center: [12.7, 6.47, 0.6],
      width: 3.4,
      height: 3.4,
      rotation: [q, 0, 0, q],
      requiredButtons: ['B_PIT'],
      wires: [
        {
          buttonId: 'B_PIT',
          points: [
            [10.5, 6.53, 5.9],
            [12.7, 6.53, 5.9],
            [12.7, 6.53, 4.02],
          ],
        },
      ],
    },
  ],
  glass: [],
  fizzlers: [],
  annotations: [
    {
      label: 'Catch the ballast',
      paths: [
        [
          [4, 2.7, 8.25],
          [9, 8, 8.25],
          [14, 6.6, 8.25],
        ],
      ],
    },
    {
      label: 'Invert velocity',
      paths: [
        [
          [12.7, 6.5, 2.3],
          [12.7, -5.5, 2.3],
        ],
        [
          [7, 7.8, 10.5],
          [18, 13.5, 10.5],
          [24, 12.5, 10.5],
        ],
      ],
    },
  ],
}
