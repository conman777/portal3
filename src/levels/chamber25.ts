import { atrium, panel, slab, transversePane } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(8, 16, 1, 13, [], 40)
const crossings = [8, 16, 24, 32]
export const chamber25: Chamber = {
  ...shell,
  id: 'chamber25',
  number: '25',
  title: 'Common Ground',
  difficulty: 'singularity',
  brief: 'Keep both optical contacts live and reach the exit.',
  room: { min: [0, 0, 0], max: [40, 8, 16] },
  observationWall: 'observatory',
  probePosition: [21, 4, 8],
  spawn: { feet: [4, 1, 9], target: [12, 2, 5] },
  walls: [
    ...shell.walls,
    slab('service-deck', 0, 40, 0, 1, 0, 16),
    ...crossings.flatMap((x, i) => {
      const z = i % 2 ? 13 : 0
      return [
        slab('port-sill-' + x, x - 0.18, x + 0.18, 1, 1.92, z, z + 3),
        slab('port-header-' + x, x - 0.18, x + 0.18, 3.5, 8, z, z + 3),
      ]
    }),
    // A collimator around the inline crystal admits the longitudinal ray.
    slab('optics-cheek-north', 21, 24.2, 1, 1.78, 7.15, 7.82),
    slab('optics-cheek-south', 21, 24.2, 1, 1.78, 8.18, 8.85),
    slab('lock-left-pocket', 32, 34.2, 1, 8, 8, 8.4),
    slab('lock-right-pocket', 36.2, 40, 1, 8, 8, 8.4),
    slab('lock-header', 34.2, 36.2, 4, 8, 8, 8.4),
  ],
  glass: [
    slab('crystal-cover', 20.85, 21, 1, 8, 6.6, 9.4),
    transversePane('crystal-cover-north', 21, 23.91, 1, 8, 6.6, 6.72),
    transversePane('crystal-cover-south', 21, 23.91, 1, 8, 9.28, 9.4),
    ...crossings.flatMap((x, i) => [
      { ...slab('sight-' + x, x - 0.09, x + 0.09, 1.92, 3.5, i % 2 ? 13 : 0, i % 2 ? 16 : 3), passesPortalShots: true },
      slab('optical-glass-' + x, x - 0.09, x + 0.09, 1, 8, i % 2 ? 0 : 3, i % 2 ? 13 : 16),
    ]),
  ],
  panels: [
    panel('ENTRY', 'south', [4, 2.13, 16], [0, 0, -1], [-1, 0, 0]),
    panel('GALLERY', 'observatory', [12, 2.13, 0], [0, 0, 1], [1, 0, 0]),
    panel('FEED', 'south', [19.8, 2.13, 16], [0, 0, -1], [-1, 0, 0]),
    panel('RETURN', 'south', [28, 2.13, 16], [0, 0, -1], [-1, 0, 0]),
    panel('LOCK', 'observatory', [39, 2.13, 0], [0, 0, 1], [1, 0, 0]),
    panel('INSPECTION', 'left', [0, 2.13, 5], [1, 0, 0], [0, 0, -1]),
    panel('SERVICE', 'south', [12, 2.13, 16], [0, 0, -1], [-1, 0, 0]),
  ],
  lasers: [{ id: 'collimated-feed', origin: [0.14, 1.46, 8], direction: [1, 0, 0] }],
  relays: [{ id: 'INLINE', center: [22.5, 1, 8], radius: 0.16 }],
  receptacles: [{ id: 'RETURN-LIGHT', center: [28, 1.46, 0.12], normal: [0, 0, 1], radius: 0.56 }],
  cubes: [{ id: 'prism', kind: 'prism', spawn: [19.8, 1.45, 5], size: 0.85 }],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['INLINE', 'RETURN-LIGHT'],
      wires: [
        {
          buttonId: 'INLINE',
          points: [
            [22.5, 1.04, 8],
            [22.5, 1.04, 5],
            [38.65, 1.04, 5],
            [38.65, 1.04, 14.85],
            [39.94, 1.04, 14.85],
            [39.94, 2.3, 14.85],
          ],
        },
        {
          buttonId: 'RETURN-LIGHT',
          points: [
            [28, 1.46, 0.06],
            [28, 5.2, 0.06],
            [39.94, 5.2, 0.06],
            [39.94, 5.2, 15.47],
            [39.94, 2.3, 15.47],
          ],
        },
      ],
    },
    {
      id: 'contact-shutter',
      kind: 'shutter',
      center: [35.2, 1, 8.2],
      width: 2,
      height: 3,
      requiredButtons: ['INLINE'],
      wires: [
        {
          buttonId: 'INLINE',
          indicatorNormal: [0, 0, -1],
          points: [
            [22.5, 1.04, 5],
            [33.9, 1.04, 5],
            [33.9, 1.04, 7.95],
            [33.9, 2.3, 7.95],
          ],
        },
      ],
    },
  ],
  buttons: [],
  fizzlers: [slab('exit-isolation', 37.4, 37.55, 1, 8, 8.4, 16)],
  annotations: [],
}
