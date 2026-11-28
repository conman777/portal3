import { atrium, panel, slab } from './atrium.ts'
import type { Chamber, Solid, Point } from './schema'

const shell = atrium(17.2, 16, 13.8, 8, [], 38)
const q = Math.SQRT1_2
function ramp(id: string, x: number, y: number, z: number): Solid {
  return {
    id,
    center: [x - 0.1 * q, y - 0.1 * q, z],
    size: [3, 0.2, 3.25],
    rotation: [0, 0, -Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)],
  }
}
function launch(id: string, wall: string, origin: Point) {
  return panel(id, wall, origin, [q, q, 0], [0, 0, -1], [-q, q, 0])
}
export const chamber17: Chamber = {
  ...shell,
  id: 'chamber17',
  number: '17',
  title: 'Double Inversion',
  difficulty: 'architect',
  brief:
    'Deliver ballast to the shaft interlock. Use the shallow well to reach the deep well, then exchange the launch panel.',
  room: { min: [0, -4, 0], max: [38, 17.2, 16] },
  probePosition: [15.6, 10.3, 8],
  observationWall: 'observatory',
  spawn: { feet: [3, 2, 10], target: [6, 4, 7] },
  walls: [
    ...shell.walls.filter((w) => w.id !== 'floor'),
    slab('loading-bay', 0, 9, 0, 2, 0, 16),
    slab('west-balcony', 2, 10, 7.6, 8, 0, 6),
    slab('pit-a-floor', 5, 9, 2, 3, 6, 10),
    slab('pit-a-west', 4.7, 5, 2, 8, 6, 10),
    slab('pit-a-east', 9, 9.3, 2, 8, 6, 10),
    slab('pit-a-south', 5, 9, 2, 8, 10, 10.3),
    slab('pit-a-north', 5, 9, 3, 7.6, 5.8, 6),
    slab('west-launch-bracket', 9.2, 10.95, 6.35, 6.65, 7.7, 8.3),
    slab('west-launch-piston', 10.56, 10.84, 6.65, 7.8, 7.82, 8.18),
    slab('east-launch-bracket', 21.55, 22.05, 6.35, 6.65, 10.15, 12.7),
    slab('east-launch-piston', 21.66, 21.94, 6.65, 7.8, 12.32, 12.68),
    ramp('west-launch', 10.7, 8, 8),
    ramp('east-launch', 21.8, 8, 12.5),
    slab('shaft-b-floor', 18.5, 22.5, -4.24, -4, 6, 10),
    slab('shaft-b-north', 18.5, 22.5, -4, 7.7, 5.7, 6),
    slab('shaft-b-south', 18.5, 22.5, -4, 7.7, 10, 10.3),
    slab('shaft-b-east', 22.5, 22.85, -4, 9.8, 6, 10),
    slab('shaft-b-guide', 21.65, 22.5, -1, 7.7, 6, 10),
    slab('deep-pocket-west', 16.3, 18.5, 7.48, 7.85, 6, 10),
    slab('deep-pocket-east', 22.5, 24.7, 7.48, 7.85, 6, 10),
    slab('shaft-b-west', 18.15, 18.5, -4, 7.7, 6, 10),
    slab('shaft-rim', 18.5, 23, 7.35, 7.7, 2, 6),
    slab('sky-deck', 33, 38, 13.4, 13.8, 5, 10),
    slab('catch-projector', 32.8, 36, 13, 13.8, 9.8, 10),
  ],
  glass: [
    slab('west-view', 9.65, 9.8, 0, 16, 0, 3),
    slab('shaft-view', 23.1, 23.25, 0, 16, 0, 6),
    slab('transfer-view', 9.65, 9.8, 0, 16, 10.7, 16),
    slab('transfer-transom', 9.65, 9.8, 12, 16, 3, 10.7),
    slab('far-transom', 23.1, 23.25, 13, 16, 6, 15.9),
    slab('shaft-guard', 22.5, 22.65, 9.8, 13, 6, 10),
  ],
  panels: [
    panel('P_A', 'pit-a-floor', [7, 3, 8], [0, 1, 0], [1, 0, 0], [0, 0, -1]),
    panel('P_B', 'shaft-b-floor', [21.23, -4, 8], [0, 1, 0], [1, 0, 0], [0, 0, -1]),
    launch('P_TRANSFER', 'west-launch', [10.7, 8, 8]),
    launch('P_SKY', 'east-launch', [21.8, 8, 12.5]),
  ],
  bridges: [
    {
      id: 'sky-catch',
      origin: [35.4, 13.8, 10.02],
      direction: [0, 0, 1],
      up: [0, 1, 0],
      width: 5.2,
      thickness: 0.12,
      requiredButtons: ['SKY'],
    },
  ],
  faithPlates: [
    { id: 'lift', center: [3, 2, 8.5], normal: [0, 1, 0], size: [2, 0.18, 1.6], launchVelocity: [0, 17, -4] },
  ],
  cubes: [{ id: 'ballast', spawn: [2, 2.45, 9], size: 0.85 }],
  buttons: [{ id: 'SHAFT', center: [4.5, 8, 3.8], radius: 1 }],
  pedestals: [{ id: 'SKY', center: [8.5, 8, 4], duration: 55 }],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['SHAFT', 'SKY'],
      wires: [
        {
          buttonId: 'SHAFT',
          points: [
            [4.5, 8.05, 3.8],
            [4.5, 8.05, 0.06],
            [4.5, 7.55, 0.06],
            [37.94, 7.55, 0.06],
            [37.94, 7.55, 4.0],
            [37.94, 15, 4.0],
          ],
        },
        {
          buttonId: 'SKY',
          points: [
            [8.5, 8.05, 4],
            [8.5, 8.05, 2.05],
            [8.5, 8.05, 0.06],
            [37.94, 8.05, 0.06],
            [37.94, 8.05, 4.65],
            [37.94, 15, 4.65],
          ],
        },
      ],
    },
    {
      id: 'deep-seal',
      kind: 'shutter',
      center: [20.5, 7.68, 6],
      width: 4,
      height: 4,
      rotation: [q, 0, 0, q],
      requiredButtons: ['SHAFT'],
      wires: [],
    },
  ],
  hazards: [
    { min: [9, -4, 0], max: [18.14, -0.15, 16] },
    { min: [22.86, -4, 0], max: [38, -0.15, 16] },
    { min: [18.14, -4, 0], max: [22.86, -0.15, 5.69] },
    { min: [18.14, -4, 10.31], max: [22.86, -0.15, 16] },
  ],
  fizzlers: [],
  annotations: [
    {
      label: 'First inversion',
      paths: [
        [
          [7, 8, 8],
          [7, 3, 8],
        ],
      ],
    },
    {
      label: 'Transfer into the deep well',
      paths: [
        [
          [10.7, 8, 8],
          [16, 10.5, 8],
          [21.23, 7.7, 8],
          [21.23, -4, 8],
        ],
      ],
    },
    {
      label: 'Skybridge catch',
      paths: [
        [
          [21.8, 8, 12.5],
          [30, 13.5, 12.5],
          [35.4, 13.8, 12.5],
        ],
      ],
    },
  ],
}
