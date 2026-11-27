import * as T from 'three'
import type { Chamber } from '../levels/schema'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { box, metal, print } from './materials'

/** The inclined panel obscures the dispenser from the west. Its service display
 * shows the actual spur, including the cube's current pose. */
export function dropperFeed(scene: T.Scene, level: Chamber) {
  if (!level.dropperFeed) return
  const panel = level.panels.find((p) => p.id === level.dropperFeed!.panel)!
  const cube = level.cubes.find((c) => c.id === level.dropperFeed!.cube)!
  const mount = new T.Group()
  // The console sits under the high lip of the ramp, bolted to the deck.
  const deck = level.walls.find(w => w.id === 'west-floor')!
  const floorY = deck.center[1] + deck.size[1] / 2
  mount.position.fromArray(panel.origin).addScaledVector(new T.Vector3(...panel.up), panel.halfHeight - .30)
  mount.position.y = floorY
  mount.rotation.y = Math.atan2(-panel.normal[0], -panel.normal[2])
  mount.translateZ(.32)
  mount.name = 'DispenserConsole'
  scene.add(mount)
  const alloy = metal(0xb7c1c0, .36, .23)
  const graphite = metal(0x242e34, .42)
  // Two uprights meet the underside at its high end. Their shoes sit fully
  // inside the ramp footprint, clear of the inclined registration surface.
  const ramp = level.walls.find(w => w.id === panel.wall)!
  const high = new T.Vector3(...panel.origin)
    .addScaledVector(new T.Vector3(...panel.up), panel.halfHeight - .14)
    .addScaledVector(new T.Vector3(...panel.normal), -ramp.size[1])
  for (const side of [-1, 1]) {
    const top = high.clone().addScaledVector(new T.Vector3(...panel.right), side * (panel.halfWidth - .17))
    const length = top.y - floorY
    box(scene, [.22, .07, .22], [top.x, floorY+.035, top.z], graphite)
    box(scene, [.11, length, .12], [top.x, floorY+length/2, top.z], alloy)
  }
  box(mount, [1.18, .09, .39], [0, .045, 0], graphite)
  box(mount, [.78, 1.28, .27], [0, .69, 0], alloy)
  const housing = new T.Mesh(new RoundedBoxGeometry(1.32, .95, .31, 3, .07), alloy)
  housing.position.y = 1.43
  housing.castShadow = true
  mount.add(housing)
  box(mount, [1.21, .725, .046], [0, 1.46, .157], graphite)
  const target = new T.WebGLRenderTarget(768, 432, {
    type: T.UnsignedByteType,
    colorSpace: T.SRGBColorSpace,
    generateMipmaps: false,
  })
  const screen = new T.Mesh(
    new T.PlaneGeometry(1.12, 0.63),
    new T.MeshBasicMaterial({ map: target.texture }),
  )
  screen.position.set(0, 1.46, .184)
  mount.add(screen)
  print(mount, 'DISPENSER   /   LIVE', [0, 1.035, .158], 0.96, 0.09, 0, '#d1ddd9')
  const camera = new T.PerspectiveCamera(40, 16 / 9, 0.05, 40)
  camera.position.fromArray(cube.spawn).add(new T.Vector3(-1.8, 3.4, -1.18))
  camera.lookAt(new T.Vector3(...cube.spawn).add(new T.Vector3(0, 0.32, 0)))
  const frustum = new T.Frustum()
  const projScreen = new T.Matrix4()
  const screenCenter = new T.Vector3()
  const screenForward = new T.Vector3()
  const toEye = new T.Vector3()
  const bounds = new T.Sphere(screenCenter, 0.9)
  let last = -Infinity
  return {
    update(renderer: T.WebGLRenderer, eye: T.Camera, time: number) {
      if (time - last < 100) return
      if (last !== -Infinity) {
        if (eye.position.distanceToSquared(mount.position) > 196) return
        screen.getWorldPosition(screenCenter)
        screen.getWorldDirection(screenForward)
        toEye.subVectors(eye.position, screenCenter)
        if (toEye.dot(screenForward) < -0.1) return
        projScreen.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
        frustum.setFromProjectionMatrix(projScreen)
        if (!frustum.intersectsSphere(bounds)) return
      }
      last = time
      const { autoUpdate, needsUpdate } = renderer.shadowMap
      renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false
      mount.visible = false
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      mount.visible = true
      renderer.shadowMap.autoUpdate = autoUpdate
      renderer.shadowMap.needsUpdate = needsUpdate
    },
    dispose() {
      target.dispose()
    },
  }
}
