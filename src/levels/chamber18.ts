import { atrium, panel, slab, transversePane } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(16, 22, 1, 17, [], 38)
const hubBearing = Math.atan2(6.2, 14.68)
export const chamber18: Chamber = {
  ...shell,
  id: 'chamber18',
  number: '18',
  title: 'The Switchboard',
  difficulty: 'architect',
  brief: 'Send power clockwise. Leave each relay lit before moving the connection to the return line.',
  room: { min: [0, 0, 0], max: [38, 16, 22] },
  observationWall: 'observatory',
  probePosition: [19, 5, 11],
  spawn: { feet: [4, 1, 8], target: [8, 1.5, 5] },
  walls: [
    ...shell.walls,
    slab('service-floor', 0, 38, 0, 1, 0, 22),
    slab('hub-cap', 15, 23, 8, 8.4, 8, 14),
    slab('hub-base', 15, 23, 1, 1.25, 8, 14),
    slab('return-west', 17.6, 20.4, 1, 4.4, 14, 16),
    slab('return-east', 17.6, 20.4, 1, 4.4, 18, 20),
    slab('return-header', 18.8, 19.2, 4, 8, 16, 18),
    slab('transfer-left', 28, 30, 1, 4.1, 10.65, 11.75),
    slab('transfer-right', 32, 34, 1, 4.1, 10.65, 11.75),
    slab('transfer-header', 30, 32, 4, 8, 10.65, 11.75),
    slab('receive-left-pocket', 20, 23, 1, 4.3, 2.88, 3.68),
    slab('receive-right-pocket', 25, 28, 1, 4.3, 2.88, 3.68),
    slab('receive-roof', 20, 28, 4, 4.3, 0, 3),
    slab('receive-east', 27.7, 28, 1, 4, 0, 3),
    slab('pickup-plinth', 7, 9, 1, 1.3, 5, 7),
  ],
  glass: [
    { ...slab('receive-west', 20, 20.3, 1, 4, 0, 3), passesPortalShots: true },
    transversePane('hub-north', 15, 23, 1.25, 8, 8, 8.14),
    transversePane('hub-south', 15, 23, 1.25, 8, 13.86, 14),
    slab('hub-west', 15, 15.14, 1.25, 8, 8.14, 13.86),
    slab('hub-east', 22.86, 23, 1.25, 8, 8.14, 13.86),
    { ...slab('north-partition', 18.92, 19.08, 1, 16, 0, 8), passesPortalShots: true },
    transversePane('west-partition', 0, 15, 1, 16, 10.9, 11.1),
    transversePane('east-view', 23, 28, 1, 16, 10.9, 11.1),
    transversePane('east-end', 34, 38, 1, 16, 10.9, 11.1),
    slab('return-end', 18.92, 19.08, 1, 16, 20, 22),
  ],
  panels: [
    panel('P_NW', 'left', [0, 2.25, 4], [1, 0, 0], [0, 0, -1]),
    panel('P_NE', 'observatory', [24, 2.25, 0], [0, 0, 1], [1, 0, 0]),
    panel('P_SEND', 'south', [26, 2.25, 22], [0, 0, -1], [-1, 0, 0]),
    panel('P_RETURN', 'left', [0, 2.25, 19], [1, 0, 0], [0, 0, -1]),
  ],
  cubes: [
    { id: 'input-prism', kind: 'prism', spawn: [5, 1.45, 6], size: 0.85 },
    { id: 'turn-prism', kind: 'prism', spawn: [24, 1.45, 4], size: 0.85 },
    { id: 'ballast', spawn: [33, 1.45, 16], size: 0.85 },
  ],
  lasers: [
    { id: 'input', origin: [22.68, 1.69, 12.2], direction: [-Math.cos(hubBearing), 0, -Math.sin(hubBearing)] },
  ],
  relays: [
    { id: 'NE', center: [22, 1, 6], radius: 0.52 },
    { id: 'SE', center: [26, 1, 14.9], radius: 0.52 },
    { id: 'SW', center: [6, 1, 19], radius: 0.54 },
  ],
  buttons: [{ id: 'LOAD', center: [34, 1, 19], radius: 1 }],
  pedestals: [{ id: 'RETURN', center: [10, 1, 16] }],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['NE', 'SE', 'SW', 'LOAD', 'RETURN'],
      wires: [
        {
          buttonId: 'NE',
          points: [
            [22, 1.05, 6],
            [37.94, 1.05, 6],
            [37.94, 3.25, 6],
            [37.94, 3.25, 13.0],
            [37.94, 2.3, 13.0],
          ],
        },
        {
          buttonId: 'SE',
          points: [
            [26, 1.05, 14.9],
            [36.2, 1.05, 14.9],
            [36.2, 1.05, 13.68],
            [37.94, 1.05, 13.68],
            [37.94, 2.3, 13.68],
          ],
        },
        {
          buttonId: 'SW',
          points: [
            [6, 1.05, 19],
            [6, 1.05, 21.94],
            [37.94, 1.05, 21.94],
            [37.94, 3.05, 21.94],
            [37.94, 3.05, 20.3],
            [37.94, 2.3, 20.3],
          ],
        },
        {
          buttonId: 'LOAD',
          points: [
            [34, 1.05, 19],
            [37.94, 1.05, 19],
            [37.94, 2.3, 19],
          ],
        },
        {
          buttonId: 'RETURN',
          points: [
            [10, 1.05, 16],
            [10, 1.05, 21.55],
            [37.94, 1.05, 21.55],
            [37.94, 1.05, 19.65],
            [37.94, 2.3, 19.65],
          ],
        },
      ],
    },
    {
      id: 'transfer',
      kind: 'shutter',
      center: [31, 1, 11],
      width: 2,
      height: 3,
      requiredButtons: ['NE', 'SE'],
      wires: [
        {
          buttonId: 'SE',
          points: [
            [26, 1.04, 14.9],
            [26, 1.04, 12.2],
            [32.7, 1.04, 12.2],
            [32.7, 1.04, 11.8],
            [32.7, 2.2, 11.8],
          ],
        },
      ],
    },
    {
      id: 'transfer-isolator',
      kind: 'shutter',
      center: [31, 1, 11.5],
      width: 2,
      height: 3,
      inverted: true,
      requiredButtons: ['LOAD'],
      wires: [
        {
          buttonId: 'LOAD',
          points: [
            [34, 1.04, 19],
            [35.3, 1.04, 19],
            [35.3, 1.04, 12.5],
            [33.45, 1.04, 12.5],
            [33.45, 1.04, 11.8],
            [33.45, 2.2, 11.8],
          ],
        },
      ],
    },
    {
      id: 'return-isolator',
      kind: 'shutter',
      center: [24, 1, 3.51],
      width: 2,
      height: 3,
      inverted: true,
      requiredButtons: ['SW'],
      wires: [
        {
          buttonId: 'SW',
          points: [
            [6, 1.04, 19],
            [6, 1.04, 13],
            [14.4, 1.04, 13],
            [14.4, 1.04, 4.95],
            [25.8, 1.04, 4.95],
            [25.8, 1.04, 3.73],
            [25.8, 2.2, 3.73],
          ],
        },
      ],
    },
    {
      id: 'receive',
      kind: 'shutter',
      center: [24, 1, 3.12],
      width: 2,
      height: 3,
      requiredButtons: ['NE'],
      wires: [
        {
          buttonId: 'NE',
          points: [
            [22, 1.04, 6],
            [21.4, 1.04, 6],
            [21.4, 1.04, 3.73],
            [21.4, 2.2, 3.73],
          ],
        },
      ],
    },
    {
      id: 'return',
      kind: 'shutter',
      center: [19, 1, 17],
      rotation: shell.doors[0].rotation,
      width: 2,
      height: 3,
      requiredButtons: ['LOAD'],
      wires: [],
    },
  ],
  fizzlers: [{ ...slab('load-field', 18.88, 19.12, 1, 4, 16, 18), disabledBy: ['LOAD'] }],
  annotations: [
    {
      label: 'Clockwise optical bus',
      paths: [
        [
          [22.68, 1.69, 12.2],
          [8, 1.69, 6],
          [26, 1.69, 6],
          [26, 1.69, 22],
        ],
        [
          [0, 1.69, 19],
          [6, 1.69, 19],
        ],
      ],
    },
  ],
}
