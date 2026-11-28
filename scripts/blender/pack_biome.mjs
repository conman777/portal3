import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { reorder, quantize, textureCompress } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'
import { copyFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const dir = process.argv[2] || '/tmp/biome-garden-ch04'
const name = process.argv[3] || 'biome-garden-ch04'

await MeshoptEncoder.ready
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder })

const inGlb = join(dir, `${name}.glb`)
const doc = await io.read(inGlb)
await doc.transform(
  reorder({ encoder: MeshoptEncoder }),
  quantize({ quantizePosition: 16, quantizeTexcoord: 14 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 92 }),
)
doc.createExtension(EXTMeshoptCompression).setRequired(true)

await mkdir('public/assets', { recursive: true })
const outGlb = join('public/assets', `${name}.glb`)
await io.write(outGlb, doc)

const inLight = join(dir, `${name}-light.png`)
const outLight = join('public/assets', `${name}-light.webp`)
await sharp(inLight).webp({ quality: 95 }).toFile(outLight)

console.log('Packed:', outGlb, 'and', outLight)
