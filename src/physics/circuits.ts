import type { FunnelEmitterSpec, BridgeEmitterSpec, DoorSpec } from '../levels/schema'

/** Invert the combined input, so a shutter with two series contacts acts as NAND. */
export function circuitPowered(circuit: DoorSpec | BridgeEmitterSpec | FunnelEmitterSpec, inputs: ReadonlyMap<string, boolean>) {
  const combine = 'orButtons' in circuit && circuit.orButtons ? 'some' : 'every'
  const powered = circuit.requiredButtons?.[combine]((id) => inputs.get(id)) ?? true
  return circuit.inverted ? !powered : powered
}
