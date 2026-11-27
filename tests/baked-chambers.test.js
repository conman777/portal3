import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { chambers } from '../src/levels/registry'

it.each(chambers)('$id ships matching RGB and directional lightmaps, pivot instances and local gun samples', level => {
  const asset = suffix => readFileSync(new URL('../public/assets/'+level.id+suffix, import.meta.url))
  for (const [kind,size] of [['light',2048],['dir',1024]]) {
    const ktx = asset('-'+kind+'.ktx2')
    expect(ktx.subarray(0,12).toString('hex')).toBe('ab4b5458203230bb0d0a1a0a')
    expect([ktx.readUInt32LE(20),ktx.readUInt32LE(24)]).toEqual([size,size])
    expect(ktx.readUInt32LE(40)).toBe(Math.log2(size)+1)
  }
  const hardware = JSON.parse(asset('-hardware.json').toString())
  const walls = new Set(level.walls.map(wall=>wall.id))
  expect(hardware.every(part => walls.has(part.group))).toBe(true)
  expect(hardware.some(part => part.shape === 'bolt')).toBe(true)
  const samples = JSON.parse(asset('-samples.json').toString())
  expect(samples.length).toBeGreaterThan(1)
  for (const sample of samples) {
    expect(sample).toHaveLength(6)
    expect(sample.every(Number.isFinite)).toBe(true)
    expect(sample.slice(0,3).every((n,i)=>n >= level.room.min[i] && n <= level.room.max[i])).toBe(true)
  }
})
