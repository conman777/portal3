import type { Chamber, Point } from './schema'
import { atrium, panel, slab } from './atrium.ts'

const shell = atrium(14, 15, 7.5, 12.7, [
  [10, 0.03, 3],
  [10, 0.03, 0.3],
  [21.94, 0.03, 0.3],
  [21.94, 7.56, 0.3],
  [21.94, 7.56, 10.5],
  [21.94, 8.9, 10.5],
  [21.94, 8.9, 11.4],
])
const glass = (id: string, center: Point, length: number, across = false, height = 14) => ({
  id,
  center,
  size: [0.12, height, length] as Point,
  rotation: across ? ([0, Math.SQRT1_2, 0, Math.SQRT1_2] as [number, number, number, number]) : undefined,
})
export const chamber05: Chamber = {
  ...shell,
  id: 'chamber05',
  number: '05',
  title: 'Ballistic',
  brief:
    'Send the ballast through the receiving aperture into the sealed switch bay. Redirect your own flight to the upper chamberlock.',
  room: { min: [0, 0, 0], max: [22, 14, 15] },
  observationWall: 'observatory',
  spawn: { feet: [1.6, 0, 10.7], target: [5.4, 0.45, 7.65] },
  walls: [...shell.walls, slab('landing-floor', 7.5, 22, 7.22, 7.5, 10.4, 15)],
  doors: [
    ...shell.doors,
    {
      id: 'launch-cover',
      wall: 'left',
      kind: 'shutter',
      center: [0.035, 9.97, 12.75],
      width: 2.25,
      height: 2.86,
      rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
      requiredButtons: ['ballast'],
      wires: [],
    },
  ],
  // The receiving bay recycles a misdirected test subject without losing the test cube.
  hazards: [{ min: [7.99, 0, 0.99], max: [12.01, 14, 5.01], playerOnly: true }],
  glass: [
    glass('cage-west', [7.9, 5, 3], 4.2, false, 10),
    glass('cage-east', [12.1, 7, 3], 4.2),
    glass('cage-north', [10, 7, 0.9], 4.2, true),
    glass('cage-south', [10, 7, 5.1], 4.2, true),
  ],
  faithPlates: [
    {
      id: 'plate-a',
      center: [4, 0, 8],
      normal: [0, 1, 0],
      size: [2.4, 0.19, 1.65],
      launchVelocity: [18, 18, -1.35],
      cooldown: 0.65,
    },
  ],
  panels: [
    panel('P_FLING_WALL', 'east-north', [22, 9.8, 6.65], [-1, 0, 0], [0, 0, 1]),
    panel('P_CAGE_CEIL', 'ceiling', [10, 14, 3], [0, -1, 0], [1, 0, 0], [0, 0, 1]),
    panel('P_EXIT_LAUNCH', 'left', [0, 11.4, 12.75], [1, 0, 0], [0, 0, -1]),
  ],
  cubes: [{ id: 'ballast-cube', initial: [3.4,0.43,5.7], spawn: [3.4, 12.8, 5.7], size: 0.85, dropper: [3.4, 14, 5.7] }],
  buttons: [{ id: 'ballast', center: [10, 0, 3], radius: 1.65 }],
  fizzlers: [],
  annotations: [
    {
      label: 'Cube volley',
      paths: [
        [
          [22, 9.8, 6.65],
          [10, 14, 3],
          [10, 0, 3],
        ],
      ],
    },
    {
      label: 'Exit flight',
      paths: [
        [
          [0, 11.4, 12.75],
          [10, 7.5, 12],
        ],
      ],
    },
  ],
}
