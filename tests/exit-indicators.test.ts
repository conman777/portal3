import { expect, it } from 'vitest'
import { chambers } from '../src/levels/registry'

it.each(chambers)('$id displays every exit circuit on a separate indicator', (level) => {
  const door = level.doors[0]
  const ends = door.wires.map((w) => w.points.at(-1)!)
  for (const id of door.requiredButtons)
    expect(door.wires.filter((w) => w.buttonId === id && w.points.length >= 2).length, id).toBeGreaterThan(0)
  const sizes = door.rotation ? [0.06, 0.28, 0.28] : [0.28, 0.28, 0.06]
  ends.forEach((end, i) => {
    for (const other of ends.slice(0, i))
      expect(end.some((coord, axis) => Math.abs(coord - other[axis]) >= sizes[axis])).toBe(true)
  })
})

it.each(chambers.filter((level) => ['chamber22', 'chamber31'].includes(level.id)))(
  '$id exposes every transport, shutter and field input on a routed indicator',
  (level) => {
    const devices = [...level.doors.slice(1), ...level.fizzlers, ...(level.bridges ?? []), ...(level.funnels ?? [])]
    for (const device of devices) {
      const inputs = [
        ...('requiredButtons' in device ? (device.requiredButtons ?? []) : []),
        ...('disabledBy' in device ? (device.disabledBy ?? []) : []),
        ...('reversedBy' in device ? (device.reversedBy ?? []) : []),
      ]
      for (const id of inputs) {
        const wire = device.wires?.find((w) => w.buttonId === id)
        expect(wire?.points.length, device.id + ' / ' + id).toBeGreaterThan(1)
        expect(wire?.indicatorNormal).toBeDefined()
      }
    }
  },
)
