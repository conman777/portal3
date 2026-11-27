import R from '@dimforge/rapier3d-compat'
import { ChamberPhysics } from '../src/physics/chamber'
import { chamber09 } from '../src/levels/chamber09'

import { it, expect, vi } from 'vitest'
import { parseHTML } from 'linkedom'
import { blueprint } from '../src/ui/blueprint'
import { chamber01 } from '../src/levels/chamber01'

it('hides the solution on opening and reveals it when the designer overlay is enabled', () => {
  const { document } = parseHTML('<html><body><section></section></body></html>')
  vi.stubGlobal('document', document)
  try {
    const host = document.querySelector('section')!
    blueprint(host, chamber01)
    const input = host.querySelector('input')!
    expect(input.hasAttribute('checked')).toBe(false)
    expect(host.classList.contains('hide-notes')).toBe(true)
    input.checked = true
    input.dispatchEvent(new document.defaultView!.Event('change'))
    expect(host.classList.contains('hide-notes')).toBe(false)
  } finally {
    vi.unstubAllGlobals()
  }
})

it('shows the inverter output separately from its input wire in both projections', async () => {
  await R.init()
  const sim = new ChamberPhysics(chamber09)
  const { document } = parseHTML('<html><body><section></section></body></html>')
  vi.stubGlobal('document', document)
  try {
    const host = document.querySelector('section')!
    const draw = blueprint(host, chamber09)
    draw(sim)
    expect(host.querySelectorAll('.socket.powered title')).toHaveLength(4)
    expect(host.querySelectorAll('.wire.active')).toHaveLength(0)
    sim.buttons.set('B_A', true)
    draw(sim)
    expect(host.querySelectorAll('.socket.powered title')).toHaveLength(0)
    expect(host.querySelectorAll('.wire.active')).toHaveLength(6)
  } finally {
    sim.world.free()
    vi.unstubAllGlobals()
  }
})
