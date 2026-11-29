import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { circuitPowered } from '../physics/circuits'
import type { Chamber } from '../levels/schema'
import type { ChamberPhysics } from '../physics/chamber'
import type { Assets } from './assets'
import { RX, RY, type Pair } from '../portal/math'

// Keep the visible field inside an off-centre portal opening while the physics
// field retains its surveyed radius. Only the final metre at each mouth tapers.
function mouthScale(point: T.Vector3, radius: number, gates: Pair) {
  for (const gate of [gates.blue, gates.red]) {
    if (!gate) continue
    const dx = point.x-gate.center.x, dy = point.y-gate.center.y, dz = point.z-gate.center.z
    const project = ([x,y,z]: number[]) => dx*x+dy*y+dz*z
    if (Math.abs(project(gate.panel.normal)) > .03) continue
    const offset = Math.hypot(project(gate.panel.right)/RX, project(gate.panel.up)/RY)
    if (offset < 1) return Math.min(1, RX*(1-offset)*.94/radius)
  }
  return 1
}

/** Adds static, shadowless meshes with one draw per shared material. The merged transparent
 * parts are additive with depthWrite off, so their internal draw order cannot change the image. */
function addMerged(scene: T.Object3D, parts: T.Mesh[]) {
  const byMaterial = new Map<T.Material, T.Mesh[]>()
  for (const part of parts) {
    const material = part.material as T.Material
    byMaterial.set(material, [...(byMaterial.get(material) ?? []), part])
  }
  const sources = new Set<T.BufferGeometry>(), kept = new Set<T.BufferGeometry>()
  for (const [material, list] of byMaterial) {
    const geometries = list.length > 1 ? list.map(mesh => {
      sources.add(mesh.geometry)
      mesh.updateMatrix()
      return mesh.geometry.clone().applyMatrix4(mesh.matrix)
    }) : []
    const merged = geometries.length ? mergeGeometries(geometries) : null
    geometries.forEach(g => g.dispose())
    if (merged) scene.add(new T.Mesh(merged, material))
    else for (const mesh of list) {
      kept.add(mesh.geometry)
      scene.add(mesh)
    }
  }
  for (const geometry of sources) if (!kept.has(geometry)) geometry.dispose()
}
export function transportFixtures(scene: T.Scene, level: Chamber, assets: Assets) {
  const coolant: { uniforms: { time: { value: number } }; basin?: T.ShaderMaterial }[] = []
  const basins = (level.hazards ?? []).filter(z => !z.playerOnly)
  // Hide flat structural sub-floor slab when elevated decks + water pits span the room (e.g. Ch 04)
  // so the deep concrete basin, drainage pipes, and underwater floodlights are exposed beneath waterY.
  if (basins.length) {
    const subFloor = level.walls.find(w => w.id === 'floor' && !w.rotation)
    if (subFloor) {
      const subTop = subFloor.center[1] + subFloor.size[1] / 2
      if (basins.every(z => subTop < z.max[1])) {
        const floorObj = scene.getObjectByName('floor')
        if (floorObj) floorObj.visible = false
      }
    }
  }
  for (const zone of basins) {
    const { min, max } = zone
    const spanX = max[0] - min[0]
    const spanZ = max[2] - min[2]
    const cx = (max[0] + min[0]) / 2
    const cz = (max[2] + min[2]) / 2
    const waterY = max[1]
    const floorY = Math.min(waterY - 1.85, min[1] + 0.04)
    // Static pit dressing, merged per material below (they were ~100 draws per pass in Ch 15).
    const pitParts: T.Mesh[] = []

    // Neutral lit concrete basin floor (2 triangles, obeys actual chamber lighting — caustics are
    // projected at display rate in the water surface shader across floor, pipes, saddles & walls).
    const basinTex = new T.CanvasTexture(
      (() => {
        const cv = document.createElement('canvas')
        cv.width = cv.height = 256
        const c = cv.getContext('2d')!
        c.fillStyle = '#4e5456'
        c.fillRect(0, 0, 256, 256)
        for (let i = 0; i < 600; i++) {
          const x = ((i * 73.13) % 1) * 256
          const y = ((i * 41.77) % 1) * 256
          c.fillStyle = i % 2 ? 'rgba(20,24,26,0.14)' : 'rgba(180,188,190,0.08)'
          c.fillRect(x, y, 2 + (i % 5), 2 + (i % 4))
        }
        c.strokeStyle = 'rgba(16,19,21,0.48)'
        c.lineWidth = 3
        c.strokeRect(1.5, 1.5, 253, 253)
        return cv
      })(),
    )
    basinTex.wrapS = basinTex.wrapT = T.RepeatWrapping
    basinTex.repeat.set(spanX / 1.5, spanZ / 1.5)
    basinTex.colorSpace = T.SRGBColorSpace
    const basinMat = new T.MeshStandardMaterial({
      map: basinTex,
      roughness: 0.78,
      metalness: 0.04,
    })
    const basin = new T.Mesh(new T.PlaneGeometry(spanX, spanZ), basinMat)
    basin.rotation.x = -Math.PI / 2
    basin.position.set(cx, floorY, cz)
    scene.add(basin)

    // Submerged painted industrial steel drainage manifolds on concrete saddles + contact AO.
    const pipeMat = new T.MeshStandardMaterial({ color: 0x33393b, roughness: 0.48, metalness: 0.08 })
    const collarMat = new T.MeshStandardMaterial({ color: 0x24292b, roughness: 0.42, metalness: 0.14 })
    const saddleMat = new T.MeshStandardMaterial({ color: 0x3f4446, roughness: 0.84, metalness: 0.02 })
    const aoMat = new T.MeshBasicMaterial({
      color: 0x090b0c,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
    const collarGeo = new T.CylinderGeometry(0.225, 0.225, 0.14, 18)
    const saddleGeo = new T.BoxGeometry(0.46, 0.14, 0.24)
    for (const offset of [-spanX * 0.24, spanX * 0.24]) {
      const px = cx + offset
      const pipe = new T.Mesh(new T.CylinderGeometry(0.18, 0.18, spanZ - 0.2, 20), pipeMat)
      pipe.rotation.x = Math.PI / 2
      pipe.position.set(px, floorY + 0.20, cz)
      pitParts.push(pipe)
      // Baked contact occlusion strip underneath the pipe on the basin floor
      const shadowStrip = new T.Mesh(new T.PlaneGeometry(0.54, spanZ - 0.2), aoMat)
      shadowStrip.rotation.x = -Math.PI / 2
      shadowStrip.position.set(px, floorY + 0.004, cz)
      scene.add(shadowStrip)
      const collarCount = Math.max(2, Math.floor(spanZ / 3.4))
      for (let k = 0; k < collarCount; k++) {
        const zOff = (k + 0.5) / collarCount - 0.5
        const pz = cz + zOff * (spanZ - 0.8)
        const collar = new T.Mesh(collarGeo, collarMat)
        collar.rotation.x = Math.PI / 2
        collar.position.set(px, floorY + 0.20, pz)
        pitParts.push(collar)
        const saddle = new T.Mesh(saddleGeo, saddleMat)
        saddle.position.set(px, floorY + 0.07, pz)
        pitParts.push(saddle)
      }
    }
    // Transverse neutral concrete structural tie beams across the submerged pit floor
    const beamCount = Math.max(2, Math.floor(spanZ / 4.2))
    const beamGeo = new T.BoxGeometry(spanX - 0.3, 0.12, 0.28)
    for (let k = 0; k < beamCount; k++) {
      const zOff = (k + 0.5) / beamCount - 0.5
      const beam = new T.Mesh(beamGeo, saddleMat)
      beam.position.set(cx, floorY + 0.06, cz + zOff * (spanZ - 1.2))
      pitParts.push(beam)
    }

    // Underwater Foldline lighting: recessed center-channel floor uplights placed strictly
    // between structural tie beams (zero pipe/beam overlap) + submerged wall-mounted pool
    // floodlights + soft 3D volumetric light cones scattering through the water column.
    const pitSides: [number, number, number, number][] = []
    for (const axis of [0, 2] as const) {
      const along = axis === 0 ? 2 : 0
      for (const low of [true, false]) {
        const edge = low ? min[axis] : max[axis]
        const adjacent = basins.filter(other => other !== zone && other.max[1] === waterY
          && Math.abs((low ? other.max[axis] : other.min[axis]) - edge) < .001)
          .sort((a,b) => a.min[along] - b.min[along])
        let start = min[along]
        const addSide = (end: number) => {
          if (end <= start) return
          const mid = (start + end) / 2, inset = edge + (low ? .015 : -.015)
          pitSides.push(axis === 0 ? [inset, mid, end-start, low ? Math.PI/2 : -Math.PI/2]
            : [mid, inset, end-start, low ? 0 : Math.PI])
        }
        for (const other of adjacent) {
          addSide(Math.min(max[along], other.min[along]))
          start = Math.max(start, other.max[along])
        }
        addSide(max[along])
      }
    }

    const waterDepth = waterY - floorY
    if (spanX >= 3 && spanZ >= 3 && waterDepth >= 0.22) {
      const housingMat = new T.MeshStandardMaterial({ color: 0x181d20, roughness: 0.34, metalness: 0.78 })
      // Keep the lenses just over the bloom threshold: at 3x they refracted into
      // clipped white blobs with dark ringing and coloured fringes.
      const cyanLensMat = new T.MeshBasicMaterial({ color: new T.Color(0.34, 1.28, 1.52) })
      const warmLensMat = new T.MeshBasicMaterial({ color: new T.Color(1.5, 0.82, 0.3) })
      const makePoolMat = (rgb: [number, number, number]) =>
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
          uniforms: { uCol: { value: new T.Color(...rgb) } },
          vertexShader: `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `uniform vec3 uCol; varying vec2 vUv;
            void main(){
              float r2 = dot(vUv, vUv);
              float glow = exp(-r2 * 3.4) * smoothstep(1.0, 0.12, r2);
              gl_FragColor = vec4(uCol * glow, glow * 0.48);
            }`,
        })
      const makeConeMat = (rgb: [number, number, number]) =>
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
          blending: T.AdditiveBlending,
          uniforms: { uCol: { value: new T.Color(...rgb) } },
          vertexShader: `varying vec2 vUv; varying vec3 vNormalV, vViewDir;
            void main(){
              vUv = uv;
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              vNormalV = normalize(normalMatrix * normal);
              vViewDir = normalize(-mv.xyz);
              gl_Position = projectionMatrix * mv;
            }`,
          fragmentShader: `uniform vec3 uCol; varying vec2 vUv; varying vec3 vNormalV, vViewDir;
            void main(){
              // vUv.y = 0 at narrow emitter mouth, 1 at wide far end; polynomial falloff avoids pow(0,x) NaNs on Metal
              float t = clamp(vUv.y, 0.0, 1.0);
              float invT = 1.0 - t;
              float axial = smoothstep(0.0, 0.16, t) * invT * invT;
              float ndv = clamp(abs(dot(normalize(vNormalV), normalize(vViewDir))), 0.0, 1.0);
              float alpha = axial * ndv * ndv * 0.28;
              gl_FragColor = vec4(uCol * alpha * 1.45, alpha);
            }`,
        })
      const cyanPoolMat = makePoolMat([0.14, 0.72, 0.90])
      const warmPoolMat = makePoolMat([0.88, 0.44, 0.14])
      const cyanConeMat = makeConeMat([0.22, 0.88, 1.0])
      const warmConeMat = makeConeMat([1.0, 0.56, 0.20])

      // 1) Circular recessed floor uplights strictly in open bays between transverse tie beams
      const beamZs: number[] = []
      for (let k = 0; k < beamCount; k++) {
        beamZs.push(cz + ((k + 0.5) / beamCount - 0.5) * (spanZ - 1.2))
      }
      const bayZs: number[] = []
      if (beamZs.length >= 2) {
        for (let k = 0; k < beamZs.length - 1; k++) bayZs.push((beamZs[k] + beamZs[k + 1]) * 0.5)
        // Also place lights in outer bays if roomy enough
        const outerLow = (min[2] + beamZs[0]) * 0.5
        const outerHigh = (beamZs[beamZs.length - 1] + max[2]) * 0.5
        if (beamZs[0] - min[2] > 1.35) bayZs.unshift(outerLow)
        if (max[2] - beamZs[beamZs.length - 1] > 1.35) bayZs.push(outerHigh)
      } else {
        bayZs.push(cz)
      }

      const bezelGeo = new T.CylinderGeometry(0.24, 0.27, 0.048, 20)
      const lensDiscGeo = new T.CircleGeometry(0.18, 20)
      const poolGeo = new T.PlaneGeometry(3.4, 3.4)
      const upConeH = Math.max(0.22, waterDepth - 0.05)
      const upConeGeo = new T.CylinderGeometry(0.62, 0.17, upConeH, 20, 1, true)
      const floorCols = spanX >= 10 ? [-spanX * 0.40, 0, spanX * 0.40] : [0]
      let lampIndex = 0
      for (const lz of bayZs) {
        for (const xOff of floorCols) {
          const lx = cx + xOff
          const warm = lampIndex === Math.floor(bayZs.length * floorCols.length * 0.5)
          const bezel = new T.Mesh(bezelGeo, housingMat)
          bezel.position.set(lx, floorY + 0.024, lz)
          pitParts.push(bezel)
          const lens = new T.Mesh(lensDiscGeo, warm ? warmLensMat : cyanLensMat)
          lens.rotation.x = -Math.PI / 2
          lens.position.set(lx, floorY + 0.05, lz)
          pitParts.push(lens)
          const pool = new T.Mesh(poolGeo, warm ? warmPoolMat : cyanPoolMat)
          pool.rotation.x = -Math.PI / 2
          pool.position.set(lx, floorY + 0.008, lz)
          pitParts.push(pool)
          const cone = new T.Mesh(upConeGeo, warm ? warmConeMat : cyanConeMat)
          cone.position.set(lx, floorY + 0.05 + upConeH * 0.5, lz)
          pitParts.push(cone)
          lampIndex++
        }
      }

      // 2) Submerged wall-mounted Foldline pool floodlights shining inward across the pipes
      const wallFrameGeo = new T.BoxGeometry(0.68, 0.14, 0.04)
      const wallLensGeo = new T.PlaneGeometry(0.58, 0.085)
      const wallConeLen = Math.min(2.6, Math.min(spanX, spanZ) * 0.36)
      const wallConeGeo = new T.CylinderGeometry(0.58, 0.14, wallConeLen, 18, 1, true)
      wallConeGeo.rotateX(Math.PI / 2)
      const wallLampY = floorY + waterDepth * 0.52
      let wallLampIdx = 0
      for (const [bx, bz, bw, rotY] of pitSides) {
        if (bw < 3.4) continue
        const count = Math.min(3, Math.max(1, Math.floor(bw / 4.2)))
        const nx = Math.sin(rotY), nz = Math.cos(rotY)
        const tx = Math.cos(rotY), tz = -Math.sin(rotY)
        for (let i = 0; i < count; i++) {
          const alongOff = ((i + 0.5) / count - 0.5) * (bw - 1.8)
          const wx = bx + tx * alongOff
          const wz = bz + tz * alongOff
          const warm = (wallLampIdx % 5) === 3
          const frame = new T.Mesh(wallFrameGeo, housingMat)
          frame.position.set(wx + nx * 0.015, wallLampY, wz + nz * 0.015)
          frame.rotation.y = rotY
          pitParts.push(frame)
          const wLens = new T.Mesh(wallLensGeo, warm ? warmLensMat : cyanLensMat)
          wLens.position.set(wx + nx * 0.038, wallLampY, wz + nz * 0.038)
          wLens.rotation.y = rotY
          pitParts.push(wLens)
          const wCone = new T.Mesh(wallConeGeo, warm ? warmConeMat : cyanConeMat)
          wCone.position.set(wx + nx * (0.06 + wallConeLen * 0.5), wallLampY - 0.04, wz + nz * (0.06 + wallConeLen * 0.5))
          wCone.rotation.y = rotY
          pitParts.push(wCone)
          wallLampIdx++
        }
      }

      // 3) Low-cost underwater point lights uplighting the curved steel pipes, collars & wet pit walls
      const lightY = Math.min(waterY - 0.08, floorY + 0.34)
      for (const zFrac of [-0.26, 0.26]) {
        const pt = new T.PointLight(0x4fd8f2, 3.6, Math.max(8.0, Math.min(spanX, spanZ) * 0.95), 2)
        pt.position.set(cx, lightY, cz + zFrac * spanZ)
        scene.add(pt)
      }
    }

    // Neutral dark wet pit-wall liner below waterY + organic 7 cm gradient wet-band with faint mineral scale line.
    const subWallMat = new T.MeshStandardMaterial({
      color: 0x262b2d,
      roughness: 0.62,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
    const subH = Math.max(0.05, waterY - floorY + 0.02)
    const subY = floorY + subH * 0.5
    const wetBandMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      vertexShader: `varying vec2 vUv; varying vec3 vW;
        void main(){ vUv = uv; vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vW;
        void main(){
          float x = vW.x + vW.z;
          float n = 0.5 + 0.28 * sin(x * 3.1) + 0.14 * sin(x * 7.7 + 1.4) + 0.08 * sin(x * 16.3 - 0.8);
          float topEdge = 0.42 + 0.52 * n;
          float wet = (1.0 - smoothstep(topEdge * 0.25, topEdge, vUv.y));
          float scaleLine = exp(-pow((vUv.y - 0.08) * 28.0, 2.0)) * (0.45 + 0.55 * n);
          vec3 col = mix(vec3(0.02, 0.025, 0.028), vec3(0.38, 0.41, 0.39), scaleLine * 0.35);
          gl_FragColor = vec4(col, clamp(wet * 0.52 + scaleLine * 0.16, 0.0, 0.68));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const bandH = 0.085
    const bandY = waterY + bandH * 0.48
    for (const [bx, bz, bw, rotY] of pitSides) {
      const subWall = new T.Mesh(new T.PlaneGeometry(bw, subH), subWallMat)
      subWall.position.set(bx, subY, bz)
      subWall.rotation.y = rotY
      pitParts.push(subWall)
      const band = new T.Mesh(new T.PlaneGeometry(bw, bandH), wetBandMat)
      band.position.set(bx, bandY, bz)
      band.rotation.y = rotY
      scene.add(band)
    }
    addMerged(scene, pitParts)

    // Fable 5.2 + Neon joint physical water architecture:
    // - 256x256 RGBA16F mip-filtered Wave + Jacobian Caustic Atlas (updated every frame at display rate)
    // - Dual-scale rotated atlas sampling (3.0 m + 1.13 m capillary layer) + 1.2 cm wall meniscus
    // - Room-box parallax HDR reflection (contact-sharp at walls, realistic vertical liquid streaks at distance)
    // - Reconstructed 3D underwater hit point + display-rate unified caustics + physical Beer-Lambert medium
    const timeUniform = { value: 0 }
    const waterReflectUniforms = {
      uWaterReflect: { value: null as T.Texture | null },
      uWaterMatrix: { value: new T.Matrix4() },
      uHasReflect: { value: 0 },
      uWaterRefract: { value: null as T.Texture | null },
      uWaterDepthTex: { value: null as T.DepthTexture | null },
      uRefractMatrix: { value: new T.Matrix4() },
      uHasRefract: { value: 0 },
      uInvViewProj: { value: new T.Matrix4() },
      uWaveAtlas: { value: null as T.Texture | null },
    }
    const waterMat = new T.MeshStandardMaterial({
      color: 0x05181d,
      roughness: 0.06,
      metalness: 0.0,
      envMapIntensity: 1.5,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    })
    waterMat.customProgramCacheKey = () => JSON.stringify(pitSides)
    waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWaterTime = timeUniform
      shader.uniforms.uBasinDepth = { value: waterY - floorY }
      shader.uniforms.uRoomMin = { value: new T.Vector3(...level.room.min) }
      shader.uniforms.uRoomMax = { value: new T.Vector3(...level.room.max) }
      Object.assign(shader.uniforms, waterReflectUniforms)
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform mat4 uRefractMatrix;
          varying vec3 vWaterWorld;
          varying vec4 vRefractClip;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vRefractClip = uRefractMatrix * vec4(vWaterWorld, 1.0);`,
        )
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uWaterTime;
          uniform float uBasinDepth;
          uniform vec3 uRoomMin;
          uniform vec3 uRoomMax;
          uniform sampler2D uWaterReflect;
          uniform float uHasReflect;
          uniform sampler2D uWaterRefract;
          uniform sampler2D uWaterDepthTex;
          uniform float uHasRefract;
          uniform mat4 uWaterMatrix;
          uniform mat4 uRefractMatrix;
          uniform mat4 uInvViewProj;
          uniform sampler2D uWaveAtlas;
          varying vec3 vWaterWorld;
          varying vec4 vRefractClip;

          vec3 unprojectUnderwater(vec2 uv, float depth) {
            vec4 ndc = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
            vec4 wp = uInvViewProj * ndc;
            return wp.xyz / max(wp.w, 1e-5);
          }`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
          // Dual-layer mip-filtered wave atlas sampling: 3.0 m primary + rotated 1.13 m capillary layer
          // Fallback to procedural 4-wave animated ripples when Medium/Low tier disables the atlas pass
          const mat2 ROT37 = mat2(0.7986, -0.6018, 0.6018, 0.7986);
          vec2 slope = vec2(0.0);
          if (uHasReflect > 0.5 || uHasRefract > 0.5) {
            vec2 uvA = vWaterWorld.xz / 3.0;
            vec2 uvB = (ROT37 * vWaterWorld.xz) / 1.13;
            vec2 slopeA = texture2D(uWaveAtlas, uvA).rg;
            vec2 slopeB = ROT37 * texture2D(uWaveAtlas, uvB).rg;
            slope = slopeA + slopeB * 0.55;
          } else {
            vec2 wp = vWaterWorld.xz;
            float wt = uWaterTime;
            slope += vec2(1.4, 0.9) * cos(dot(wp, vec2(2.6, 1.7)) - wt * 2.1) * 0.036;
            slope += vec2(-1.1, 1.6) * cos(dot(wp, vec2(-2.1, 3.1)) - wt * 2.5 + 1.4) * 0.030;
            slope += vec2(2.2, -1.5) * cos(dot(wp, vec2(4.4, -3.0)) - wt * 3.2 + 2.7) * 0.020;
            slope += vec2(-1.8, -2.1) * cos(dot(wp, vec2(-3.7, -4.3)) - wt * 3.7 + 4.1) * 0.016;
          }

          // Physical 1.2 cm wall meniscus curving up sharply where water contacts concrete walls
          ${pitSides.map(([x,z,len,rot]) => {
            const alongX = Math.abs(Math.sin(rot)) < .5
            const axis = alongX ? 'x' : 'z', cross = alongX ? 'z' : 'x'
            const center = alongX ? x : z
            const sign = alongX ? Math.round(Math.cos(rot)) : Math.round(Math.sin(rot))
            const edge = (alongX ? z : x) - sign * .015
            return `slope.${alongX ? 'y' : 'x'} -= ${sign.toFixed(1)} * .34 * exp(-length(vec2(
              max(0.,abs(vWaterWorld.${axis} - ${center.toFixed(4)}) - ${(len/2).toFixed(4)}),
              vWaterWorld.${cross} - ${edge.toFixed(4)})) / .022);`
          }).join('\n')}
          vec3 wN = normalize(vec3(-slope.x, 1.0, -slope.y));
          normal = mat3(viewMatrix) * wN;
          `,
        )
        // Captured HDR radiance already contains full chamber lighting; keep PBR only for tiers without capture.
        .replace('#include <lights_fragment_begin>', 'if (uHasReflect < .5) {\n#include <lights_fragment_begin>')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n}')
        .replace(
          '#include <opaque_fragment>',
          `
          vec3 V = normalize(cameraPosition - vWaterWorld);
          float ndv = clamp(dot(wN, V), 0.0, 1.0);
          float oneMinusNdv = 1.0 - ndv;
          float om2 = oneMinusNdv * oneMinusNdv;
          // Honest water Schlick Fresnel (IOR 1.333 -> F0 = 0.02, polynomial avoids pow(0,5) NaN)
          float F = 0.02 + 0.98 * om2 * om2 * oneMinusNdv;

          // Room-box parallax HDR reflection: contact-sharp at walls, naturally stretched vertical light streaks at distance
          vec3 refl = outgoingLight;
          if (uHasReflect > 0.5) {
            vec3 R = reflect(-V, wN);
            R.y = max(R.y, 0.02);
            vec3 invR = 1.0 / max(abs(R), vec3(1e-4)) * sign(R);
            vec3 tBox = (mix(uRoomMin, uRoomMax, step(vec3(0.0), R)) - vWaterWorld) * invR;
            float tHit = max(0.0, min(tBox.x, min(tBox.y, tBox.z)));
            vec4 rc = uWaterMatrix * vec4(vWaterWorld + R * tHit, 1.0);
            if (rc.w > 0.001) {
              vec2 ruv = rc.xy / rc.w * 0.5 + 0.5;
              vec2 edge = min(ruv, 1.0 - ruv);
              float valid = smoothstep(0.0, 0.02, min(edge.x, edge.y));
              vec3 planar = textureLod(uWaterReflect, clamp(ruv, 0.001, 0.999), 0.0).rgb;
              refl = mix(vec3(0.02, 0.03, 0.035), planar, valid);
            }
          }

          // Reconstructed 3D underwater hit + lively liquid Snell refraction + RGB chromatic dispersion + smooth caustics
          vec3 body = vec3(0.025, 0.095, 0.115);
          float hasRefr = 0.0;
          if (uHasRefract > 0.5 && vRefractClip.w > 0.001) {
            vec2 refrBase = clamp(vRefractClip.xy / vRefractClip.w * 0.5 + 0.5, vec2(0.002), vec2(0.998));
            // Stable physical refraction normal so submerged floodlights & pipes ripple smoothly without swimming
            vec3 refrN = normalize(vec3(-slope.x * 1.15, 1.0, -slope.y * 1.15));
            if (dot(-V, refrN) > -0.02) refrN = vec3(0.0, 1.0, 0.0);
            vec3 bentRay = refract(-V, refrN, 1.0 / 1.333);
            float travel = min(uBasinDepth, 2.2) / max(0.38, -bentRay.y);
            vec4 projHit = uRefractMatrix * vec4(vWaterWorld + bentRay * travel, 1.0);
            vec2 ruv = clamp(projHit.xy / max(projHit.w, 1e-4) * 0.5 + 0.5, vec2(0.002), vec2(0.998));
            float rawDepth = texture2D(uWaterDepthTex, ruv).r;
            vec3 hit = unprojectUnderwater(ruv, rawDepth);
            // If refracted UV landed on dry/empty background, fall back cleanly to un-distorted UV
            if (hit.y > vWaterWorld.y + 0.02 || rawDepth > 0.9995) {
              ruv = refrBase;
              rawDepth = texture2D(uWaterDepthTex, ruv).r;
              hit = unprojectUnderwater(ruv, rawDepth);
            }
            float dBelow = max(vWaterWorld.y - hit.y, 0.0);
            float path = min(distance(hit, vWaterWorld), 8.0);
            float refrLod = min(0.95, path * 0.24);
            // Subtle dispersion along the refracted offset, capped so steep slopes
            // (meniscus, wave crests) can't split bright lamps into rainbow bands.
            vec2 refrOffset = ruv - refrBase;
            vec2 disp = refrOffset * 0.01 / max(1.0, length(refrOffset) * 40.0);
            vec2 ruvR = clamp(ruv - disp, vec2(0.002), vec2(0.998));
            vec2 ruvB = clamp(ruv + disp, vec2(0.002), vec2(0.998));
            vec3 Lb = vec3(
              textureLod(uWaterRefract, ruvR, refrLod).r,
              textureLod(uWaterRefract, ruv,  refrLod).g,
              textureLod(uWaterRefract, ruvB, refrLod).b
            );

            // Unified display-rate smooth caustic net projected across floor, pipes, saddles & pit walls
            vec2 cPos = hit.xz + vec2(0.18, 0.14) * dBelow;
            float c1 = texture2D(uWaveAtlas, cPos / 3.0).a;
            float c2 = texture2D(uWaveAtlas, (ROT37 * cPos) / 1.85).a;
            float caustic = mix(1.0, 0.58 + 0.42 * (c1 * 0.65 + c2 * 0.35), smoothstep(0.0, 0.14, dBelow));
            Lb *= caustic;

            // Physical Beer-Lambert absorption + subtle industrial water in-scattering
            vec3 sigA = vec3(0.46, 0.125, 0.092);
            vec3 sigS = vec3(0.035, 0.068, 0.078);
            vec3 ext = sigA + sigS;
            vec3 ambient = vec3(0.042, 0.086, 0.098);
            body = Lb * exp(-ext * (path + dBelow * 0.7)) + ambient * (sigS / ext) * (1.0 - exp(-ext * path));
            hasRefr = 1.0;
          } else {
            // Medium/Low tier translucent water fallback: animated specular glints + cool Fresnel over real submerged basin
            vec3 L = normalize(vec3(0.28, 0.92, 0.24));
            vec3 H = normalize(L + V);
            float spec = pow(max(dot(wN, H), 0.0), 84.0) * 1.15 + pow(max(dot(wN, H), 0.0), 16.0) * 0.16;
            float shimmer = 0.5 + 0.5 * sin(vWaterWorld.x * 3.8 + vWaterWorld.z * 2.9 - uWaterTime * 1.8);
            body = vec3(0.024, 0.088, 0.108) * (0.85 + 0.30 * shimmer);
            refl = outgoingLight + vec3(0.26, 0.48, 0.56) * (0.28 + 0.55 * F) + vec3(0.85, 0.96, 1.0) * spec;
          }

          outgoingLight = hasRefr > 0.5 ? mix(body, refl, F) : mix(body, refl, clamp(0.18 + 0.78 * F, 0.0, 0.94));
          diffuseColor.a = hasRefr > 0.5 ? 1.0 : clamp(0.60 + 0.24 * F, 0.60, 0.84);
          #include <opaque_fragment>
          `,
        )
    }
    const surface = new T.Mesh(new T.PlaneGeometry(spanX, spanZ), waterMat)
    surface.rotation.x = -Math.PI / 2
    surface.position.set(cx, waterY, cz)
    surface.renderOrder = 1
    surface.userData.waterSurface = { y: waterY, uniforms: waterReflectUniforms }
    scene.add(surface)
    coolant.push({ uniforms: { time: timeUniform } })
  }
  const landing = level.id === 'chamber06' && level.walls.find(w=>w.id === 'landing-floor')
  const landingMin = new T.Vector3(), landingMax = new T.Vector3()
  if (landing) {
    const extent = new T.Vector3(...landing.size).multiplyScalar(.5)
    landingMin.fromArray(landing.center).sub(extent).addScalar(-.002)
    landingMax.fromArray(landing.center).add(extent).addScalar(.002)
  }
  const ribbons: T.Mesh<T.BoxGeometry, T.MeshPhysicalMaterial>[] = []
  const bridgeTime = { value: 0 }
  const emitters: { spec: NonNullable<Chamber['bridges']>[number], mesh: T.Mesh, lit: T.Material, dark: T.Material }[] = []
  const spill = level.bridges?.length ? new T.PointLight(0x37caff,0,7) : null
  if (spill) scene.add(spill)
  for (const spec of level.bridges ?? []) {
    const forward = new T.Vector3(...spec.direction),
      up = new T.Vector3(...spec.up)
    const fixture = assets.bridge!.clone()
    if (spec.origin[2] > level.room.max[2] - .2) fixture.name = 'south'
    fixture.position.fromArray(spec.origin)
    fixture.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(up.clone().cross(forward), up, forward))
    scene.add(fixture)
    fixture.scale.x = spec.width / 2.2
    fixture.traverse(obj => {
      if (!(obj instanceof T.Mesh) || obj.material.name !== 'Plasma') return
      const dark = obj.material.clone() as T.MeshStandardMaterial
      dark.emissiveIntensity = 0
      dark.color.setHex(0x16262b)
      emitters.push({ spec, mesh: obj, lit: obj.material, dark })
    })
    for (let i = 0; i < 5; i++) {
      const material = new T.MeshPhysicalMaterial({
        color: 0xb6f5ff, roughness: .105, transmission: .86, thickness: .19,
        ior: 1.39, clearcoat: .85, clearcoatRoughness: .09,
        polygonOffset: true, polygonOffsetFactor: -(1 + i * 0.5), polygonOffsetUnits: -(1 + i),
      })
      material.onBeforeCompile = shader => {
        shader.uniforms.bridgeTime = bridgeTime
        shader.uniforms.landingMin = { value: landingMin }
        shader.uniforms.landingMax = { value: landingMax }
        shader.vertexShader = 'varying vec3 bridgeLocal,bridgeWorld;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', `#include <begin_vertex>
          bridgeLocal = position;
          bridgeWorld = (modelMatrix * vec4(position,1.)).xyz;`)
        shader.fragmentShader = 'varying vec3 bridgeLocal,bridgeWorld; uniform float bridgeTime; uniform vec3 landingMin,landingMax;\n'
          + shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          ${landing ? 'if(all(greaterThanEqual(bridgeWorld,landingMin)) && all(lessThanEqual(bridgeWorld,landingMax))) discard;' : ''}
          float across = bridgeLocal.x * 2.;
          float rail = smoothstep(.82,1.,abs(across));
          float flow = sin(dot(bridgeWorld,vec3(1.4,.8,1.6))-bridgeTime*.85+across*2.);
          vec3 acrossView = normalize(dFdx(-vViewPosition)*dFdx(across)+dFdy(-vViewPosition)*dFdy(across)+vec3(1e-6));
          normal = normalize(normal + acrossView*(sign(across)*rail*.85+flow*.055));
          float fresnel = pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
          totalEmissiveRadiance += vec3(.055,.45,.61)*(.18 + .09*flow + rail*(.85+1.4*fresnel));
          `)
      }
      const mesh = new T.Mesh(new T.BoxGeometry(), material)
      mesh.visible = false
      scene.add(mesh)
      mesh.userData.excludeWaterRefraction = true
      mesh.renderOrder = 2
      ribbons.push(mesh)

    }
  }
  const tubeAxis = new T.Vector3(0,1,0)
  const tubes: T.Mesh<T.CylinderGeometry,T.ShaderMaterial>[] = []
  const projectors = (level.funnels ?? []).map(spec => {
    const model = assets.funnel!.clone(true)
    model.position.fromArray(spec.origin)
    model.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(...spec.direction).normalize())
    scene.add(model)
    const optics: T.MeshStandardMaterial[] = []
    model.getObjectByName('Status')?.traverse(obj => {
      if (!(obj instanceof T.Mesh)) return
      obj.material = obj.material.clone()
      optics.push(obj.material)
    })
    const geometry = new T.CylinderGeometry(1,1,1,56,40,true)
    const coreGeometry = new T.CylinderGeometry(.62,.62,1,36,24,true)
    const funnelVert = `uniform vec2 mouth; uniform float span, phase; varying vec2 tubeUv; varying vec3 viewPos, viewNormal;
      void main(){
        tubeUv=uv;
        vec3 local=position;
        float distA=uv.y*span, distB=(1.-uv.y)*span;
        float pinch=min(mix(mouth.x,1.,smoothstep(0.,1.,distA)),
                        mix(mouth.y,1.,smoothstep(0.,1.,distB)));
        float swell=1.+.022*sin(distA*2.1-phase*1.35+uv.x*12.56637)
                      +.012*cos(distA*4.3-phase*2.1-uv.x*18.84956);
        local.xz *= pinch*swell;
        vec4 p=modelViewMatrix*vec4(local,1.);
        viewPos=p.xyz; viewNormal=normalMatrix*normal;
        gl_Position=projectionMatrix*p;
      }`
    const funnelFrag = `varying vec2 tubeUv; varying vec3 viewPos, viewNormal;
      uniform float phase, span, layer; uniform vec3 tint;
      float hash3(vec3 p){
        p=fract(p*.1031);
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float vnoise(vec3 p){
        vec3 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        float n000=hash3(i), n100=hash3(i+vec3(1,0,0));
        float n010=hash3(i+vec3(0,1,0)), n110=hash3(i+vec3(1,1,0));
        float n001=hash3(i+vec3(0,0,1)), n101=hash3(i+vec3(1,0,1));
        float n011=hash3(i+vec3(0,1,1)), n111=hash3(i+vec3(1,1,1));
        return mix(
          mix(mix(n000,n100,f.x),mix(n010,n110,f.x),f.y),
          mix(mix(n001,n101,f.x),mix(n011,n111,f.x),f.y),
          f.z);
      }
      float fbm3(vec3 p){
        float v=0., amp=.55;
        for(int i=0;i<3;i++){ v+=amp*vnoise(p); p=p*2.04+vec3(13.7,5.3,9.1); amp*=.48; }
        return v;
      }
      void main(){
        float a=tubeUv.x*6.2831853;
        float distA=tubeUv.y*span, distB=(1.-tubeUv.y)*span;
        float endFade=smoothstep(0.,.28,distA)*smoothstep(0.,.28,distB);
        float z=distA-phase*(layer>.5 ? 1.18 : 1.0);
        // Seamless cylindrical domain coordinates
        vec3 cyl=vec3(cos(a)*1.35, sin(a)*1.35, z*.42);
        float warp=fbm3(cyl+vec3(0.,0.,-phase*.18));
        float mist=fbm3(cyl*1.85+vec3(warp*1.15, -warp*.85, z*.25));
        // Silky twisting helical energy threads modulated by fluid warp
        float dir=layer>.5 ? -1. : 1.;
        float swirl1=.5+.5*sin(dir*3.*a - z*1.85 + warp*2.4);
        float swirl2=.5+.5*sin(-dir*5.*a - z*2.65 + mist*2.1);
        float ribbons=pow(swirl1,7.)*.65 + pow(swirl2,14.)*.42;
        // Drifting luminous micro-motes carried by the current
        vec3 moteCell=vec3(cos(a)*5.5, sin(a)*5.5, z*1.75);
        float motes=pow(smoothstep(.68,.95,vnoise(moteCell+vec3(warp*.7))), 3.5);
        // Fresnel rim glow
        float ndv=abs(dot(normalize(viewNormal), normalize(viewPos)));
        float rim=1.-clamp(ndv,0.,1.);
        float fresnel=pow(rim, layer>.5 ? 1.8 : 2.35);
        // Subtle traveling surge pulse along the funnel
        float pulse=.84+.16*sin(z*1.1-phase*.7);
        vec3 hotCore=mix(tint, vec3(.90,.98,1.0), .58);
        vec3 col=tint*(.42 + .65*mist + .75*fresnel) + hotCore*(ribbons*1.05 + motes*1.45);
        float alpha=(layer>.5
          ? (.028 + .075*mist + .13*ribbons + .16*motes + .10*fresnel)
          : (.042 + .085*mist + .19*ribbons + .24*motes + .28*fresnel));
        gl_FragColor=vec4(col*pulse, alpha*endFade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    for (let hop = 0; hop <= 4; hop++) {
      const sharedUniforms = {
        phase:{value:0}, span:{value:1}, mouth:{value:new T.Vector2(1,1)},
        tint:{value:new T.Color(0x22d4ff)}, layer:{value:0},
      }
      const material = new T.ShaderMaterial({
        side:T.DoubleSide, forceSinglePass:true, transparent:true, depthWrite:false,
        blending:T.AdditiveBlending,
        uniforms:sharedUniforms,
        vertexShader:funnelVert,
        fragmentShader:funnelFrag,
      })
      const tube = new T.Mesh(geometry,material)
      tube.userData.excludeWaterRefraction = true
      tube.visible=false
      tube.renderOrder=2
      const coreMat = new T.ShaderMaterial({
        side:T.DoubleSide, forceSinglePass:true, transparent:true, depthWrite:false,
        blending:T.AdditiveBlending,
        uniforms:{
          phase:sharedUniforms.phase, span:sharedUniforms.span,
          mouth:sharedUniforms.mouth, tint:sharedUniforms.tint, layer:{value:1},
        },
        vertexShader:funnelVert,
        fragmentShader:funnelFrag,
      })
      const core = new T.Mesh(coreGeometry, coreMat)
      core.renderOrder=2
      tube.add(core)
      scene.add(tube)
      tubes.push(tube)
    }
    return {spec,optics}
  })
  let lastUpdate = performance.now()/1000
  const plates = (level.faithPlates ?? []).map((p) => {
    const model = assets.plate!.clone(true)
    model.position.fromArray(p.center)
    const up = new T.Vector3(...p.normal).normalize()
    const axis = new T.Vector3(...p.launchVelocity)
    axis.addScaledVector(up, -axis.dot(up)).normalize()
    model.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(axis, up, axis.clone().cross(up)))
    model.scale.set(p.size[0] / 2.4, p.size[1] / 0.19, p.size[2] / 1.65)
    scene.add(model)
    return { id: p.id, flap: model.getObjectByName('Catapult')! }
  })
  return (physics: ChamberPhysics) => {
    const t = performance.now() / 1000
    const dt = Math.max(0,Math.min(t-lastUpdate,.1))
    lastUpdate = t
    for (const {spec,optics} of projectors) {
      const segment = physics.funnels.segments.find(s => s.emitter === spec)
      for (const mat of optics) {
        mat.emissive.setHex(segment?.reversed ? 0xff6824 : 0x22d4ff)
        mat.emissiveIntensity = segment ? 2.4 : .06
      }
    }
    tubes.forEach((tube,i) => {
      const segment = physics.funnels.segments[i]
      tube.visible = !!segment
      if (!segment) return
      const {start,end,length,direction,reversed,emitter} = segment
      tube.position.lerpVectors(start,end,.5)
      tube.quaternion.setFromUnitVectors(tubeAxis,direction)
      tube.scale.set(emitter.radius,length,emitter.radius)
      const {phase,span,tint,mouth} = tube.material.uniforms
      mouth.value.set(mouthScale(start,emitter.radius,physics.gates), mouthScale(end,emitter.radius,physics.gates))
      phase.value += dt*(reversed ? -2.9 : 2.9)
      span.value = length
      tint.value.setHex(reversed ? 0xff6824 : 0x22d4ff)
    })
    for (const item of coolant) {
      item.uniforms.time.value = t
      if (item.basin) item.basin.uniforms.time.value = t
    }
    bridgeTime.value = t
    for (const { spec, mesh, lit, dark } of emitters) mesh.material = circuitPowered(spec, physics.buttons) ? lit : dark
    if (spill) spill.intensity = 0
    ribbons.forEach((mesh, i) => {
      const segment = physics.bridges.segments[i]
      mesh.visible = !!segment
      if (!segment) return
      const { start, end, rotation, width, thickness } = segment,
        length = Math.max(.001,start.distanceTo(end)-.032) // 12 mm enamel face + 20 mm clearance
      mesh.scale.set(width, thickness, length)
      mesh.quaternion.copy(rotation)
      mesh.position.copy(start)
      mesh.translateZ(length / 2)
      mesh.translateY(i * 0.0025)
      if (spill && i === 0) {
        spill.intensity = 12
        spill.position.copy(end).lerp(start,.035).y += .26
      }
    })
    for (const { id, flap } of plates) {
      const age = physics.plateAges.get(id) ?? Infinity
      const angle = age < 0.07 ? Math.sin(((age / 0.07) * Math.PI) / 2) : Math.exp(-(age - 0.07) * 7)
      flap.rotation.z = -T.MathUtils.degToRad(35) * angle
    }
  }
}
