import { atrium, panel, slab, transversePane } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(12, 18, 1, 13, [], 32)
export const chamber31: Chamber = {
  ...shell,
  id: 'chamber31',
  number: '31',
  title: 'Singularity',
  difficulty: 'singularity',
  brief: 'Beyond the containment field, the last optical receiver awaits a signal.',
  room: { min: [0, 0, 0], max: [32, 12, 18] },
  observationWall: 'observatory',
  probePosition: [18, 5, 12],
  spawn: { feet: [7, 1, 12], target: [13, 6, 7] },
  walls: [
    ...shell.walls,
    slab('deck', 0, 32, 0, 1, 0, 18),
    slab('survey-deck', 10, 16, 4.6, 5, 4, 10),
    slab('survey-back', 10, 16, 5, 8, 4, 4.4),
    slab('feed-roof', 0, 16.5, 2.09, 2.4, 0, 4),
    slab('optical-sill', 15.6, 16.4, 1, 5.83, 5, 9),
    slab('optical-header', 15.6, 16.4, 7.04, 12, 5, 9),
    slab('receiving-gallery', 26, 32, 4.6, 5, 5, 10),
    slab('scope-sill', 16, 24, 5.62, 5.8, 6, 8),
    slab('relay-plinth', 27.5, 28.5, 5, 5.68, 6.5, 7.5),
    slab('beam-stop', 25.8, 26.2, 5, 5.82, 5, 9),
    slab('catch-stop', 23.8, 24.2, 1, 3, 0, 3.5),
    slab('feed-plinth', 3, 5, 1, 1.12, 14, 16),
  ],
  glass: [
    // The two optical sources have shot windows, but neither cabinet admits a subject or prism.
    { ...transversePane('supply-window', 2, 6, 1, 12, 14, 14.12), passesPortalShots: true },
    { ...slab('supply-west', 2, 2.12, 1, 12, 14, 18), passesPortalShots: true },
    { ...slab('supply-east', 5.88, 6, 1, 12, 14, 18), passesPortalShots: true },
    { ...transversePane('final-window', 24, 28, 1, 12, 14, 14.12), passesPortalShots: true },
    slab('final-west', 24, 24.12, 1, 12, 14, 18),
    { ...slab('final-east', 27.88, 28, 1, 12, 14, 18), passesPortalShots: true },
    // Extend the observation port past the bulkhead so a diagonal shot cannot bank a low vault panel.
    transversePane('scope-north', 16.1, 24, 4.4, 8.4, 5.85, 6),
    transversePane('scope-south', 16.1, 24, 4.4, 8.4, 8, 8.15),
    slab('cargo-bulkhead', 15.9, 16.1, 1, 2.09, 0, 1),
    slab('cargo-jamb', 15.9, 16.1, 1, 2.09, 3, 5),
    slab('cargo-view', 15.9, 16.1, 2.09, 12, 0, 5),
    transversePane('dispatch-view', 0, 16.4, 1, 2.09, 3.8, 4),
    slab('gallery-view', 15.9, 16.1, 1, 12, 9, 15),
    slab('return-parapet', 15.9, 16.1, 1, 7.6, 15, 18),
    slab('port-jamb-north', 15.9, 16.1, 5.83, 7.04, 5, 6),
    slab('port-jamb-south', 15.9, 16.1, 5.83, 7.04, 8, 9),
    { ...slab('sight', 15.9, 16.1, 5.83, 7.04, 6, 8), passesPortalShots: true },
  ],
  panels: [
    panel('ACCESS', 'left', [0, 2.13, 12], [1, 0, 0], [0, 0, -1]),
    panel('SURVEY', 'survey-back', [13, 6.13, 4.4], [0, 0, 1], [1, 0, 0]),
    panel('BANK', 'east-north', [32, 6.13, 7], [-1, 0, 0], [0, 0, 1]),
    panel('SUPPLY', 'south', [4, 2.13, 18], [0, 0, -1], [-1, 0, 0]),
    panel('RETURN', 'observatory', [22, 2.13, 0], [0, 0, 1], [1, 0, 0]),
    panel('FINAL_FEED', 'south', [26, 2.13, 18], [0, 0, -1], [-1, 0, 0]),
    panel('SERVICE', 'left', [0, 2.13, 7], [1, 0, 0], [0, 0, -1]),
  ],
  cubes: [{ id: 'last-prism', kind: 'prism', spawn: [5, 1.45, 2], size: 0.85 }],
  lasers: [
    { id: 'carrier', origin: [4, 1.84, 15.9], direction: [0, 0, 1] },
    { id: 'vault-carrier', origin: [26, 1.52, 16.4], direction: [0, 0, 1] },
  ],
  relays: [
    { id: 'CARRIER', center: [28, 5.68, 7], radius: 0.42, height: 0.24 },
    { id: 'FOCUS', center: [22, 1, 4.8], radius: 0.38, height: 0.72 },
  ],
  buttons: [{ id: 'CREW', center: [6, 1, 6], radius: 1 }],
  funnels: [
    {
      id: 'dispatch',
      origin: [0.12, 1.56, 2],
      direction: [1, 0, 0],
      radius: 0.85,
      requiredButtons: ['CREW'],
      wires: [
        {
          buttonId: 'CREW',
          indicatorNormal: [1, 0, 0],
          points: [
            [6, 1.04, 6],
            [0.08, 1.04, 6],
            [0.08, 1.04, 0.85],
            [0.08, 1.55, 0.85],
          ],
        },
      ],
    },
  ],
  fizzlers: [
    {
      ...slab('containment', 15.87, 16.13, 1, 2.09, 1, 3),
      disabledBy: ['CARRIER', 'CREW'],
      disableMode: 'all',
      wires: [
        {
          buttonId: 'CARRIER',
          indicatorNormal: [-1, 0, 0],
          points: [
            [28, 5.71, 7],
            [28, 5.71, 7.54],
            [28, 5.04, 7.54],
            [31.94, 5.04, 7.54],
            [31.94, 5.04, 4.95],
            [31.94, 5.04, 0.06],
            [31.94, 1.04, 0.06],
            [16.18, 1.04, 0.06],
            [16.18, 1.04, 0.82],
            [15.82, 1.04, 0.82],
            [15.82, 1.65, 0.82],
          ],
        },
        {
          buttonId: 'CREW',
          indicatorNormal: [-1, 0, 0],
          points: [
            [6, 1.04, 6],
            [14.8, 1.04, 6],
            [14.8, 1.04, 3.25],
            [15.8, 1.04, 3.25],
            [15.8, 1.65, 3.25],
          ],
        },
      ],
    },
  ],
  receptacles: [{ id: 'FINAL', center: [31.84, 1.45, 11], normal: [-1, 0, 0], radius: 0.58 }],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['FOCUS', 'FINAL'],
      wires: [
        {
          buttonId: 'FOCUS',
          points: [
            [22, 1.04, 4.8],
            [31.94, 1.04, 4.8],
            [31.94, 1.04, 10.35],
            [31.94, 1.91, 10.35],
          ],
        },
        {
          buttonId: 'FINAL',
          points: [
            [31.93, 1.45, 11],
            [31.93, 1.91, 11],
          ],
        },
      ],
    },
  ],
  faithPlates: [
    {
      id: 'service-return',
      center: [20.5, 1, 16.6],
      normal: [0, 1, 0],
      size: [2, 0.18, 2],
      launchVelocity: [-4.8, 17, 0],
    },
  ],
  annotations: [],
}
