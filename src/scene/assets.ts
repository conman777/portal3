import * as T from 'three'
import { getActiveQualityTier, QUALITY_CONFIGS } from './quality'
import type { Chamber } from '../levels/schema'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import { finishShell, loadSurfaces, applyBakedDirection } from './materials'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

type Hardware = { group: string, position: number[], size: number[], tilt: number, shape: 'box' | 'bolt' }
let compressed: KTX2Loader | undefined
export async function loadAssets(level: Chamber, renderer: T.WebGLRenderer) {
  compressed ??= new KTX2Loader().setTranscoderPath(import.meta.env.BASE_URL + 'basis/').detectSupport(renderer)
  const raster = new T.TextureLoader()
  const texture = (stem: string) =>
    compressed!.loadAsync(stem + '.ktx2').catch(() => raster.loadAsync(stem + '.webp'))
  const id = level.id
  const base = import.meta.env.BASE_URL + 'assets/'
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(compressed)
  const model = async (name: string) => (await loader.loadAsync(base + name + '.glb')).scene
  const loadDirection = async () => {
    const atlas = await compressed!.loadAsync(base + id + '-dir.ktx2')
    atlas.flipY = false
    atlas.colorSpace = T.NoColorSpace
    return atlas
  }
  const [shell, cube, button, gun, avatar, irradiance, prism, plate, probe, camera, dropper, laser, socket, bridge, pylon, relay, pedestal, funnel, initialDirection, samples, hardware] = await Promise.all([
    model(id),
    model('cube'),
    model('button'),
    model('portal-gun'),
    model('avatar'),
    compressed.loadAsync(base + id + '-light.ktx2'),
    level.cubes.some(c => c.kind === 'prism') ? model('prism-cube') : null,
    level.faithPlates?.length ? model('faith-plate') : null,
    new HDRLoader().loadAsync(base + id + '-env.hdr').catch(() => null),
    model('cctv'),
    level.cubes.some(c => c.dropper) ? model('dropper') : null,
    level.lasers?.length ? model('laser-emitter') : null,
    level.receptacles?.length ? model('laser-socket') : null,
    level.bridges?.length ? model('bridge-emitter') : null,
    level.fizzlers.length ? model('fizzler-pylon') : null,
    level.relays?.length ? model('laser-relay') : null,
    level.pedestals?.length ? model('pedestal') : null,
    level.funnels?.length ? model('funnel-emitter') : null,
    QUALITY_CONFIGS[getActiveQualityTier()].directional ? loadDirection() : null,
    fetch(base + id + '-samples.json').then(r => r.json() as Promise<number[][]>),
    fetch(base + id + '-hardware.json').then(r => r.json() as Promise<Hardware[]>),
    loadSurfaces(base, texture),
  ])
  const directionMap: {value: T.Texture | null} = {value: initialDirection}
  const directional = {value: !!initialDirection}
  let direction = initialDirection, wanted = false, disposed = false
  let loading: Promise<void> | undefined
  function setDirectional(active: boolean) {
    wanted = active
    directionMap.value = wanted ? direction : null
    directional.value = !!directionMap.value
    if (wanted && !direction && !loading) {
      loading = loadDirection().then(atlas => {
        if (disposed) { atlas.dispose(); return }
        direction = atlas
        setDirectional(wanted)
      }).catch(() => { loading = undefined })
    }
  }
  function disposeDirection() {
    disposed = true
    direction?.dispose()
  }
  irradiance.channel = 1
  irradiance.flipY = false
  irradiance.colorSpace = T.SRGBColorSpace
  irradiance.anisotropy = 8
  for (const root of [shell, cube, button, prism, plate, camera, dropper, laser, socket, bridge, pylon, relay, pedestal, funnel])
    root?.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      node.receiveShadow = true
      node.castShadow = !node.material.transparent
      if (root === shell) {
        const mat = node.material as T.MeshStandardMaterial
        if (node.name === 'ceiling') node.castShadow = false
        finishShell(mat)
        const isGlassOrEmissive =
          mat.transparent ||
          (mat.emissiveIntensity > 0 && mat.emissive.r + mat.emissive.g + mat.emissive.b > 0.01)
        if (!isGlassOrEmissive) {
          applyBakedDirection(mat, directionMap, directional, level.room)
          mat.lightMap = irradiance
          // Undo the bake's two stops of headroom and Lambert's 1/pi factor.
          mat.lightMapIntensity = 4 * Math.PI * 0.36
        }
      }
    })
  return { setDirectional, disposeDirection, directionMap, hardware, samples, shell, cube, prism, button, gun, avatar, plate, probe, camera, dropper, laser, socket, bridge, pylon, relay, pedestal, funnel }
}
export type Assets = Awaited<ReturnType<typeof loadAssets>>
