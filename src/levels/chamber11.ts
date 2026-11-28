import { atrium, panel, slab } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(16, 16, 9.5, 11, [], 26)
export const chamber11: Chamber = {
  ...shell,
  id: 'chamber11',
  number: '11',
  title: 'Undertow',
  difficulty: 'grandmaster',
  brief: 'Gravity has been reassigned to another department. Please report any unauthorized floating.',
  room: { min: [0, 0, 0], max: [26, 16, 16] },
  observationWall: 'observatory',
  spawn: { feet: [5.5, 2.5, 13.4], target: [10, 4, 9] },
  walls: [
    ...shell.walls,
    slab('west-floor', 0, 7, 0, 2.5, 0, 16),
    slab('receiving-floor', 11.2, 14.9, 7.05, 7.5, 0, 5.5),
    slab('east-floor', 18, 26, 9, 9.5, 0, 16),
    slab('landing-floor', 7.45, 18, 9, 9.5, 5.4, 8.6),
    slab('projector-pier', 0, 0.32, 0, 5.15, 7.6, 10.2),
  ],
  panels: [
    panel('P_FUNNEL_SRC', 'east-north', [26, 3.75, 8.9], [-1, 0, 0], [0, 0, 1]),
    panel('P_ALCOVE_FEED', 'observatory', [13, 8.7, 0], [0, 0, 1], [1, 0, 0]),
    panel('P_EAST_PULL', 'ceiling', [6, 16, 7], [0, -1, 0], [1, 0, 0], [0, 0, 1]),
  ],
  hazards: [{ min: [7, 0, 0], max: [26, 0.45, 16] }],
  glass: [{ id: 'catch-backstop', center: [13.05, 8.65, 4.76], size: [0.12, 2.3, 3.7], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2], passesPortalShots: true }],
  funnels: [
    {
      id: 'undertow',
      origin: [0.37, 3.75, 8.9],
      direction: [1, 0, 0],
      radius: 1.04,
      reversedBy: ['B_REV'],
      wires: [
        {
          buttonId: 'B_REV',
          points: [
            [4.4, 2.55, 6.6],
            [0.37, 2.55, 6.6],
            [0.37, 2.55, 8.9],
            [0.37, 3.75, 8.9],
          ],
        },
      ],
    },
  ],
  cubes: [
    { id: 'ballast', initial: [3.6, 2.95, 11.3], spawn: [3.6, 14.7, 11.3], dropper: [3.6, 16, 11.3], size: 0.85 },
    { id: 'prism', kind: 'prism', spawn: [5.7, 2.95, 5.2], size: 0.85 },
  ],
  pedestals: [{ id: 'B_REV', interactionRange: 3.2, center: [4.4, 2.5, 6.6] }],
  buttons: [{ id: 'B_LOCK', center: [13, 7.5, 3.55], radius: 1 }],
  lasers: [{ id: 'thermal', origin: [25.82, 9.94, 7], direction: [-1, 0, 0] }],
  receptacles: [{ id: 'R_SKY', center: [23, 9.94, 0.12], normal: [0, 0, 1], radius: 0.58 }],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['B_LOCK', 'R_SKY'],
      wires: [
        {
          buttonId: 'B_LOCK',
          points: [
            [13, 7.54, 3.55],
            [14.35, 7.54, 3.55],
            [14.35, 7.54, 0.06],
            [14.35, 9.55, 0.06],
            [25.92, 9.55, 0.06],
            [25.92, 9.55, 9.8],
            [25.92, 9.85, 9.8],
          ],
        },
        {
          buttonId: 'R_SKY',
          points: [
            [23, 9.94, 0.12],
            [23, 9.73, 0.12],
            [25.92, 9.73, 0.12],
            // Hop over the thermal emitter housing (z 6.64–7.36, y up to 10.3).
            [25.92, 9.73, 6.3],
            [25.92, 10.5, 6.3],
            [25.92, 10.5, 7.7],
            [25.92, 9.85, 7.7],
            [25.92, 9.85, 9.35],
          ],
        },
      ],
    },
    {
      id: 'receiver-cover',
      kind: 'shutter',
      center: [23, 9.5, 0.61],
      width: 1.45,
      height: 1.36,
      requiredButtons: ['B_REV'],
      wires: [],
    },
  ],
  fizzlers: [],
  annotations: [],
}
