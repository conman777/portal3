import { atrium, panel, slab } from './atrium.ts'
import type { Chamber } from './schema'

const shell = atrium(11, 14, 0, 10.8, [], 24)
const incline = Math.atan2(4.97, 9)

// A portal fits at one registered height on each optical instrument.
const registeredPanel = (...args: Parameters<typeof panel>) => ({ ...panel(...args), halfHeight: 1.10 })

export const chamber06: Chamber = {
  ...shell, id: 'chamber06', number: '06', title: 'The Crossfire', difficulty: 'hard',
  brief: 'Both departments have requested exclusive use of this chamber.',
  room: { min: [0, 0, 0], max: [24, 11, 14] },
  observationWall: 'observatory',
  spawn: { feet: [7.9, 0, 2], target: [4, 3.2, 10] },
  walls: [
    ...shell.walls.filter(w => w.id !== 'floor' && w.id !== 'sill'),
    slab('west-floor', 0, 9.3, -2, 0, 0, 14),
    slab('east-floor', 15.3, 24, -2, 0, 0, 14),
    slab('crosswalk-floor', 9.3, 15.3, -.25, 0, 2.9, 5.1),
    { id: 'incline', center: [4.06, 2.485 - .10*Math.cos(incline), 4.9 + .10*Math.sin(incline)],
      size: [1.76, .2, Math.hypot(4.97, 9)], rotation: [-Math.sin(incline/2), 0, 0, Math.cos(incline/2)] },
    slab('landing-floor', 2.95, 5.15, 4.72, 4.97, 9.4, 10.4),
    slab('projector-base', .08, 3.12, 0, 1.47, 4.16, 4.59),
    slab('laser-hanger', 1.98, 2.18, 5.27, 11, 11.64, 11.96),
    slab('collector', 9, 9.3, 0, 8, 10, 14),
    slab('vault-side', 20.7, 21, 0, 4, 0, 3.3),
    slab('vault-roof', 20.7, 24, 3.2, 3.45, 0, 3.3),
  ],
  hazards: [{ min: [9.3, -2, 0], max: [15.3, -1.1, 14] }],
  glass: [],
  panels: [
    registeredPanel('P_BRIDGE_SRC', 'observatory', [1.59, 1.45, 0], [0,0,1], [1,0,0]),
    registeredPanel('P_HIGH_SHELF', 'left', [0, 4.91, 11.8], [1,0,0], [0,0,-1]),
    // The beam enters 0.51 m below center and exits at 1.13 - 0.51 = 0.62 m.
    registeredPanel('P_LASER_CATCH', 'collector', [9, 5.91, 11.8], [-1,0,0], [0,0,1]),
    registeredPanel('P_EAST_LASER', 'east-north', [24, 1.13, 6], [-1,0,0], [0,0,1]),
  ],
  bridges: [{ id: 'optical-shelf', origin: [1.59,1.45,4.15], direction: [0,0,-1], up: [0,1,0], width: 3.1, thickness: .12 }],
  lasers: [{ id: 'thermal', origin: [2.20,5.4,11.8], direction: [1,0,0] }],
  receptacles: [
    { id: 'R_FIZZ', center: [5.8,5.4,.16], normal: [0,0,1], radius: .52 },
    { id: 'R_EXIT', center: [18.5,.45,13.84], normal: [0,0,-1], radius: .42 },
  ],
  relays: [{ id: 'R_EAST', center: [18.5,0,9.7], radius: .32, height: .95 }],
  cubes: [
    { id: 'prism', kind: 'prism', spawn: [5.4,.44,2.6], size: .85 },
    { id: 'ballast', spawn: [22.6,2.5,1.45], dropper: [22.6,3.2,1.45], size: .85 },
  ],
  buttons: [{ id: 'B_WEST', center: [7,0,6.5], radius: .96 }],
  fizzlers: [{ id: 'grill', center: [12,4.7,7], size: [.12,12.6,14], disabledBy: ['R_FIZZ','B_WEST'],
    wires: [
      { buttonId: 'R_FIZZ', points: [[5.8,5.4,.07],[5.8,7.35,.07],[12,7.35,.07]] },
      { buttonId: 'B_WEST', points: [[7,.03,6.5],[8.7,.03,6.5],[8.7,.03,.07],[8.7,1.1,.07],[12,1.1,.07]] },
    ] }],
  doors: [
    { ...shell.doors[0], requiredButtons: ['R_EAST','R_EXIT'], wires: [
      { buttonId: 'R_EAST', points: [[18.5,.03,9.7],[18.5,.03,9.2],[23.94,.03,9.2],[23.94,.9,9.2]] },
      { buttonId: 'R_EXIT', points: [[18.5,.45,13.93],[23.94,.45,13.93],[23.94,.45,12.15]] },
    ] },
    // The ballast keeps the receiving aperture exposed during the final alignment.
    { id: 'receiver-cover', kind: 'shutter', center: [23.86,0,6], width: 1.95, height: 2.5,
      rotation: [0,-Math.SQRT1_2,0,Math.SQRT1_2], requiredButtons: ['B_WEST'],
      wires: [{ buttonId: 'B_WEST', points: [[7,.03,6.5],[7,.03,3.12],[23.88,.03,3.12],[23.88,.03,5.01]] }] },
    { id: 'vault', kind: 'shutter', center: [22.5,0,3.22], width: 3, height: 3.25, requiredButtons: ['R_FIZZ'],
      wires: [{ buttonId: 'R_FIZZ', points: [[12,7.35,.07],[22.5,7.35,.07],[22.5,3.48,.08],[22.5,3.48,3.22]] }] },
  ],
  annotations: [
    { label: 'Optical shelf', paths: [[[0,4.91,11.8],[5.8,4.91,11.8],[5.8,5.4,.16]]] },
    { label: 'Circuit handoff', paths: [[[22.5,0,4],[7,0,4],[7,0,6.5]]] },
    { label: 'Inline relay', paths: [[[24,.44,6],[18.5,.44,6],[18.5,.44,13.84]]] },
  ],
}
