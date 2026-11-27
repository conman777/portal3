import type { Chamber, Point, Solid } from './schema'

const room = { min: [0, 0, 0] as Point, max: [14, 6, 9] as Point }
const [w, h, d] = room.max
const door = { center: [5.2, 0, 0] as Point, width: 2.2, height: 2.8, alcoveDepth: 2.8 }
const west = door.center[0] - door.width / 2,
  east = west + door.width
const t = 0.24,
  a = door.alcoveDepth
function box(id: string, center: Point, size: Point): Solid {
  return { id, center, size }
}
export const chamber01: Chamber = {
  id: 'chamber01',
  number: '01',
  brief: 'Retrieve the weighted cube from the glass vault and use it to unlock the chamber exit.',
  title: 'The Glass Vault',
  room,

  walls: [
    box('floor', [w / 2, -t / 2, d / 2], [w + t, t, d + t]),
    box('ceiling', [w / 2, h + t / 2, d / 2], [w, t, d]),
    box('left', [-t / 2, h / 2, d / 2], [t, h, d]),
    box('right', [w + t / 2, h / 2, d / 2], [t, h, d]),
    box('south', [w / 2, h / 2, d + t / 2], [w, h, t]),
    box('north-west', [west / 2, h / 2, -t / 2], [west, h, t]),
    box('north-east', [(east + w) / 2, h / 2, -t / 2], [w - east, h, t]),
    box('lintel', [door.center[0], (h + door.height) / 2, -t / 2], [door.width, h - door.height, t]),
    box('alcove-floor', [door.center[0], -t / 2, -a / 2], [door.width + t, t, a]),
    box('alcove-roof', [door.center[0], door.height + t / 2, -a / 2], [door.width, t, a]),
    box('alcove-left', [west - t / 2, door.height / 2, -a / 2], [t, door.height, a]),
    box('alcove-right', [east + t / 2, door.height / 2, -a / 2], [t, door.height, a]),
    box('alcove-end', [door.center[0], door.height / 2, -a - t / 2], [door.width, door.height, t]),
  ],
  glass: [box('divider', [8.5, 1.3, d / 2], [0.14, 2.6, d])],
  panels: [
    {
      id: 'main',
      wall: 'left',
      origin: [0, 2.4, 4.5],
      normal: [1, 0, 0],
      up: [0, 1, 0],
      right: [0, 0, -1],
      halfWidth: 2.5,
      halfHeight: 2.4,
    },
    {
      id: 'vault',
      wall: 'right',
      origin: [w, 2.75, 4.5],
      normal: [-1, 0, 0],
      up: [0, 1, 0],
      right: [0, 0, 1],
      halfWidth: 3,
      halfHeight: 2.75,
    },
  ],
  spawn: { feet: [2.8, 0, 6], target: [10, 1.65, 2.3] },
  cubes: [{ id: 'weighted', spawn: [11.2, 0.45, 4.5], size: 0.85 }],
  buttons: [{ id: 'plate', center: [5.2, 0, 2.6], radius: 0.9 }],
  fizzlers: [],
  exitTrigger: { min: [west, 0, -a], max: [east, door.height, -1.55] },
  doors: [
    {
      ...door,
      id: 'exit',
      kind: 'chamberlock',
      requiredButtons: ['plate'],
      wires: [
        {
          buttonId: 'plate',
          points: [
            [5.2, 0.018, 2.6],
            [5.2, 0.018, 1.4],
            [6.68, 0.018, 1.4],
            [6.68, 0.018, 0.035],
            [6.68, 1.55, 0.035],
          ],
        },
      ],
    },
  ],
  annotations: [
    {
      label: 'Over-glass sightline',
      paths: [
        [
          [2.8, 1.7, 6],
          [14, 3.74, 4.5],
        ],
      ],
    },
    {
      label: 'Red 01 · Drop-in',
      paths: [
        [
          [14, 3.74, 4.5],
          [13.2, 3.74, 4.5],
          [13.2, 0.9, 4.5],
        ],
      ],
    },
    {
      label: 'Red 02 · Floor return',
      paths: [
        [
          [11.2, 1.1, 4.5],
          [14, 1.1, 4.5],
        ],
        [
          [0, 1.1, 4.5],
          [2.8, 1.1, 4.5],
          [5.2, 0.55, 2.6],
        ],
      ],
    },
  ],
}
