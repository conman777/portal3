import { atrium, panel, slab, transversePane } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(20, 20, 10, 14, [], 40)
export const chamber20: Chamber = {
  ...shell,
  id: 'chamber20',
  number: '20',
  title: 'Harmonic Lock',
  difficulty: 'architect',
  brief:
    'Launch both prisms to the gallery. Leave one on the relay circuit and carry the other through the lift beam to charge the tower span.',
  room: { min: [0, 0, 0], max: [40, 20, 20] },
  observationWall: 'observatory',
  probePosition: [22, 8, 11],
  spawn: { feet: [4, 1, 15], target: [7, 1, 12] },
  walls: [
    ...shell.walls,
    slab('west-floor', 0, 11, 0, 1, 0, 20),
    slab('gallery', 0, 25, 3.65, 4, 0, 7),
    slab('reactor-floor', 11, 29, 0, 1, 7, 20),
    { ...slab('lift-head', 24, 29, 14, 14.5, 14.5, 18), ceilingHung: true },
    slab('relay-bracket', 28.4, 29.6, 8.65, 9, 15.65, 16.65),
    { ...slab('catch-deck', 22, 29, 9.6, 10, 10, 12.8), ceilingHung: true },
    slab('span-projector', 22, 24, 9, 10, 12.8, 15.5),
    slab('tower', 35, 40, 9.6, 10, 9, 20),
    slab('span-receiver', 35, 35.5, 10, 10.18, 12.65, 15.35),
    slab('tower-optics', 35, 40, 9.6, 10, 0, 9),
    slab('gallery-optics', 6.5, 9.5, 4, 4.12, 3, 5),
    slab('lock-west-pocket', 35, 36.9, 10, 13.4, 9.8, 10.2),
    slab('lock-east-pocket', 38.9, 40, 10, 13.4, 9.8, 10.2),
  ],
  glass: [
    slab('west-view', 10.85, 11, 1, 16, 7, 20),
    transversePane('gallery-window', 11, 22, 4, 12, 6.85, 7),
    slab('reactor-view', 28.92, 29.08, 1, 9.6, 7, 20),
    slab('tower-view', 34.85, 35, 1, 9.6, 0, 20),
  ],
  panels: [
    panel('P_SOURCE', 'observatory', [8, 5.22, 0], [0, 0, 1], [1, 0, 0]),
    panel('P_GALLERY', 'left', [0, 5.22, 4], [1, 0, 0], [0, 0, -1]),
  ],
  faithPlates: [
    {
      id: 'gallery-launch',
      center: [5, 1, 11],
      normal: [0, 1, 0],
      size: [2, 0.18, 2],
      launchVelocity: [0, 13, -7],
    },
  ],
  cubes: [
    { id: 'gallery-prism', kind: 'prism', spawn: [4, 1.45, 14], size: 0.85 },
    { id: 'lift-prism', kind: 'prism', spawn: [7, 1.45, 14], size: 0.85 },
  ],
  lasers: [
    { id: 'gallery-feed', origin: [8, 4.36, 4.87], direction: [0, 0, -1] },
    { id: 'tower-feed', origin: [37, 10.46, 0.18], direction: [0, 0, 1] },
    { id: 'lift-feed', origin: [27.72, 13.98, 16.15], direction: [0, -1, 0] },
  ],
  relays: [
    { id: 'PHASE', center: [13, 4, 4], radius: 0.48 },
    { id: 'SYNC', center: [18, 4, 6], radius: 0.48 },
    { id: 'CAPTURE', center: [28.8, 9, 16.15], height: 3, radius: 0.48, latched: true },
  ],
  bridges: [
    {
      id: 'tower-span',
      origin: [24.02, 10.02, 14],
      direction: [1, 0, 0],
      up: [0, 1, 0],
      width: 2.5,
      thickness: 0.12,
      requiredButtons: ['PHASE', 'SYNC', 'CAPTURE'],
      wires: [
        {
          buttonId: 'CAPTURE',
          points: [
            [28.8, 9.04, 16.15],
            [29.14, 9.04, 16.15],
            [29.14, 9.04, 14],
            [29.14, 9.5, 14],
          ],
        },
      ],
    },
  ],
  funnels: [
    { id: 'reactor-lift', origin: [26, 13.98, 16.15], direction: [0, -1, 0], radius: 1.55, reversedBy: ['SYNC'] },
  ],
  receptacles: [{ id: 'HARMONY', center: [39.85, 10.46, 6], normal: [-1, 0, 0], radius: 0.52 }],
  buttons: [],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['PHASE', 'SYNC', 'CAPTURE', 'HARMONY'],
      wires: [
        {
          buttonId: 'PHASE',
          points: [
            [13, 4.04, 4],
            [13, 4.04, 0.06],
            [13, 14.6, 0.06],
            [39.94, 14.6, 0.06],
            [39.94, 14.6, 10.1],
            [39.94, 11.3, 10.1],
          ],
        },
        {
          buttonId: 'SYNC',
          points: [
            [18, 4.04, 6],
            [18, 4.04, 0.06],
            [18, 15.2, 0.06],
            [39.94, 15.2, 0.06],
            [39.94, 15.2, 10.8],
            [39.94, 11.3, 10.8],
          ],
        },
        {
          buttonId: 'CAPTURE',
          points: [
            [28.8, 9.04, 16.15],
            [28.8, 9.04, 17.1],
            [28.8, 9.55, 17.1],
            [35.1, 9.55, 17.1],
            [35.1, 10.04, 17.1],
            [39.94, 10.04, 17.1],
            [39.94, 11.3, 17.1],
          ],
        },
        {
          buttonId: 'HARMONY',
          points: [
            [39.94, 10.95, 6],
            [39.94, 13.8, 6],
            [39.94, 13.8, 16.3],
            [39.94, 11.3, 16.3],
          ],
        },
      ],
    },
    {
      id: 'tower-pass',
      kind: 'shutter',
      center: [37.9, 10, 10],
      width: 2,
      height: 3,
      orButtons: true,
      requiredButtons: ['SYNC', 'HARMONY'],
      wires: [
        {
          buttonId: 'HARMONY',
          points: [
            [39.94, 10.46, 6],
            [39.94, 10.46, 7],
            [39.94, 10.05, 7],
            [39.4, 10.05, 7],
            [39.4, 10.05, 9.75],
            [39.4, 11.25, 9.75],
          ],
        },
      ],
    },
  ],
  fizzlers: [
    {
      ...transversePane('reactor-field', 22, 25, 4, 8, 6.85, 7),
      disabledBy: ['PHASE', 'SYNC'],
      disableMode: 'all',
    },
    // The launch gallery can be approached from below and from the east edge.
    // Its permanent service grilles keep both cube deliveries on the launch route.
    slab('under-gallery-field', 11.02, 11.16, 0, 3.65, 0, 7.05),
    slab('gallery-end-field', 24.86, 25, 4, 8, 0, 7),
  ],
  hazards: [{ min: [29, 0, 0], max: [35, 1, 20] }],
  annotations: [
    {
      label: 'Reactor transfer',
      paths: [
        [
          [23, 4, 7],
          [26, 1, 14],
          [26, 10, 14],
          [37, 10, 14],
        ],
      ],
    },
  ],
}
