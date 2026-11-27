import { execFileSync } from 'node:child_process'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRTextureBasisu } from '@gltf-transform/extensions'
import { reorder, quantize, textureCompress } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'
import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

function compressTexture(source, target, srgb, precise) {
  const transfer = srgb ? 'srgb' : 'linear'
  execFileSync(process.env.TOKTX || 'toktx', [
    '--t2', '--genmipmap', '--assign_oetf', transfer, '--assign_primaries', srgb ? 'bt709' : 'none',
    '--encode', precise ? 'uastc' : 'etc1s', ...(precise ? ['--uastc_quality', '2', '--zcmp', '9'] : ['--qlevel', '190']),
    target, source,
  ], {stdio: 'inherit'})
}

export async function pack(groups, directory, id) {
  await MeshoptEncoder.ready
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
  const shell = !groups.length || groups.includes('shell')
  const heroes = !groups.length || groups.includes('heroes')
  const names = shell ? [id] : []
  if (heroes) names.push('cube', 'prism-cube', 'button', 'portal-gun')
  if (heroes || groups.includes('faith-plate')) names.push('faith-plate')
  if (heroes || groups.includes('fixtures'))
    names.push('cctv', 'dropper', 'bridge-emitter', 'laser-emitter', 'laser-socket')
  if (heroes || groups.includes('fixtures') || groups.includes('fizzler-pylon')) names.push('fizzler-pylon')
  if (heroes || groups.includes('fixtures') || groups.includes('advanced')) names.push('laser-relay', 'pedestal')
  if (heroes || groups.includes('fixtures') || groups.includes('funnel-emitter')) names.push('funnel-emitter')
  if (!groups.length || groups.includes('avatar')) names.push('avatar')
  const files = names.map((name) => name + '.glb')
  for (const name of names) {
    const file = join(directory, name + '.glb')
    const doc = await io.read(file)
    await doc.transform(
      reorder({ encoder: MeshoptEncoder }),
      quantize({
        pattern: name === id ? /.*/ : /^(NORMAL|TEXCOORD)/,
        quantizePosition: 16,
        quantizeTexcoord: 14,
      }),
    )
    if (name === 'avatar') {
      for (const texture of doc.getRoot().listTextures()) {
        const stem = join(directory, texture.getName())
        await writeFile(stem + '.png', texture.getImage())
        compressTexture(stem + '.png', stem + '.ktx2', texture.getName() === 'SuitColor', false)
        texture.setImage(await readFile(stem + '.ktx2')).setMimeType('image/ktx2')
      }
      doc.createExtension(KHRTextureBasisu).setRequired(true)
    } else await doc.transform(
      textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 95 }),
    )
    doc.createExtension(EXTMeshoptCompression).setRequired(true)
    await io.write(file, doc)
  }
  if (!groups.length || groups.includes('probes')) files.push(id + '-env.hdr')
  if (!groups.length || groups.includes('materials')) {
    await mkdir('public/basis', { recursive: true })
    for (const file of ['basis_transcoder.js', 'basis_transcoder.wasm'])
      await copyFile(join('node_modules/three/examples/jsm/libs/basis', file), join('public/basis', file))
    const target = 'public/assets/materials'
    await mkdir(target, { recursive: true })
    for (const finish of ['dark', 'white', 'floor', 'steel'])
      for (const channel of ['albedo', 'roughness', 'normal']) {
        const name = finish + '-' + channel
        compressTexture(join(directory, name + '.png'), join(target, name + '.ktx2'), channel === 'albedo', channel === 'normal')
        await sharp(join(directory, name + '.png'))
          .webp({ lossless: channel === 'normal', quality: 96 })
          .toFile(join(target, name + '.webp'))
      }
  }
  if (shell) {
    for (const [source,target] of [['light','light'],['direction','dir']]) {
      compressTexture(join(directory, id+'-'+source+'.png'), join(directory, id+'-'+target+'.ktx2'), source === 'light', true)
      files.push(id+'-'+target+'.ktx2')
    }
    files.push(id + '-hardware.json', id + '-samples.json')
  }
  await mkdir('public/assets', { recursive: true })
  for (const file of files) await rename(join(directory, file), join('public/assets', file))
}
