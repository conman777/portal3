import { atrium, panel, slab, transversePane } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(12, 18, 1, 13, [], 32)
// The tray ends just inside DEPOSIT (x 10..12): any prism resting on it sits on the button,
// and anything west of the lip falls through the return field instead of stranding on the tray.
const TRAY_WEST = 10.1
export const chamber22: Chamber = {
  ...shell,
  id: 'chamber22',
  number: '22',
  title: 'Escrow',
  difficulty: 'singularity',
  brief: 'One prism is on deposit. The vault requires its return.',
  room: { min: [0, 0, 0], max: [32, 12, 18] },
  observationWall: 'observatory',
  probePosition: [12, 5, 12],
  spawn: { feet: [7, 1, 12], target: [13, 6, 6] },
  walls: [
    ...shell.walls,
    slab('deck', 0, 32, 0, 1, 0, 18),
    slab('booth-deck', 10, 16, 4.6, 5, 4, 10),
    slab('booth-back', 11.95, 14.05, 5, 8, 4, 4.4),
    slab('escrow-tray', TRAY_WEST, 14, 6.65, 7, 0, 4),
    slab('tray-roof', TRAY_WEST, 14, 8.08, 8.4, 0, 4),
    slab('tube-back', 13.8, 14, 7, 8.08, 0, 4),
    slab('sight-sill', 15.6, 16.4, 1, 5.83, 4.5, 9.5),
    slab('sight-header', 15.6, 16.4, 7.05, 12, 4.5, 9.5),
    slab('north-pocket', 15.6, 16.4, 5.83, 7.05, 4.5, 6),
    slab('south-pocket', 15.6, 16.4, 5.83, 7.05, 8, 9.5),
  ],
  glass: [
    slab('north-vault-view', 15.9, 16.1, 1, 12, 0, 4.5),
    slab('south-vault-view', 15.9, 16.1, 1, 12, 9.5, 15),
    slab('return-parapet', 15.9, 16.1, 1, 7.6, 15, 18),
    { ...slab('sight-window', 16.22, 16.35, 5.83, 7.05, 6, 8), passesPortalShots: true },
    transversePane('inlet-baffle', 0, TRAY_WEST, 5.75, 12, 3.8, 4),
    transversePane('tray-view', TRAY_WEST, 14, 7, 8.08, 3.8, 4),
    // Skirts the open drop below the tray lip so booth sightlines cannot pass under it to INLET.
    slab('tray-skirt', TRAY_WEST, TRAY_WEST + 0.12, 5.75, 6.65, 0, 4),
  ],
  panels: [
    panel('ACCESS', 'left', [0, 2.13, 12], [1, 0, 0], [0, 0, -1]),
    panel('BOOTH', 'booth-back', [13, 6.13, 4.4], [0, 0, 1], [1, 0, 0]),
    panel('VAULT', 'east-north', [32, 6.13, 7], [-1, 0, 0], [0, 0, 1]),
    panel('INLET', 'left', [0, 8.13, 2], [1, 0, 0], [0, 0, -1]),
    panel('SERVICE', 'south', [5, 2.13, 18], [0, 0, -1], [-1, 0, 0]),
    panel('INSPECTION', 'sight-sill', [16.4, 2.13, 7], [1, 0, 0], [0, 0, -1]),
  ],
  cubes: [{ id: 'deposit', kind: 'prism', spawn: [11, 7.55, 2], size: 0.85 }],
  buttons: [
    { id: 'DEPOSIT', center: [11, 7, 2], radius: 1 },
    { id: 'RECEIPT', center: [26, 1, 13], radius: 1.2 },
  ],
  pedestals: [{ id: 'DISPATCH', center: [4, 1, 6] }],
  funnels: [
    {
      id: 'freight',
      origin: [13.78, 7.55, 2],
      direction: [-1, 0, 0],
      radius: 0.8,
      requiredButtons: ['DISPATCH'],
      wires: [
        {
          buttonId: 'DISPATCH',
          indicatorNormal: [0, 0, 1],
          points: [
            [4, 1.04, 6],
            [13.7, 1.04, 6],
            [13.7, 1.04, 0.06],
            [13.7, 6.6, 0.06],
            [13.7, 6.6, 4.05],
            [13.7, 7.54, 4.05],
          ],
        },
      ],
    },
  ],
  // Undelivered cargo drops into the return field when dispatch is switched off.
  // It spans the whole open drop from the INLET wall to the tray lip, so no landing spot is dead.
  fizzlers: [
    {
      id: 'return-field',
      center: [TRAY_WEST / 2, 3.875, 1.9],
      size: [0.15, TRAY_WEST, 3.8],
      rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2],
    },
    // A prism halted at the very lip can perch on the plate's rounded rim without pressing it.
    // This recall gate sits just clear of any prism resting flat on DEPOSIT and returns such perches.
    {
      ...slab('lip-field', TRAY_WEST - 0.38, TRAY_WEST - 0.26, 6.9, 8.08, 0.1, 3.8),
      disabledBy: ['DISPATCH'],
      wires: [
        {
          // Branches off the freight feed where it climbs the north wall.
          buttonId: 'DISPATCH',
          indicatorNormal: [0, 0, 1],
          points: [
            [13.7, 6.6, 0.06],
            [TRAY_WEST - 0.32, 6.6, 0.06],
            [TRAY_WEST - 0.32, 6.85, 0.06],
          ],
        },
      ],
    },
  ],
  doors: [
    {
      ...shell.doors[0],
      requiredButtons: ['RECEIPT'],
      wires: [
        {
          buttonId: 'RECEIPT',
          points: [
            [26, 1.04, 13],
            [26, 1.04, 15],
            [31.94, 1.04, 15],
            [31.94, 2.3, 15],
          ],
        },
      ],
    },
    {
      id: 'sight-shutter',
      kind: 'shutter',
      center: [16, 5.83, 7],
      rotation: shell.doors[0].rotation,
      width: 2,
      height: 1.22,
      requiredButtons: ['DEPOSIT'],
      wires: [
        {
          buttonId: 'DEPOSIT',
          indicatorNormal: [-1, 0, 0],
          points: [
            [11, 7.04, 2],
            [11, 7.04, 0.06],
            [15.85, 7.04, 0.06],
            [15.85, 7.04, 4.45],
            [15.55, 7.04, 4.45],
            [15.55, 7.04, 5.2],
            [15.55, 6.45, 5.2],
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
