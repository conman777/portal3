import { atrium, panel, slab, transversePane } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(13, 22, 5, 18, [], 32)
export const chamber27: Chamber = {
  ...shell,
  id: 'chamber27',
  number: '27',
  title: 'Blind Carbon',
  difficulty: 'singularity',
  brief: 'Deliver the carbon block and certify the eastern lock.',
  room: { min: [0, 0, 0], max: [32, 13, 22] },
  observationWall: 'observatory',
  probePosition: [22, 8, 15],
  spawn: { feet: [5, 6, 10], target: [32, 6.2, 7] },
  walls: [
    ...shell.walls,
    slab('dispatch', 0, 14, 0, 1, 0, 22),
    // The drop is out of sight of the address window. The launch pad takes a
    // stranded operator back up without recalling a delivered block.
    slab('window-balcony', 0, 8, 5.5, 6, 0, 22),
    slab('dispatch-roof', 8, 14, 4.65, 5, 0, 20),
    slab('shaft-back', 8, 14, 4.65, 13, 19.75, 20),
    slab('shaft-screen', 13.8, 14, 1, 13, 20, 22),
    slab('service-deck', 16, 32, 0, 5, 10, 22),
    slab('reader-post', 19.04, 19.45, 5, 6.5, 19.6, 20.4),
    slab('optics-wall', 16, 16.4, 5, 8.4, 12.45, 22),
    slab('landing-wall', 29.3, 32, 5, 8.5, 10, 10.25),
    slab('return-walk', 13.8, 16, 0.65, 1, 0, 3),
    slab('receipt-deck', 16, 32, 0, 1, 0, 10),
  ],
  glass: [
    slab('dispatch-glass', 13.8, 14, 0, 4.65, 3, 20),
    slab('return-transom', 13.8, 14, 3.2, 4.65, 0, 3),
    { ...slab('address-window', 13.8, 14, 5, 13, 0, 19.75), passesPortalShots: true },
    // Only this four-metre section passes a shot from the service deck into
    // receiving. The elevated freight outlet cannot see the optics in return.
    transversePane('receipt-west', 16, 17, 1, 13, 9.8, 10),
    { ...transversePane('receipt-view', 17, 21, 1, 13, 9.8, 10), passesPortalShots: true },
    transversePane('receipt-east', 21, 32, 1, 13, 9.8, 10),
  ],
  panels: [
    panel('HOME', 'east-north', [32, 6.13, 12], [-1, 0, 0], [0, 0, 1]),
    panel('FREIGHT', 'east-north', [32, 6.13, 5], [-1, 0, 0], [0, 0, 1]),
    panel('TRANSFER', 'left', [0, 2.13, 9], [1, 0, 0], [0, 0, -1]),
    panel('PROOF', 'left', [0, 2.13, 4], [1, 0, 0], [0, 0, -1]),
    panel('OVERFLOW', 'left', [0, 2.13, 16], [1, 0, 0], [0, 0, -1]),
    panel('LAMP', 'optics-wall', [16.4, 6.13, 20], [1, 0, 0], [0, 0, -1]),
    panel('CARBON', 'optics-wall', [16.4, 6.13, 13.45], [1, 0, 0], [0, 0, -1]),
    panel('ORIGINAL', 'optics-wall', [16.4, 6.13, 15.3], [1, 0, 0], [0, 0, -1]),
  ],
  // A second copy is retained by the relay. The original must stay illuminated.
  lasers: [{ id: 'copier', origin: [19, 6.13, 20], direction: [-1, 0, 0] }],
  relays: [{ id: 'COPY', center: [22, 5, 13.45], radius: 0.42, height: 1.5, latched: true }],
  receptacles: [{ id: 'ORIGINAL', center: [31.92, 6.13, 15.3], normal: [-1, 0, 0], radius: 0.42 }],
  cubes: [{ id: 'carbon', spawn: [3, 1.5, 9], size: 0.85 }],
  buttons: [{ id: 'DELIVERED', center: [30.65, 1, 5], radius: 1.25 }],
  faithPlates: [
    {
      id: 'return-lift',
      center: [10, 1, 21],
      normal: [0, 1, 0],
      size: [2.4, 0.18, 1.5],
      launchVelocity: [-3, 15, 0],
    },
  ],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['COPY', 'ORIGINAL', 'DELIVERED'],
      wires: [
        {
          buttonId: 'COPY',
          points: [
            [22, 5.04, 13.45],
            [22, 5.04, 19.85],
            [31.94, 5.04, 19.85],
            [31.94, 6.4, 19.85],
          ],
        },
        {
          buttonId: 'ORIGINAL',
          points: [
            [31.94, 6.13, 15.3],
            [31.94, 6.13, 14.55],
            [31.94, 9.6, 14.55],
            [31.94, 9.6, 20.55],
            [31.94, 6.4, 20.55],
          ],
        },
        {
          buttonId: 'DELIVERED',
          points: [
            [30.65, 1.04, 5],
            [30.65, 1.04, 3.45],
            [31.94, 1.04, 3.45],
            [31.94, 10.05, 3.45],
            [31.94, 10.05, 21.25],
            [31.94, 6.4, 21.25],
          ],
        },
      ],
    },
  ],
  fizzlers: [slab('freight-return', 13.84, 13.96, 1, 3.2, 0, 3)],
  annotations: [],
}
