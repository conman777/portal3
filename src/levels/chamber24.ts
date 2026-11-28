import { atrium, panel, slab, transversePane } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(11, 20, 1, 13, [], 34)
export const chamber24: Chamber = {
  ...shell,
  id: 'chamber24',
  number: '24',
  title: 'Dead Letter',
  difficulty: 'singularity',
  brief: 'Restore freight service and certify the delivery at the eastern lock.',
  room: { min: [0, 0, 0], max: [34, 11, 20] },
  observationWall: 'observatory',
  probePosition: [15, 5, 8],
  spawn: { feet: [8, 1, 8], target: [19, 1.6, 3] },
  walls: [
    ...shell.walls,
    slab('deck', 0, 34, 0, 1, 0, 20),
    slab('mail-slot-roof', 4, 17.2, 2.08, 2.5, 1, 5),
    // The tractor head has a bottom discharge. Its hood isolates the raised
    // transport line from the sorting optics even with cargo suspended in it.
    slab('tractor-stop', 4.3, 4.55, 3.6, 7.45, 7.8, 10.2),
    slab('tractor-tray', 0, 2.4, 4.65, 4.9, 7.8, 10.2),
    slab('tractor-cheek', 0, 4.3, 4.9, 6.01, 7.68, 7.8),
    slab('receiving-baffle', 0, 4.05, 1, 1.94, 5, 5.18),
    slab('mail-slot-back', 4, 25, 1, 2.08, 1, 1.18),
    slab('mail-slot-end', 24.8, 25, 1, 2.08, 1, 5),
    slab('mail-slot-side', 4, 17.2, 1, 2.08, 4.82, 5),
    slab('north-pocket', 16.6, 17.4, 1, 4.5, 8, 10.5),
    slab('south-pocket', 16.6, 17.4, 1, 4.5, 13.5, 16),
    slab('header', 16.6, 17.4, 4.5, 11, 8, 16),
    slab('west-lamp-back', 3, 7, 1, 3.6, 16.7, 17),
    slab('west-lamp-left', 3, 3.2, 1, 3.6, 17, 20),
    slab('west-lamp-roof', 3, 7, 3.6, 4, 16.7, 20),
    slab('east-lamp-left', 22, 22.2, 1, 4, 17, 20),
    slab('east-lamp-right', 25.8, 26, 1, 4, 17, 20),
    slab('east-lamp-roof', 22, 26, 4, 4.3, 17, 20),
  ],
  glass: [
    transversePane('letter-window', 17.2, 25, 1, 2.08, 4.82, 5),
    {
      ...slab('letter-skylight', 17.2, 25, 2.08, 2.22, 1, 5),
      rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2],
      size: [0.14, 7.8, 4],
    },
    slab('partition-north', 16.9, 17.1, 2.08, 11, 0, 8),
    slab('slot-jamb', 16.9, 17.1, 1, 2.08, 0, 1.18),
    slab('slot-post', 16.9, 17.1, 1, 2.08, 4.82, 8),
    slab('partition-south', 16.9, 17.1, 1, 11, 16, 20),
    { ...slab('west-lamp-port', 6.88, 7, 1, 3.6, 17, 20), passesPortalShots: true },
    { ...transversePane('east-lamp-port', 22.2, 25.8, 1, 4, 17, 17.12), passesPortalShots: true },
  ],
  panels: [
    panel('TRACTOR', 'left', [0, 6.13, 9], [1, 0, 0], [0, 0, -1]),
    panel('SLOT', 'left', [0, 2.13, 3], [1, 0, 0], [0, 0, -1]),
    panel('SORT', 'south', [5, 2.13, 20], [0, 0, -1], [-1, 0, 0]),
    panel('DESK', 'left', [0, 2.13, 12], [1, 0, 0], [0, 0, -1]),
    panel('WEIGH', 'south', [24, 2.13, 20], [0, 0, -1], [-1, 0, 0]),
    panel('STAMP', 'observatory', [29, 2.13, 0], [0, 0, 1], [1, 0, 0]),
    panel('INSPECTION', 'south', [14, 2.13, 20], [0, 0, -1], [-1, 0, 0]),
    panel('UNCLAIMED', 'east-north', [34, 2.13, 7], [-1, 0, 0], [0, 0, 1]),
  ],
  cubes: [{ id: 'letter', kind: 'prism', spawn: [22, 1.46, 3], size: 0.85 }],
  pedestals: [{ id: 'RECALL', center: [6, 1, 7] }],
  funnels: [
    {
      id: 'return-post',
      origin: [3.7, 5.55, 9],
      direction: [-1, 0, 0],
      radius: 0.83,
      requiredButtons: ['RECALL'],
      reversedBy: ['RECALL'],
      wires: [
        {
          buttonId: 'RECALL',
          indicatorNormal: [1, 0, 0],
          points: [
            [6, 1.04, 7],
            [0.07, 1.04, 7],
            [0.07, 5.55, 7],
            [0.07, 5.55, 7.8],
          ],
        },
      ],
    },
  ],
  lasers: [
    { id: 'sorting-lamp', origin: [5, 1.5, 17.3], direction: [0, 0, 1] },
    { id: 'stamp-lamp', origin: [24, 2.81, 17.4], direction: [0, 0, 1] },
  ],
  relays: [{ id: 'MANIFEST', center: [10, 1, 8], radius: 0.45, height: 0.85, latched: true }],
  buttons: [{ id: 'DELIVERY', center: [30, 1, 12.7], radius: 1.2 }],
  receptacles: [{ id: 'STAMPED', center: [29, 2.81, 19.86], normal: [0, 0, -1], radius: 0.4 }],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['MANIFEST', 'DELIVERY', 'STAMPED'],
      wires: [
        {
          buttonId: 'MANIFEST',
          points: [
            [10, 1.04, 8],
            [10, 1.04, 11.2],
            [19, 1.04, 11.2],
            [19, 1.04, 16.65],
            [33.94, 1.04, 16.65],
            [33.94, 2.3, 16.65],
          ],
        },
        {
          buttonId: 'DELIVERY',
          points: [
            [30, 1.04, 12.7],
            [30, 1.04, 15.1],
            [33.94, 1.04, 15.1],
            [33.94, 2.3, 15.1],
          ],
        },
        {
          buttonId: 'STAMPED',
          points: [
            [29, 2.81, 19.94],
            [33.94, 2.81, 19.94],
            [33.94, 2.81, 15.85],
            [33.94, 2.3, 15.85],
          ],
        },
      ],
    },
    {
      id: 'freight',
      kind: 'shutter',
      center: [17, 1, 12],
      rotation: shell.doors[0].rotation,
      width: 3,
      height: 3.5,
      requiredButtons: ['MANIFEST'],
      wires: [
        {
          buttonId: 'MANIFEST',
          indicatorNormal: [-1, 0, 0],
          points: [
            [10, 1.04, 8],
            [16.54, 1.04, 10],
            [16.54, 2.3, 10],
          ],
        },
      ],
    },
  ],
  fizzlers: [],
  annotations: [],
}
