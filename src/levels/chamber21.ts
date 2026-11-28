import { atrium, panel, slab, transversePane } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(21, 22, 12, 15, [], 44)
export const chamber21: Chamber = {
  ...shell,
  id: 'chamber21',
  number: '21',
  title: 'The Aperture Gauntlet',
  difficulty: 'architect',
  brief:
    'Energize the staging span and launch with the first prism. Thread the gallery relays, then drop the second prism from the rising undertow to weight the Apex lock.',
  room: { min: [0, 0, 0], max: [44, 21, 22] },
  probePosition: [25, 9, 11],
  observationWall: 'observatory',
  spawn: { feet: [2, 2, 18], target: [6, 2, 16] },
  walls: [
    ...shell.walls,
    slab('staging-balcony', 0, 6, 1.5, 2, 12, 22),
    slab('island-launch-bracket', 15, 18, 0, 1.5, 12.6, 16.8),
    slab('launch-island', 14, 19, 1.5, 2, 12, 19),
    slab('bridge-stop', 17.8, 18, 2, 2.25, 14.4, 17.6),
    slab('optical-pier', 17, 19, 0, 4.6, 2, 5),
    slab('optical-gallery', 11, 30, 4.6, 5, 0, 9),
    slab('return-mount', 10.6, 11, 5, 8, 2.5, 5.5),
    slab('laser-plinth', 18.6, 21.4, 5, 5.12, 3, 5),
    slab('west-pocket', 24, 25.8, 5, 8.4, 8.6, 9),
    slab('east-pocket', 28.2, 30, 5, 8.4, 8.6, 9),
    slab('undertow-quay', 24, 31, 2.6, 3, 9, 16),
    slab('quay-pier', 25, 27, 0, 2.6, 10.5, 14),
    { ...slab('funnel-crown', 26, 30, 17, 17.5, 14, 18), ceilingHung: true },
    slab('apex-spire', 35.6, 38.4, 0, 11.55, 14.6, 17.4),
    slab('apex-capital', 34, 40, 10.6, 11.55, 13, 19),
    slab('apex-deck', 29.55, 44, 11.55, 12, 10, 22),
  ],
  glass: [
    slab('staging-view', 5.84, 6, 2, 10, 18, 22),
    slab('gallery-end-view', 29.84, 30, 5, 13, 0, 8.6),
    transversePane('gallery-quay-view', 19, 24, 5, 12, 8.8, 9),
    transversePane('quay-screen', 24, 30, 8.4, 12, 8.8, 9),
    transversePane('apex-balustrade', 30, 43.8, 12, 13, 10, 10.12),
  ],
  hazards: [{ min: [0, 0, 0], max: [44, 0.6, 22] }],
  panels: [
    panel('P_FEED', 'observatory', [20, 6.22, 0], [0, 0, 1], [1, 0, 0]),
    panel('P_RETURN', 'return-mount', [11, 6.22, 4], [1, 0, 0], [0, 0, -1]),
  ],
  pedestals: [{ id: 'STAGE', center: [3.5, 2, 16] }],
  bridges: [
    {
      id: 'staging-span',
      origin: [5.98, 2.04, 16],
      direction: [1, 0, 0],
      up: [0, 1, 0],
      width: 2.8,
      thickness: 0.12,
      requiredButtons: ['STAGE'],
      wires: [
        {
          buttonId: 'STAGE',
          points: [
            [3.5, 2.04, 16],
            [5.8, 2.04, 16],
          ],
        },
      ],
    },
  ],
  faithPlates: [
    {
      id: 'optical-launch',
      center: [16, 2, 13.3],
      normal: [0, 1, 0],
      size: [2, 0.18, 2],
      launchVelocity: [0, 13, -8],
    },
  ],
  cubes: [
    { id: 'staging-prism', kind: 'prism', spawn: [4, 2.45, 18], size: 0.85 },
    { id: 'transfer-prism', kind: 'prism', spawn: [26.8, 5.45, 6], size: 0.85 },
  ],
  lasers: [{ id: 'optical-feed', origin: [20, 5.36, 4.87], direction: [0, 0, -1] }],
  relays: [
    { id: 'INLINE', center: [16, 5, 4], radius: 0.5 },
    { id: 'TURN', center: [23, 5, 6.8], radius: 0.5 },
  ],
  funnels: [
    {
      id: 'undertow',
      origin: [28, 16.98, 16],
      direction: [0, -1, 0],
      radius: 1.65,
      reversedBy: ['TURN'],
      requiredButtons: ['INLINE'],
      wires: [
        {
          buttonId: 'TURN',
          points: [
            [28.68, 3.04, 9.05],
            [28.68, 3.04, 12],
            [29.8, 3.04, 12],
            [29.8, 3.04, 16],
            [29.65, 3.04, 16],
          ],
        },
      ],
    },
  ],
  buttons: [{ id: 'BALLAST', center: [33.2, 12, 16], radius: 1.25 }],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['STAGE', 'INLINE', 'TURN', 'BALLAST'],
      wires: [
        {
          buttonId: 'BALLAST',
          points: [
            [33.2, 12.04, 16],
            [33.2, 12.04, 18.4],
            [43.94, 12.04, 18.4],
            [43.94, 13.3, 18.4],
          ],
        },
        // Two embedded supply feeds emerge on the inner face of the Apex deck.
        {
          buttonId: 'STAGE',
          points: [
            [43.94, 12.04, 17.4],
            [43.94, 13.3, 17.4],
          ],
        },
        {
          buttonId: 'INLINE',
          points: [
            [43.94, 12.04, 10.9],
            [43.94, 13.3, 10.9],
          ],
        },
        {
          buttonId: 'TURN',
          points: [
            [23, 5.04, 6.8],
            [28.8, 5.04, 6.8],
            [28.8, 5.04, 0.06],
            [28.8, 14.9, 0.06],
            [43.94, 14.9, 0.06],
            [43.94, 14.9, 11.95],
            [43.94, 13.3, 11.95],
          ],
        },
      ],
    },
    {
      id: 'twin-shutter',
      kind: 'shutter',
      center: [27, 5, 8.8],
      width: 2.4,
      height: 3,
      orButtons: true,
      requiredButtons: ['INLINE', 'TURN'],
      wires: [
        {
          buttonId: 'INLINE',
          points: [
            [16, 5.04, 4],
            [16, 5.04, 7.8],
            [24.6, 5.04, 7.8],
            [24.6, 5.04, 8.56],
            [24.6, 6.2, 8.56],
          ],
        },
      ],
    },
  ],
  fizzlers: [
    {
      ...transversePane('quay-field', 25.8, 28.2, 5, 8.4, 8.98, 9.12),
      disabledBy: ['INLINE', 'TURN'],
      disableMode: 'all',
      wires: [
        {
          buttonId: 'INLINE',
          points: [
            [24.6, 5.04, 8.56],
            [25.65, 5.04, 8.56],
            [25.65, 5.04, 9],
          ],
        },
        {
          buttonId: 'TURN',
          points: [
            [28.8, 5.04, 6.8],
            [28.8, 5.04, 8.56],
            [28.24, 5.04, 8.56],
            [28.24, 5.04, 9],
          ],
        },
      ],
    },
  ],
  annotations: [
    {
      label: 'Cross the staging span with the first prism',
      paths: [
        [
          [5.98, 2.04, 16],
          [16, 2, 16],
          [16, 2, 13.3],
          [16, 5.6, 9],
          [16, 5, 7],
        ],
      ],
    },
    {
      label: 'Turn the gallery beam through both relays',
      paths: [
        [
          [11, 5.44, 4],
          [16, 5.44, 4],
          [23, 5.44, 4],
          [23, 5.44, 6.8],
        ],
      ],
    },
    {
      label: 'Release the second prism onto the Apex ballast plate',
      paths: [
        [
          [27, 5, 9],
          [28, 3, 16],
          [28, 14, 16],
          [33.2, 12, 16],
        ],
      ],
    },
  ],
}
