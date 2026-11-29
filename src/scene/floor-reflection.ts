import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import type { Chamber } from '../levels/schema'
import { oblique } from '../portal/math'

/** One rough planar reflection for the deck beneath the player. Other levels of
 * the room and recursive cameras use the baked HDR environment. */
export function floorReflection(scene: T.Scene, level: Chamber) {
  const decks = level.walls.filter(w => w.id.includes('floor') && !w.rotation)
  const coolant = level.hazards?.filter(zone => !zone.playerOnly) ?? []
  const pier = decks.find(wall => wall.id === 'west-floor')
  const pierHeight = pier ? pier.center[1] + pier.size[1] / 2 : -Infinity
  const mirror = new T.PerspectiveCamera()
  const underwater = new T.PerspectiveCamera()
  underwater.userData.deckReflection = true
  mirror.userData.deckReflection = true
  mirror.layers.enable(1)
  const direction = new T.Vector3(), plane = new T.Plane()
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.UnsignedByteType, generateMipmaps: false,
  })
  target.texture.name = 'Deck reflection'
  const scratch = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  scratch.texture.name = 'Deck blur'
  const waterTarget = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
  })
  waterTarget.texture.name = 'Water reflection'
  let refractDepth = new T.DepthTexture(1, 1, T.UnsignedIntType)
  refractDepth.format = T.DepthFormat
  let refractTarget = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
    depthTexture: refractDepth,
  })
  refractTarget.texture.name = 'Water refraction'

  // Seamless 256x256 RGBA16F wave slope + height + Jacobian caustic atlas updated at display rate (<0.05 ms).
  // RG = linear wave slope (dh/dx, dh/dz) (mipmaps cleanly with zero thin-line shredding), B = height, A = caustic.
  const waveTarget = new T.WebGLRenderTarget(256, 256, {
    type: T.HalfFloatType,
    format: T.RGBAFormat,
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
    depthBuffer: false,
  })
  waveTarget.texture.anisotropy = 8
  waveTarget.texture.name = 'Water wave atlas'
  const waveMat = new T.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFocus: { value: 0.48 } },
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform float uTime, uFocus; varying vec2 vUv;
      void main() {
        const float TILE = 3.0;
        const float TAU = 6.28318530718;
        vec2 p = vUv * TILE;
        vec2 grad = vec2(0.0);
        float h = 0.0, hxx = 0.0, hzz = 0.0, hxz = 0.0;
        // 20 integer wave vectors on a 3m tile -> wavelengths 0.14m..1.5m (seamless, gravity-capillary dispersion).
        vec2 modes[20];
        modes[0]  = vec2( 2.,  1.); modes[1]  = vec2(-1.,  2.); modes[2]  = vec2( 2., -2.); modes[3]  = vec2(-3.,  1.);
        modes[4]  = vec2( 1.,  3.); modes[5]  = vec2( 3.,  2.); modes[6]  = vec2(-2., -3.); modes[7]  = vec2( 4., -1.);
        modes[8]  = vec2(-1.,  4.); modes[9]  = vec2( 4.,  3.); modes[10] = vec2(-4., -2.); modes[11] = vec2( 2., -5.);
        modes[12] = vec2(-5.,  3.); modes[13] = vec2( 6.,  2.); modes[14] = vec2(-3., -6.); modes[15] = vec2( 7., -4.);
        modes[16] = vec2(-6.,  6.); modes[17] = vec2( 9.,  3.); modes[18] = vec2(-5., -9.); modes[19] = vec2(11., -6.);
        for (int i = 0; i < 20; i++) {
          vec2 k = modes[i] * (TAU / TILE);
          float kmag = length(k);
          // Deep/capillary dispersion omega = sqrt(g*k + (sigma/rho)*k^3)
          float omega = sqrt(9.81 * kmag + 0.000074 * kmag * kmag * kmag);
          // Lively ~0.075 RMS slope across macro swells + 8-30 cm capillary ripples for vivid refraction
          float a = 0.0195 / pow(kmag, 1.42);
          float phi = float(i) * 2.3999632;
          float ph = dot(k, p) - omega * uTime * 0.58 + phi;
          float s = sin(ph);
          float c = cos(ph);
          h += a * s;
          grad += a * k * c;
          // Only macro-to-medium waves (i < 12) form floor caustics; fine capillary ripples shimmer
          // the surface normal without creating aliased foldover contour rings.
          if (i < 12) {
            float d2 = -a * s;
            hxx += d2 * k.x * k.x;
            hzz += d2 * k.y * k.y;
            hxz += d2 * k.x * k.y;
          }
        }
        // Smooth, foldover-free Laplacian caustic convergence (luminous web, zero det=0 contour loops)
        float conv = clamp(-(hxx + hzz) * uFocus * 0.26, -1.4, 1.8);
        float ridge = smoothstep(0.05, 1.35, conv);
        float caustic = clamp(0.62 + 0.42 * exp(conv * 0.65) + 0.85 * ridge * ridge, 0.48, 2.85);
        gl_FragColor = vec4(grad, h, caustic);
      }`,
  })
  const waveQuad = new FullScreenQuad(waveMat)

  const waterSurfaces: {
    mesh: T.Mesh
    y: number
    uniforms: {
      uWaterReflect: { value: T.Texture | null }
      uWaterMatrix: { value: T.Matrix4 }
      uHasReflect: { value: number }
      uWaterRefract: { value: T.Texture | null }
      uWaterDepthTex: { value: T.DepthTexture | null }
      uRefractMatrix: { value: T.Matrix4 }
      uHasRefract: { value: number }
      uInvViewProj: { value: T.Matrix4 }
      uWaveAtlas: { value: T.Texture | null }
    }
  }[] = []
  const airborneBeams: T.Object3D[] = []
  const glassPanes: T.Object3D[] = []
  const waterBounds = new T.Box3()
  const frustum = new T.Frustum()
  const frustumProj = new T.Matrix4()
  const blur = new T.ShaderMaterial({
    uniforms: { source: { value: target.texture }, stepUV: { value: new T.Vector2() } },
    depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 v; void main(){v=uv; gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `uniform sampler2D source; uniform vec2 stepUV; varying vec2 v;
      void main(){
        gl_FragColor = texture2D(source,v)*.375
          + (texture2D(source,v-stepUV)+texture2D(source,v+stepUV))*.25
          + (texture2D(source,v-2.*stepUV)+texture2D(source,v+2.*stepUV))*.0625;
      }`,
  })
  const quad = new FullScreenQuad(blur)
  const uniforms = {
    polishedView: { value: null as T.Texture | null },
    polishedMatrix: { value: new T.Matrix4() },
    deckHeight: { value: -1000 },
  }
  // The blurred view only needs the baked irradiance and albedo of static surfaces.
  // Keep the actual animated materials for portals, lasers, bridges and props.
  const baked = new Map<T.MeshStandardMaterial, T.MeshBasicMaterial>()
  const shell: { mesh: T.Mesh; original: T.MeshStandardMaterial; reflection: T.MeshBasicMaterial }[] = []
  const polished = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>()
  const tiles: { mesh: T.Mesh; original: T.MeshStandardMaterial; polished: T.MeshStandardMaterial }[] = []
  function polishedFloor(original: T.MeshStandardMaterial) {
    const mat = original.clone()
    mat.onBeforeCompile = (shader, renderer) => {
      original.onBeforeCompile(shader,renderer)
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
        uniform mat4 polishedMatrix;
        varying vec4 reflectedClip;
        varying float floorY, floorUp;`).replace('#include <project_vertex>', `#include <project_vertex>
        vec4 floorWorld = modelMatrix * vec4(transformed, 1.);
        reflectedClip = polishedMatrix * floorWorld;
        floorY = floorWorld.y;
        vec3 worldNormal = transformedNormal * mat3(viewMatrix);
        floorUp = worldNormal.y / max(length(worldNormal), 1e-4);`)
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D polishedView;
        uniform float deckHeight;
        varying vec4 reflectedClip;
        varying float floorY, floorUp;`).replace('#include <opaque_fragment>', `
        if (floorUp > .98 && abs(floorY - deckHeight) < .012 && reflectedClip.w > .001) {
          vec2 uv = reflectedClip.xy / max(reflectedClip.w, 1e-4) * .5 + .5;
          float grazing = pow(max(0., 1. - saturate(dot(normal, vViewPosition/max(length(vViewPosition),1e-4)))), 3.);
          float gloss = (1.-smoothstep(.38,.90,roughnessFactor))*(.048+.074*grazing);
          vec3 reflection = texture2D(polishedView, clamp(uv,0.,1.)).rgb;
          vec2 edge = min(uv,1.-uv);
          outgoingLight = mix(outgoingLight, reflection, gloss*smoothstep(0.,.025,min(edge.x,edge.y)));
        }
        #include <opaque_fragment>`)
    }
    return mat
  }
  scene.traverse(node => {
    if (!(node instanceof T.Mesh)) return
    if (node.userData.waterSurface) {
      waterSurfaces.push({ mesh: node, ...node.userData.waterSurface })
      waterBounds.expandByObject(node)
      return
    }
    if (node.userData.spaceGlass) return
    if (node.userData.glassPane) glassPanes.push(node)
    if (node.userData.excludeWaterRefraction || node.renderOrder >= 2) {
      airborneBeams.push(node)
    }
    const original = node.material
    if (!(original instanceof T.MeshStandardMaterial)) return
    if (original.lightMap) {
      let reflection = baked.get(original)
      if (!reflection) {
        reflection = new T.MeshBasicMaterial({
          map: original.map, color: original.color, lightMap: original.lightMap,
          lightMapIntensity: original.lightMapIntensity, side: original.side,
        })
        baked.set(original, reflection)
      }
      shell.push({ mesh: node, original, reflection })
    }
    if (!original.name.startsWith('Terrazzo')) return
    let mat = polished.get(original)
    if (!mat) {
      mat = polishedFloor(original)
      polished.set(original, mat)
    }
    tiles.push({ mesh: node, original, polished: mat })
  })
  function show(top: number) {
    uniforms.polishedView.value = target.texture
    uniforms.deckHeight.value = top
    for (const tile of tiles) tile.mesh.material = tile.polished
  }

  let lastUpdate = -Infinity, lastWaterUpdate = -Infinity, lastTop = NaN, waterFrame = 0, waterInitialized = false
  let waterDeferred = false, lastFrame = -Infinity
  const lastEyePos = new T.Vector3(Infinity, 0, 0)
  const lastEyeQuat = new T.Quaternion()
  const vpMatrix = new T.Matrix4()
  return {
    warm(renderer: T.WebGLRenderer, eye: T.Camera) {
      const previous = renderer.getRenderTarget()
      try {
        if (waterSurfaces.length) {
          renderer.setRenderTarget(waveTarget)
          waveQuad.render(renderer)
          for (const ws of waterSurfaces) ws.uniforms.uWaveAtlas.value = waveTarget.texture
        }
        renderer.setRenderTarget(target)
        for (const part of shell) part.mesh.material = part.reflection
        renderer.compile(scene,mirror)
        for (const part of shell) part.mesh.material = part.original
        renderer.setRenderTarget(previous)
        show(0)
        renderer.compile(scene,eye)
      } finally {
        for (const part of shell) part.mesh.material = part.original
        for (const tile of tiles) tile.mesh.material = tile.original
        renderer.setRenderTarget(previous)
      }
    },
    resize(w: number, h: number) {
      lastUpdate = lastWaterUpdate = -Infinity
      waterInitialized = false
      const scale = Math.min(.38, 512/w, 320/h)
      target.setSize(Math.max(1, Math.round(w*scale)), Math.max(1, Math.round(h*scale)))
      scratch.setSize(target.width, target.height)
      const wScale = Math.min(.50, 960/w, 600/h)
      const rw = Math.max(1, Math.round(w*wScale)), rh = Math.max(1, Math.round(h*wScale))
      waterTarget.setSize(rw, rh)
      // Three.js r181 does not resize an attached DepthTexture via setSize(); recreate cleanly to match.
      if (refractTarget.width !== rw || refractTarget.height !== rh) {
        refractTarget.dispose()
        refractDepth.dispose()
        refractDepth = new T.DepthTexture(rw, rh, T.UnsignedIntType)
        refractDepth.format = T.DepthFormat
        refractTarget = new T.WebGLRenderTarget(rw, rh, {
          type: T.HalfFloatType,
          generateMipmaps: true,
          minFilter: T.LinearMipmapLinearFilter,
          magFilter: T.LinearFilter,
          depthTexture: refractDepth,
        })
        refractTarget.texture.name = 'Water refraction'
      }
    },
    render(renderer: T.WebGLRenderer, eye: T.PerspectiveCamera, now: number, hz: number, sceneDirty = true) {
      eye.updateMatrixWorld()
      const { x, y, z } = eye.position
      const waterY = waterSurfaces.length ? waterSurfaces[0].y : -Infinity
      let hasWater = waterSurfaces.length > 0 && y > waterY + 0.05
      if (hasWater && waterInitialized && !waterBounds.isEmpty()) {
        frustumProj.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
        frustum.setFromProjectionMatrix(frustumProj)
        if (!frustum.intersectsBox(waterBounds)) hasWater = false
      }
      // Always update the 256x256 wave + caustic atlas at full display rate (<0.05 ms),
      // even when the camera is stationary, so ripples and projected caustics stay fluid at 240 Hz.
      if (hasWater) {
        const prev = renderer.getRenderTarget()
        waveMat.uniforms.uTime.value = now * 0.001
        renderer.setRenderTarget(waveTarget)
        waveQuad.render(renderer)
        renderer.setRenderTarget(prev)
        for (const ws of waterSurfaces) ws.uniforms.uWaveAtlas.value = waveTarget.texture
      }
      let top = -Infinity
      for (const wall of decks) {
        const [cx, cy, cz] = wall.center, [w, h, d] = wall.size
        if (Math.abs(x-cx) <= w/2 && Math.abs(z-cz) <= d/2 && cy+h/2 < y)
          top = Math.max(top, cy+h/2)
      }
      // While crossing the bridge, keep reflecting the piers visible on either side.
      // The structural slab beneath the coolant has no exposed polished surface.
      if (coolant.some(({ min, max }) =>
        x > min[0] && x < max[0] && z > min[2] && z < max[2] && top <= max[1]))
        top = y > pierHeight ? pierHeight : -Infinity
      const hasDeck = Number.isFinite(top)
      if (!hasDeck && !hasWater) return
      const camStill =
        eye.position.distanceToSquared(lastEyePos) < 1e-6 &&
        Math.abs(eye.quaternion.dot(lastEyeQuat)) > 0.999998
      const minInterval = !sceneDirty && camStill ? 250 : 1000 / hz - 0.5
      // Each mirror keeps its own mirrorHz clock. (Dry rooms used to key off waterInitialized,
      // which never flips there, and re-rendered the blurred deck mirror every frame.)
      const deckDue = hasDeck && (top !== lastTop || now - lastUpdate >= minInterval)
      // At high frame rates, defer a due water reflection by one frame when the deck mirror
      // refreshes so the two scene renders don't stack into one long frame. Never twice in a row,
      // and not when frames are already slower than half the interval (both stay every frame).
      const frameGap = now - lastFrame
      lastFrame = now
      const waterWaiting = hasWater && now - lastWaterUpdate >= minInterval
      const stagger = deckDue && !waterDeferred && frameGap < minInterval / 2
      const waterDue = hasWater && (!waterInitialized || (waterWaiting && !stagger))
      waterDeferred = waterWaiting && !waterDue
      // Always refresh water refraction on moving frames in exact sync with eye to prevent swimming/lag
      const needRefractNow = hasWater && (!waterInitialized || !camStill || waterDue)
      if (!deckDue && !needRefractNow) {
        if (hasDeck) show(top)
        return
      }
      lastEyePos.copy(eye.position)
      lastEyeQuat.copy(eye.quaternion)
      if (deckDue) {
        lastTop = top
        lastUpdate = now
      }
      if (waterDue) lastWaterUpdate = now
      const previous = renderer.getRenderTarget()
      const { autoUpdate, needsUpdate } = renderer.shadowMap
      renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false
      const setupMirror = (planeY: number, clipOffset: number) => {
        mirror.position.set(x, 2 * planeY - y, z)
        eye.getWorldDirection(direction)
        direction.y *= -1
        mirror.up.set(0, 1, 0).applyQuaternion(eye.quaternion)
        mirror.up.y *= -1
        mirror.lookAt(direction.add(mirror.position))
        mirror.updateMatrixWorld()
        mirror.projectionMatrix.copy(eye.projectionMatrix)
        mirror.projectionMatrixInverse.copy(eye.projectionMatrixInverse)
        plane.normal.set(0, 1, 0)
        plane.constant = -planeY - clipOffset
        return oblique(mirror, plane.applyMatrix4(mirror.matrixWorldInverse))
      }
      try {
        for (const part of shell) part.mesh.material = part.reflection
        if (deckDue && setupMirror(top, .014)) {
          const visibleGlass = glassPanes.filter(mesh => mesh.visible)
          for (const mesh of visibleGlass) mesh.visible = false
          try {
            uniforms.polishedMatrix.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
            renderer.setRenderTarget(target)
            renderer.render(scene, mirror)
          } finally {
            for (const mesh of visibleGlass) mesh.visible = true
          }
          blur.uniforms.source.value = target.texture
          blur.uniforms.stepUV.value.set(.94/target.width, 0)
          renderer.setRenderTarget(scratch)
          quad.render(renderer)
          blur.uniforms.source.value = scratch.texture
          blur.uniforms.stepUV.value.set(0, .94/target.height)
          renderer.setRenderTarget(target)
          quad.render(renderer)
        }
        if (hasWater) {
          const doReflect = waterDue
          const doRefract = needRefractNow
          for (const ws of waterSurfaces) ws.mesh.visible = false
          if (doReflect && setupMirror(waterY, .006)) {
            renderer.setRenderTarget(waterTarget)
            renderer.render(scene, mirror)
            for (const ws of waterSurfaces) {
              ws.uniforms.uWaterReflect.value = waterTarget.texture
              ws.uniforms.uWaterMatrix.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
              ws.uniforms.uHasReflect.value = 1
            }
          }
          if (doRefract) {
            // Clip dry geometry before rasterization, keeping both depth and color underwater.
            underwater.position.copy(eye.position)
            underwater.quaternion.copy(eye.quaternion)
            underwater.updateMatrixWorld()
            underwater.projectionMatrix.copy(eye.projectionMatrix)
            underwater.projectionMatrixInverse.copy(eye.projectionMatrixInverse)
            underwater.near = eye.near
            underwater.far = eye.far
            plane.setComponents(0, -1, 0, waterY)
            const canRefract = oblique(underwater, plane.applyMatrix4(underwater.matrixWorldInverse))
            if (canRefract) {
              const visible = airborneBeams.filter(mesh => mesh.visible)
              try {
                for (const mesh of visible) mesh.visible = false
                renderer.setRenderTarget(refractTarget)
                renderer.render(scene, underwater)
              } finally {
                for (const mesh of visible) mesh.visible = true
              }
              vpMatrix.multiplyMatrices(underwater.projectionMatrix, underwater.matrixWorldInverse)
              for (const ws of waterSurfaces) {
                ws.uniforms.uWaterRefract.value = refractTarget.texture
                ws.uniforms.uWaterDepthTex.value = refractDepth
                ws.uniforms.uRefractMatrix.value.copy(vpMatrix)
                ws.uniforms.uInvViewProj.value.copy(vpMatrix).invert()
                ws.uniforms.uHasRefract.value = 1
              }
            }
          }
          for (const ws of waterSurfaces) ws.mesh.visible = true
          waterInitialized = true
        }
      } finally {
        for (const ws of waterSurfaces) ws.mesh.visible = true
        for (const part of shell) part.mesh.material = part.original
        renderer.setRenderTarget(previous)
        renderer.shadowMap.autoUpdate = autoUpdate
        renderer.shadowMap.needsUpdate = needsUpdate
      }
      if (hasDeck) show(top)
    },
    hide() {
      for (const tile of tiles) tile.mesh.material = tile.original
    },
    dispose() {
      for (const mat of polished.values()) mat.dispose()
      for (const mat of baked.values()) mat.dispose()
      for (const ws of waterSurfaces) {
        ws.uniforms.uHasReflect.value = 0
        ws.uniforms.uHasRefract.value = 0
      }
      target.dispose()
      scratch.dispose()
      waterTarget.dispose()
      refractTarget.dispose()
      refractDepth.dispose()
      waveTarget.dispose()
      waveQuad.dispose()
      waveMat.dispose()
      quad.dispose()
      blur.dispose()
    },
  }
}
