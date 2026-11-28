import { atrium, panel, slab, transversePane } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(13, 22, 5, 17, [], 36)
export const chamber28: Chamber = {
  ...shell,
  id: 'chamber28',
  number: '28',
  title: 'Reciprocity',
  difficulty: 'singularity',
  brief: 'Return the exchange weight and energize the station lock.',
  room: { min: [0, 0, 0], max: [36, 13, 22] },
  observationWall: 'observatory',
  probePosition: [26, 7, 11],
  spawn: { feet: [5, 5, 13], target: [29, 6.4, 6] },
  walls: [
    ...shell.walls,
    slab('near-deck', 0, 8, 4.6, 5, 8, 17),
    slab('head-suspension', 1.42, 1.8, 6.99, 13, 9.65, 10.35),
    slab('reader-post', 28.6, 29.4, 5, 6.52, 18.54, 18.96),
    slab('far-deck', 27, 36, 4.6, 5, 8, 22),
    // The stock ray strikes just below the shelf. The weight coasts over the
    // lip, leaves the tube and drops onto the separately switchable catch.
    slab('stock-stop', 24.45, 24.55, 5.7, 6.22, 3, 5),
    slab('catch-end', 21, 21.25, 2, 8.4, 2.4, 5.7),
    slab('catch-floor', 20, 26, 1.35, 1.7, 0, 1.85),
    slab('catch-back', 21.25, 24.5, 2, 5.6, 5.3, 5.5),
    slab('return-roof', 20.75, 25.25, 4.5, 4.72, 0, 1.85),
    slab('return-left', 20.75, 21, 1.7, 4.5, 0, 1.85),
    slab('return-right', 25, 25.25, 1.7, 4.5, 0, 1.85),
    slab('console-north', 27, 30.5, 5, 8.2, 14, 14.5),
    slab('console-south', 33.5, 36, 5, 8.2, 14, 14.5),
    slab('console-header', 27, 36, 8.2, 13, 14, 14.5),
  ],
  glass: [
    // The return slot admits the loose weight. The stock grille only admits
    // the ray, including when the operator reverses before cargo is parked.
    { ...transversePane('return-sill', 21, 25, 1.7, 2.21, 1.6, 1.85), passesPortalShots: true },
    { ...transversePane('return-lintel', 21, 25, 3.42, 4.5, 1.6, 1.85), passesPortalShots: true },
    { ...slab('stock-grille', 34, 34.22, 0, 5.98, 0, 7), passesPortalShots: true },
    { ...slab('stock-screen', 34, 34.22, 6.29, 13, 0, 7), passesPortalShots: true },
    {
      ...slab('stock-shelf', 24.5, 33, 6.24, 6.36, 2.8, 5.4),
      size: [0.12, 8.5, 2.6],
      rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2],
      passesPortalShots: true,
    },
    { ...transversePane('storefront', 0, 27, 0, 13, 6.85, 7), passesPortalShots: true },
    transversePane('far-storefront', 27, 36, 0, 13, 6.85, 7),
    slab('console-end', 26.8, 27, 0, 13, 14, 22),
  ],
  panels: [
    panel('INLET', 'east-north', [36, 6.13, 10], [-1, 0, 0], [0, 0, 1]),
    panel('STOCK', 'east-north', [36, 6.13, 4], [-1, 0, 0], [0, 0, 1]),
    panel('RETURN', 'observatory', [23, 2.83, 0], [0, 0, 1], [1, 0, 0]),
    panel('INSPECT', 'south', [29, 6.13, 22], [0, 0, -1], [-1, 0, 0]),
    panel('REFERENCE', 'south', [32, 6.13, 22], [0, 0, -1], [-1, 0, 0]),
    panel('CONTACT', 'south', [34.7, 6.13, 22], [0, 0, -1], [-1, 0, 0]),
    panel('WEIGH', 'console-south', [34.7, 6.13, 14], [0, 0, -1], [-1, 0, 0]),
    panel('SPARE', 'left', [0, 3.13, 4], [1, 0, 0], [0, 0, -1]),
  ],
  funnels: [
    {
      id: 'exchange',
      origin: [1.85, 6.13, 10],
      direction: [1, 0, 0],
      radius: 1.12,
      reversedBy: ['REVERSE'],
      wires: [
        {
          buttonId: 'REVERSE',
          points: [
            [30, 5.04, 12],
            [35.94, 5.04, 12],
            [35.94, 12.94, 12],
            [1.62, 12.94, 12],
            [1.62, 12.94, 10.4],
            [1.62, 7.02, 10.4],
          ],
        },
      ],
    },
  ],
  bridges: [
    {
      id: 'catch',
      origin: [21.26, 4.88, 4],
      direction: [1, 0, 0],
      up: [0, 1, 0],
      width: 2.5,
      thickness: 0.12,
      inverted: true,
      requiredButtons: ['RELEASE', 'REVERSE'],
      wires: [
        {
          buttonId: 'REVERSE',
          points: [
            [30, 5.04, 12],
            [35.94, 5.04, 12],
            [35.94, 5.04, 7.03],
            [35.94, 12.94, 7.03],
            [21.1, 12.94, 7.03],
            [21.1, 12.94, 4.1],
            [21.1, 8.42, 4.1],
            [21.28, 8.42, 4.1],
            [21.28, 4.9, 4.1],
          ],
        },
        {
          buttonId: 'RELEASE',
          points: [
            [34.4, 5.04, 12],
            [34.4, 5.04, 12.5],
            [35.94, 5.04, 12.5],
            [35.94, 5.32, 12.5],
            [35.94, 5.32, 7.35],
            [35.94, 12.94, 7.35],
            [20.8, 12.94, 7.35],
            [20.8, 12.94, 3.8],
            [21.1, 12.94, 3.8],
            [21.1, 8.42, 3.8],
            [21.28, 8.42, 3.8],
            [21.28, 4.9, 3.8],
          ],
        },
      ],
    },
  ],
  cubes: [{ id: 'exchange-weight', spawn: [31, 6.8, 4], size: 0.85 }],
  pedestals: [
    { id: 'REVERSE', center: [30, 5, 12] },
    { id: 'RELEASE', center: [34.4, 5, 12] },
  ],
  buttons: [{ id: 'RECEIVED', center: [1.1, 5, 10], radius: 1.03 }],
  lasers: [{ id: 'reader', origin: [29, 6.13, 19], direction: [0, 0, 1] }],
  relays: [{ id: 'REFERENCE', center: [32, 5, 17.5], radius: 0.42, height: 1.5, latched: true }],
  receptacles: [{ id: 'CONTACT', center: [34.7, 6.13, 14.55], normal: [0, 0, 1], radius: 0.45 }],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['RECEIVED', 'REFERENCE', 'CONTACT'],
      wires: [
        {
          buttonId: 'RECEIVED',
          points: [
            [1.1, 5.04, 10],
            [0.06, 5.04, 10],
            [0.06, 12.94, 10],
            [35.94, 12.94, 10],
            [35.94, 12.94, 20.35],
            [35.94, 6.4, 20.35],
          ],
        },
        {
          buttonId: 'REFERENCE',
          points: [
            [32, 5.04, 17.5],
            [32, 5.04, 18.95],
            [35.94, 5.04, 18.95],
            [35.94, 6.4, 18.95],
          ],
        },
        {
          buttonId: 'CONTACT',
          points: [
            [34.7, 6.13, 14.55],
            [34.7, 9.15, 14.55],
            [35.94, 9.15, 14.55],
            [35.94, 9.15, 19.65],
            [35.94, 6.4, 19.65],
          ],
        },
      ],
    },
    {
      id: 'customs',
      kind: 'shutter',
      center: [32, 5, 14.25],
      width: 3,
      height: 3.2,
      requiredButtons: ['RECEIVED'],
      wires: [
        {
          buttonId: 'RECEIVED',
          points: [
            [35.94, 9, 10],
            [35.94, 9, 13.94],
            [34.6, 9, 13.94],
            [34.6, 6.4, 13.94],
          ],
        },
      ],
    },
  ],
  hazards: [{ min: [0, 0, 0], max: [36, 0.6, 22] }],
  fizzlers: [],
  annotations: [],
}
