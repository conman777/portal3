import { atrium, panel, slab } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(12, 14, 2.5, 9, [], 24)
export const chamber10: Chamber = {
  ...shell,
  id: 'chamber10',
  number: '10',
  title: 'Shutter Logic',
  difficulty: 'grandmaster',
  brief: 'Your access privileges have been reviewed. The two departments have reached separate conclusions.',
  room: { min: [0, 0, 0], max: [24, 12, 14] },
  observationWall: 'observatory',
  spawn: { feet: [5.5, 2.5, 9.4], target: [3, 3.25, 2] },
  walls: [
    ...shell.walls.filter((w) => w.id !== 'floor'),
    slab('west-floor', 0, 7, 0, 2.5, 0, 14),
    slab('east-floor', 17, 24, 0, 2.5, 0, 14),
  ],
  hazards: [{ min: [7, 0, 0], max: [17, 0.8, 14] }],
  // Inspection slit admits a ballast cube but is too short for a crouching subject.
  glass: [
    {
      id: 'pull-sill',
      center: [5, 2.635, 0.315],
      size: [0.27, 0.27, 2.1],
      rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
    },
    {
      id: 'pull-screen',
      center: [5, 5.24, 0.315],
      size: [0.27, 2.72, 2.1],
      rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
      passesPortalShots: true,
    },
  ],
  panels: [
    panel('P_WEST_PULL', 'observatory', [5, 3.65, 0], [0, 0, 1], [1, 0, 0]),
    panel('P_EAST_PULL', 'east-north', [24, 3.65, 5], [-1, 0, 0], [0, 0, 1]),
  ],
  bridges: [
    {
      id: 'crossing',
      origin: [0.15, 2.53, 7],
      direction: [1, 0, 0],
      up: [0, 1, 0],
      width: 2.1,
      thickness: 0.12,
      inverted: true,
      requiredButtons: ['R_BRIDGE'],
      wires: [
        {
          buttonId: 'R_BRIDGE',
          points: [
            [6.4, 2.55, 1.4],
            [6.4, 2.55, 5.85],
            [0.1, 2.55, 5.85],
            [0.1, 2.55, 7],
          ],
        },
      ],
    },
  ],
  lasers: [{ id: 'thermal', origin: [3, 2.96, 0.18], direction: [0, 0, 1] }],
  relays: [{ id: 'R_BRIDGE', center: [6.4, 2.5, 1.4], radius: 0.38, height: 1 }],
  receptacles: [{ id: 'R_EXIT', center: [23.84, 2.93, 1.4], normal: [-1, 0, 0], radius: 0.55 }],
  cubes: [
    { id: 'prism', kind: 'prism', spawn: [1.8, 2.94, 4], size: 0.85 },
    { id: 'ballast', spawn: [5.3, 2.94, 4], size: 0.85 },
  ],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['R_BRIDGE', 'R_EXIT'],
      wires: [
        {
          buttonId: 'R_BRIDGE',
          points: [
            [6.4, 2.55, 1.4],
            [6.97, 2.55, 1.4],
            [6.97, 0.65, 1.4],
            [17.02, 0.65, 1.4],
            [17.02, 2.55, 1.4],
            [17.02, 2.55, 7.42],
            [23.93, 2.55, 7.42],
            [23.93, 3.28, 7.42],
          ],
        },
        {
          buttonId: 'R_EXIT',
          points: [
            [23.93, 2.93, 1.4],
            // Over P_EAST_PULL, landing above the R_BRIDGE indicator.
            [23.93, 5.45, 1.4],
            [23.93, 5.45, 7.42],
            [23.93, 3.75, 7.42],
          ],
        },
      ],
    },
  ],
  buttons: [],
  fizzlers: [],
  annotations: [],
}
