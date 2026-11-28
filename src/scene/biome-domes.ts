import * as T from 'three'
import type { Chamber } from '../levels/schema'
import { buildSpaceObservatory } from './space-dome'

export interface BiomeHandle {
  setPlayMode(playing: boolean): void
  update(timeSeconds: number): void
  dispose(): void
}

interface GlassStyle {
  tintHex: number
  glassRgb: [number, number, number]
  fresnelRgb: [number, number, number]
  mullionRgb: [number, number, number]
  bevelRgb: [number, number, number]
  mullionPitch: number
  baseAlpha: number
  northClearX?: number
  humidityBand?: number
}

function seededRandom(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** Paint a rich 512x512 lush garden turf + mossy stone ground texture. */
function makeGroundTexture(
  baseHex: string,
  patches: string[],
  specks: string[],
  stoneGrid: boolean,
  seed = 101,
): T.CanvasTexture {
  const rng = seededRandom(seed)
  const cv = document.createElement('canvas')
  cv.width = cv.height = 512
  const c = cv.getContext('2d')!
  c.fillStyle = baseHex
  c.fillRect(0, 0, 512, 512)

  // Soft organic turf/moss/loam patches
  for (let i = 0; i < 240; i++) {
    const x = rng() * 512
    const y = rng() * 512
    const r = 14 + rng() * 48
    c.fillStyle = patches[Math.floor(rng() * patches.length)]
    c.beginPath()
    c.ellipse(x, y, r, r * (0.55 + rng() * 0.55), rng() * Math.PI, 0, Math.PI * 2)
    c.fill()
  }

  // Fine grass blades / fern litter / clover specks
  for (let i = 0; i < 1600; i++) {
    const x = rng() * 512
    const y = rng() * 512
    c.fillStyle = specks[Math.floor(rng() * specks.length)]
    c.fillRect(x, y, 2 + rng() * 4, 2 + rng() * 6)
  }

  // Optional weathered garden flagstone stepping path motif
  if (stoneGrid) {
    c.fillStyle = 'rgba(182, 174, 158, 0.42)'
    for (let gx = 0; gx < 4; gx++) {
      for (let gy = 0; gy < 4; gy++) {
        if ((gx + gy) % 2 !== 0) continue
        const sx = gx * 128 + 18 + (rng() - 0.5) * 14
        const sy = gy * 128 + 18 + (rng() - 0.5) * 14
        c.beginPath()
        c.roundRect(sx, sy, 84, 84, 14)
        c.fill()
      }
    }
  }

  const tex = new T.CanvasTexture(cv)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(16, 16)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Paint a crisp 512x512 alpha-cutout leafy branch spray (individual leaves, veins, twig). */
function makeLeafClusterTexture(
  palette: string[],
  blossomColors?: string[],
  seed = 11,
): T.CanvasTexture {
  const rng = seededRandom(seed)
  const cv = document.createElement('canvas')
  cv.width = cv.height = 512
  const c = cv.getContext('2d')!
  c.clearRect(0, 0, 512, 512)

  c.strokeStyle = '#473628'
  c.lineCap = 'round'
  for (let b = 0; b < 5; b++) {
    const ang = -Math.PI / 2 + (b - 2) * 0.42 + (rng() - 0.5) * 0.14
    const len = 175 + rng() * 140
    c.lineWidth = 4 + rng() * 3
    c.beginPath()
    c.moveTo(256, 470)
    c.quadraticCurveTo(
      256 + Math.cos(ang) * len * 0.55 + (rng() - 0.5) * 40,
      470 + Math.sin(ang) * len * 0.55,
      256 + Math.cos(ang) * len,
      470 + Math.sin(ang) * len,
    )
    c.stroke()
  }

  for (let i = 0; i < 155; i++) {
    const r = Math.pow(rng(), 0.62) * 195
    const a = rng() * Math.PI * 2
    const lx = 256 + Math.cos(a) * r * 1.04
    const ly = 248 + Math.sin(a) * r * 0.96
    const rot = Math.atan2(ly - 300, lx - 256) + (rng() - 0.5) * 1.3
    const len = 24 + rng() * 34
    const wid = len * (0.34 + rng() * 0.2)

    c.save()
    c.translate(lx, ly)
    c.rotate(rot)
    c.fillStyle = palette[Math.floor(rng() * palette.length)]
    c.beginPath()
    c.moveTo(0, 0)
    c.quadraticCurveTo(len * 0.45, -wid, len, 0)
    c.quadraticCurveTo(len * 0.45, wid, 0, 0)
    c.fill()
    c.strokeStyle = 'rgba(235, 250, 200, 0.22)'
    c.lineWidth = 1.2
    c.beginPath()
    c.moveTo(2, 0)
    c.lineTo(len * 0.85, 0)
    c.stroke()
    c.restore()
  }

  if (blossomColors && blossomColors.length) {
    for (let i = 0; i < 28; i++) {
      const r = Math.pow(rng(), 0.7) * 165
      const a = rng() * Math.PI * 2
      const bx = 256 + Math.cos(a) * r
      const by = 245 + Math.sin(a) * r
      const col = blossomColors[Math.floor(rng() * blossomColors.length)]
      c.save()
      c.translate(bx, by)
      for (let p = 0; p < 5; p++) {
        c.rotate((Math.PI * 2) / 5)
        c.fillStyle = col
        c.beginPath()
        c.ellipse(7, 0, 7.5, 4.5, 0, 0, Math.PI * 2)
        c.fill()
      }
      c.fillStyle = '#f6d870'
      c.beginPath()
      c.arc(0, 0, 3.2, 0, Math.PI * 2)
      c.fill()
      c.restore()
    }
  }

  const tex = new T.CanvasTexture(cv)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Paint a crisp 512x512 alpha-cutout tropical pinnate palm/fern frond with arched leaflets. */
function makePalmFrondTexture(baseHex: string, tipHex: string, seed = 77): T.CanvasTexture {
  const rng = seededRandom(seed)
  const cv = document.createElement('canvas')
  cv.width = cv.height = 512
  const c = cv.getContext('2d')!
  c.clearRect(0, 0, 512, 512)

  const stemGrad = c.createLinearGradient(256, 500, 256, 20)
  stemGrad.addColorStop(0, '#2a4a24')
  stemGrad.addColorStop(1, '#5d8a3c')
  c.strokeStyle = stemGrad
  c.lineWidth = 7
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(256, 502)
  c.quadraticCurveTo(260, 260, 256, 22)
  c.stroke()

  const pairs = 22
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1)
    const y = 472 - t * 432
    const env = Math.sin(Math.pow(t, 0.72) * Math.PI)
    const leafLen = 45 + env * 188
    const leafW = 9 + env * 12
    for (const side of [-1, 1]) {
      c.save()
      c.translate(256, y)
      const angle = side * (1.18 - t * 0.52) + (rng() - 0.5) * 0.08
      c.rotate(angle - Math.PI / 2)
      const g = c.createLinearGradient(0, 0, leafLen, 0)
      g.addColorStop(0, baseHex)
      g.addColorStop(1, tipHex)
      c.fillStyle = g
      c.beginPath()
      c.moveTo(0, -leafW * 0.35)
      c.quadraticCurveTo(leafLen * 0.45, -leafW, leafLen, 0)
      c.quadraticCurveTo(leafLen * 0.48, leafW * 0.45, 0, leafW * 0.35)
      c.closePath()
      c.fill()
      c.restore()
    }
  }

  const tex = new T.CanvasTexture(cv)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Paint a crisp 256x512 alpha-cutout hanging rainforest vine strand with lush trailing leaves. */
function makeVineTexture(seed = 99): T.CanvasTexture {
  const rng = seededRandom(seed)
  const cv = document.createElement('canvas')
  cv.width = 256
  cv.height = 512
  const c = cv.getContext('2d')!
  c.clearRect(0, 0, 256, 512)

  for (let s = 0; s < 2; s++) {
    c.strokeStyle = s === 0 ? '#244522' : '#31592b'
    c.lineWidth = s === 0 ? 5 : 3.5
    c.beginPath()
    for (let y = 0; y <= 512; y += 16) {
      const x = 128 + Math.sin(y * 0.022 + s * 2.1) * (14 + s * 8)
      if (y === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    c.stroke()
  }

  const greens = ['#1f4d25', '#2a622e', '#387836', '#4a8e3d', '#183d1e']
  for (let i = 0; i < 44; i++) {
    const y = 16 + (i / 43) * 476
    const side = i % 2 === 0 ? -1 : 1
    const x = 128 + Math.sin(y * 0.022) * 14 + side * (6 + rng() * 14)
    const len = 28 + rng() * 32
    const wid = len * 0.52
    c.save()
    c.translate(x, y)
    c.rotate(side * (0.45 + rng() * 0.55) + Math.PI * 0.5)
    c.fillStyle = greens[Math.floor(rng() * greens.length)]
    c.beginPath()
    c.moveTo(0, 0)
    c.quadraticCurveTo(len * 0.45, -wid, len, 0)
    c.quadraticCurveTo(len * 0.45, wid, 0, 0)
    c.fill()
    c.strokeStyle = 'rgba(200, 240, 170, 0.22)'
    c.lineWidth = 1.2
    c.beginPath()
    c.moveTo(2, 0)
    c.lineTo(len * 0.8, 0)
    c.stroke()
    c.restore()
  }

  const tex = new T.CanvasTexture(cv)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Build a curved 3D palm frond plane so tropical fronds arch naturally. */
function makeCurvedFrondGeometry(width: number, length: number, droop: number): T.PlaneGeometry {
  const geo = new T.PlaneGeometry(width, length, 2, 7)
  geo.translate(0, length * 0.5, 0)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const t = y / length
    pos.setZ(i, pos.getZ(i) + droop * t * t)
  }
  geo.computeVertexNormals()
  return geo
}

/** Build a gently curved, ringed palm trunk geometry grounded at y=0 and rising to y=1. */
function makeCurvedPalmTrunkGeometry(bendX = 0.22): T.CylinderGeometry {
  const geo = new T.CylinderGeometry(0.11, 0.24, 1.0, 8, 10)
  geo.translate(0, 0.5, 0)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const ring = 1.0 + 0.06 * Math.sin(y * Math.PI * 18.0)
    pos.setX(i, pos.getX(i) * ring + bendX * y * y)
    pos.setZ(i, pos.getZ(i) * ring)
  }
  geo.computeVertexNormals()
  return geo
}

/** Inject lightweight GPU vertex wind sway into any foliage material (zero CPU per-frame loop!). */
function addWindSway(mat: T.MeshStandardMaterial, windUniform: { value: number }, amp = 0.08) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wInst = modelMatrix * vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wInst = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #endif
        float wPh = wInst.x * 0.45 + wInst.z * 0.37;
        float wAmt = ${amp.toFixed(4)} * smoothstep(0.0, 1.0, uv.y);
        transformed.x += sin(uWindTime * 1.15 + wPh) * wAmt;
        transformed.z += cos(uWindTime * 0.88 + wPh * 1.3) * wAmt * 0.7;`,
      )
  }
}

/** Build an InstancedMesh from an array of 4x4 transform matrices (1 draw call!). */
function makeInstanced(
  geo: T.BufferGeometry,
  mat: T.Material,
  matrices: T.Matrix4[],
  colors?: T.Color[],
): T.InstancedMesh {
  const mesh = new T.InstancedMesh(geo, mat, Math.max(1, matrices.length))
  for (let i = 0; i < matrices.length; i++) {
    mesh.setMatrixAt(i, matrices[i])
    if (colors && colors[i]) mesh.setColorAt(i, colors[i])
  }
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.frustumCulled = false
  return mesh
}

/**
 * Converts a chamber's outer Basalt / Shadow-joint perimeter walls into single-sided
 * crystal-clear architectural dome glass with crisp single-layer mullions, while hiding
 * floating vents/trim strips on outer glass walls (R-010) and keeping all portalable
 * panels, floors, ceilings, and observation rooms 100% solid.
 */
function createPerimeterGlass(level: Chamber, shellRoot: T.Object3D, style: GlassStyle) {
  const [x0, y0, z0] = level.room.min
  const [x1, y1, z1] = level.room.max
  const northCut = style.northClearX ?? (x0 + (x1 - x0) * 0.55)
  const humidity = style.humidityBand ?? 0

  const outerBounds = {
    uRoomMin: { value: new T.Vector3(x0, y0, z0) },
    uRoomMax: { value: new T.Vector3(x1, y1, z1) },
  }

  // FrontSide eliminates double-layered mullions on 0.24 m thick wall slabs (R-011) and halves fill cost
  const glassMat = new T.MeshPhysicalMaterial({
    color: style.tintHex,
    roughness: 0.05,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    ior: 1.52,
    reflectivity: 0.94,
    transparent: true,
    opacity: style.baseAlpha,
    depthWrite: false,
    side: T.FrontSide,
  })
  glassMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, outerBounds)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlassW;\nvarying vec3 vGlassN;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vGlassW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vGlassN = normalize(mat3(modelMatrix) * objectNormal);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRoomMin;
        uniform vec3 uRoomMax;
        varying vec3 vGlassW;
        varying vec3 vGlassN;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
        bool isWall = abs(vGlassN.y) < 0.35 && vGlassW.y > uRoomMin.y + 0.18 && vGlassW.y < uRoomMax.y - 0.18;
        bool onSouth = vGlassW.z > uRoomMax.z - 0.35;
        bool onEast  = vGlassW.x > uRoomMax.x - 0.35;
        bool onWest  = vGlassW.x < uRoomMin.x + 0.35;
        bool onNorthBay = vGlassW.z < uRoomMin.z + 0.35 && vGlassW.x > ${northCut.toFixed(2)};
        bool outerGlass = isWall && (onSouth || onEast || onWest || onNorthBay);
        if (outerGlass) {
          vec3 gV = vViewPosition / max(length(vViewPosition), 1e-4);
          float om = clamp(1.0 - abs(dot(normal, gV)), 0.0, 1.0);
          float gFres = om * om * om;
          vec2 gTile = abs(fract(vec2(vGlassW.x + vGlassW.z, vGlassW.y) / ${style.mullionPitch.toFixed(2)}) - 0.5);
          float mullion = smoothstep(0.480, 0.494, max(gTile.x, gTile.y));
          float bevel = smoothstep(0.491, 0.498, max(gTile.x, gTile.y));
          float mistEdge = ${humidity.toFixed(3)} * smoothstep(uRoomMin.y + 2.8, uRoomMin.y + 0.2, vGlassW.y);
          vec3 glassCol = vec3(${style.glassRgb.join(', ')}) + vec3(${style.fresnelRgb.join(', ')}) * (gFres + mistEdge * 0.7);
          outgoingLight = mix(glassCol, vec3(${style.mullionRgb.join(', ')}), mullion * 0.94);
          outgoingLight += vec3(${style.bevelRgb.join(', ')}) * bevel * 0.42;
          diffuseColor.a = clamp(${style.baseAlpha.toFixed(3)} + 0.34 * gFres + mistEdge * 0.22 + 0.86 * mullion, 0.0, 0.96);
        } else {
          outgoingLight = vec3(0.06, 0.072, 0.08) + outgoingLight * 0.28;
          diffuseColor.a = 1.0;
        }
        #include <opaque_fragment>`,
      )
  }

  const backingCutMat = new T.MeshStandardMaterial({ color: 0x0b0f10, roughness: 0.72, metalness: 0.08 })
  backingCutMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, outerBounds)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBackW;\nvarying vec3 vBackN;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBackW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vBackN = normalize(mat3(modelMatrix) * objectNormal);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRoomMin;
        uniform vec3 uRoomMax;
        varying vec3 vBackW;
        varying vec3 vBackN;`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        bool isWall = abs(vBackN.y) < 0.35 && vBackW.y > uRoomMin.y + 0.18 && vBackW.y < uRoomMax.y - 0.18;
        bool onOuter = vBackW.z > uRoomMax.z - 0.35 || vBackW.x > uRoomMax.x - 0.35 || vBackW.x < uRoomMin.x + 0.35
                    || (vBackW.z < uRoomMin.z + 0.35 && vBackW.x > ${northCut.toFixed(2)});
        if (isWall && onOuter) discard;`,
      )
  }

  // Keep-out boxes around portalable panels and exit/entry doors so functional frames stay intact
  const keepOuts: T.Box3[] = []
  for (const p of level.panels) {
    const c = new T.Vector3(...p.origin)
    const r = Math.max(p.halfWidth, p.halfHeight) + 0.45
    keepOuts.push(new T.Box3(new T.Vector3(c.x - r, c.y - r, c.z - r), new T.Vector3(c.x + r, c.y + r, c.z + r)))
  }
  for (const d of level.doors ?? []) {
    const ec = new T.Vector3(...d.center)
    keepOuts.push(new T.Box3(ec.clone().addScalar(-2.2), ec.clone().addScalar(2.2)))
  }
  const inKeepOut = (pt: T.Vector3) => keepOuts.some((b) => b.containsPoint(pt))
  const onOuterGlassWall = (pt: T.Vector3) => {
    if (pt.y <= y0 + 0.2 || pt.y >= y1 - 0.2) return false
    return (
      pt.z > z1 - 0.35 ||
      pt.x > x1 - 0.35 ||
      pt.x < x0 + 0.35 ||
      (pt.z < z0 + 0.35 && pt.x > northCut)
    )
  }

  const swapped: { mesh: T.Mesh; original: T.Material; isBacking: boolean }[] = []
  const hiddenInstances: { mesh: T.InstancedMesh; index: number; orig: T.Matrix4 }[] = []
  const zeroMat = new T.Matrix4().makeScale(0, 0, 0)
  const tmpMat = new T.Matrix4()
  const tmpPos = new T.Vector3()
  const tmpWorld = new T.Matrix4()

  shellRoot.updateMatrixWorld(true)
  shellRoot.traverse((node) => {
    // Hide floating wall vents / perimeter hardware instances sitting on outer glass walls (R-010)
    if (node instanceof T.InstancedMesh) {
      for (let i = 0; i < node.count; i++) {
        node.getMatrixAt(i, tmpMat)
        tmpWorld.multiplyMatrices(node.matrixWorld, tmpMat)
        tmpPos.setFromMatrixPosition(tmpWorld)
        if (onOuterGlassWall(tmpPos) && !inKeepOut(tmpPos)) {
          hiddenInstances.push({ mesh: node, index: i, orig: tmpMat.clone() })
        }
      }
      return
    }
    if (!(node instanceof T.Mesh)) return
    const mat = node.material
    if (!(mat instanceof T.MeshStandardMaterial)) return
    const isBasalt = mat.name.startsWith('Basalt')
    const isBacking = mat.name.startsWith('Shadow')
    const isTrimOnWall =
      !isBasalt &&
      !isBacking &&
      !mat.name.startsWith('Porcelain') &&
      !mat.name.startsWith('Terrazzo') &&
      !mat.name.startsWith('Safety') &&
      !mat.transparent &&
      mat.emissiveIntensity === 0 &&
      (mat.name.includes('Trim') || mat.name.includes('Band') || mat.name.includes('Louver') || mat.name.includes('Vent'))
    if (!isBasalt && !isBacking && !isTrimOnWall) return
    node.userData.spaceGlass = true
    swapped.push({ mesh: node, original: mat, isBacking: isBacking || isTrimOnWall })
  })

  return {
    apply(playing: boolean) {
      for (const item of swapped) {
        item.mesh.material = playing ? (item.isBacking ? backingCutMat : glassMat) : item.original
      }
      const touched = new Set<T.InstancedMesh>()
      for (const h of hiddenInstances) {
        h.mesh.setMatrixAt(h.index, playing ? zeroMat : h.orig)
        touched.add(h.mesh)
      }
      for (const m of touched) m.instanceMatrix.needsUpdate = true
    },
    dispose() {
      for (const item of swapped) item.mesh.material = item.original
      for (const h of hiddenInstances) {
        h.mesh.setMatrixAt(h.index, h.orig)
        h.mesh.instanceMatrix.needsUpdate = true
      }
      glassMat.dispose()
      backingCutMat.dispose()
    },
  }
}

/** Paint a weathered limestone & creeping-ivy courtyard wall texture (for enclosed Ch 04 garden). */
function makeCourtyardWallTexture(seed = 408): T.CanvasTexture {
  const rng = seededRandom(seed)
  const cv = document.createElement('canvas')
  cv.width = cv.height = 512
  const c = cv.getContext('2d')!
  c.fillStyle = '#9e9585'
  c.fillRect(0, 0, 512, 512)

  // Ashlar limestone masonry blocks with warm variation
  const rows = 8
  const rowH = 512 / rows
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * 64
    for (let col = -1; col < 5; col++) {
      const x = col * 128 + offset
      const y = r * rowH
      const shade = Math.floor(142 + rng() * 30)
      c.fillStyle = `rgb(${shade + 10}, ${shade + 2}, ${shade - 12})`
      c.fillRect(x + 2, y + 2, 124, rowH - 4)
      // Subtle weathered mortar shadow
      c.strokeStyle = 'rgba(62, 56, 48, 0.42)'
      c.lineWidth = 3
      c.strokeRect(x + 1.5, y + 1.5, 125, rowH - 3)
    }
  }

  // Mossy damp weathering near base + trailing ivy leaves climbing the masonry
  const mossGrad = c.createLinearGradient(0, 512, 0, 260)
  mossGrad.addColorStop(0, 'rgba(42, 72, 34, 0.58)')
  mossGrad.addColorStop(1, 'rgba(42, 72, 34, 0.0)')
  c.fillStyle = mossGrad
  c.fillRect(0, 260, 512, 252)

  const ivyCols = ['#265024', '#33662c', '#457c35', '#1e421d']
  for (let s = 0; s < 7; s++) {
    let vx = 40 + s * 72 + (rng() - 0.5) * 28
    for (let y = 510; y > 60 + rng() * 140; y -= 14) {
      vx += (rng() - 0.5) * 16
      for (let l = 0; l < 3; l++) {
        c.fillStyle = ivyCols[Math.floor(rng() * ivyCols.length)]
        c.beginPath()
        c.ellipse(vx + (rng() - 0.5) * 24, y + (rng() - 0.5) * 12, 9 + rng() * 6, 5 + rng() * 4, rng() * Math.PI, 0, Math.PI * 2)
        c.fill()
      }
    }
  }

  const tex = new T.CanvasTexture(cv)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(4, 2)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Paint a towering mossy volcanic cliff / rainforest canyon wall texture (for enclosed Ch 07 jungle). */
function makeJungleCliffTexture(seed = 708): T.CanvasTexture {
  const rng = seededRandom(seed)
  const cv = document.createElement('canvas')
  cv.width = cv.height = 512
  const c = cv.getContext('2d')!
  c.fillStyle = '#243028'
  c.fillRect(0, 0, 512, 512)

  // Stratified dark basalt & mossy cliff ledges
  for (let i = 0; i < 160; i++) {
    const x = rng() * 512
    const y = rng() * 512
    const w = 36 + rng() * 110
    const h = 14 + rng() * 42
    const g = Math.floor(34 + rng() * 28)
    c.fillStyle = `rgba(${g - 4}, ${g + 6}, ${g}, 0.65)`
    c.fillRect(x - w * 0.5, y - h * 0.5, w, h)
  }

  // Thick emerald moss drapes & wet vertical rock streaks
  const mossCols = ['rgba(28, 76, 36, 0.52)', 'rgba(42, 98, 44, 0.45)', 'rgba(18, 52, 28, 0.55)']
  for (let i = 0; i < 120; i++) {
    const x = rng() * 512
    const y = rng() * 512
    c.fillStyle = mossCols[Math.floor(rng() * mossCols.length)]
    c.beginPath()
    c.ellipse(x, y, 24 + rng() * 48, 12 + rng() * 34, (rng() - 0.5) * 0.5, 0, Math.PI * 2)
    c.fill()
  }

  // Wet dark vertical seepage lines
  c.strokeStyle = 'rgba(10, 18, 14, 0.45)'
  for (let i = 0; i < 40; i++) {
    const x = rng() * 512
    c.lineWidth = 2 + rng() * 5
    c.beginPath()
    c.moveTo(x, 0)
    c.lineTo(x + (rng() - 0.5) * 18, 512)
    c.stroke()
  }

  const tex = new T.CanvasTexture(cv)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(5, 2.5)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

/** Build 4 exterior ground planes strictly OUTSIDE [x0,x1] x [z0,z1] so terrain never slices through interior water pits. */
function buildExteriorGround(
  level: Chamber,
  floorY: number,
  mat: T.Material,
  pad = 44,
): { group: T.Group; geometries: T.BufferGeometry[] } {
  const [x0, , z0] = level.room.min
  const [x1, , z1] = level.room.max
  const cx = (x0 + x1) * 0.5
  const cz = (z0 + z1) * 0.5
  const spanX = x1 - x0
  const spanZ = z1 - z0
  const group = new T.Group()
  const geometries: T.BufferGeometry[] = []
  const addStrip = (w: number, d: number, x: number, z: number) => {
    const geo = new T.PlaneGeometry(w, d)
    // Scale UVs in world meters so tiled turf/moss textures have uniform density across all 4 strips
    const uv = geo.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * (w / 64), uv.getY(i) * (d / 64))
    }
    geometries.push(geo)
    const mesh = new T.Mesh(geo, mat)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, floorY, z)
    group.add(mesh)
  }
  const fullW = spanX + pad * 2
  addStrip(fullW, pad, cx, z1 + pad * 0.5) // South
  addStrip(fullW, pad, cx, z0 - pad * 0.5) // North
  addStrip(pad, spanZ, x1 + pad * 0.5, cz) // East
  addStrip(pad, spanZ, x0 - pad * 0.5, cz) // West
  return { group, geometries }
}

/** Generate strictly-cleared exterior world positions outside the room's perimeter walls. */
function exteriorRingPositions(
  level: Chamber,
  count: number,
  minPad: number,
  maxPad: number,
  rng: () => number,
  excludeNorthWest = true,
): { x: number; z: number; nx: number; nz: number }[] {
  const [x0, , z0] = level.room.min
  const [x1, , z1] = level.room.max
  const spanX = x1 - x0
  const spanZ = z1 - z0
  const pts: { x: number; z: number; nx: number; nz: number }[] = []
  for (let i = 0; i < count; i++) {
    const side = i % 4
    const pad = minPad + rng() * (maxPad - minPad)
    let x = 0
    let z = 0
    let nx = 0
    let nz = 0
    if (side === 0) {
      x = x0 - 2 + rng() * (spanX + 4)
      z = z1 + pad
      nz = 1
    } else if (side === 1) {
      x = x1 + pad
      z = z0 - 2 + rng() * (spanZ + 4)
      nx = 1
    } else if (side === 2) {
      x = x0 - pad
      z = z0 - 2 + rng() * (spanZ + 4)
      nx = -1
    } else {
      const startX = excludeNorthWest ? x0 + spanX * 0.48 : x0 - 2
      x = startX + rng() * (x1 + 2 - startX)
      z = z0 - pad
      nz = -1
    }
    pts.push({ x, z, nx, nz })
  }
  return pts
}

/**
 * Chamber 04 (The Span) — High-Detail Sunlit Botanical Conservatory (GPU-Instanced).
 * Textured flagstone & turf grounds, terraced limestone walls, trimmed boxwood hedges,
 * sculpted boulders, garden pergola arches, exterior reflecting pool, swaying olive &
 * cherry-blossom trees, flowering beds, and drifting golden pollen (~14 draw calls total).
 */
export function buildGardenConservatory(scene: T.Scene, level: Chamber, shellRoot: T.Object3D): BiomeHandle {
  const [x0, y0, z0] = level.room.min
  const [x1, y1, z1] = level.room.max
  const cx = (x0 + x1) * 0.5
  const cy = (y0 + y1) * 0.5
  const cz = (z0 + z1) * 0.5
  const floorY = y0 - 0.55
  const rng = seededRandom(40421)

  const root = new T.Group()
  root.name = 'GardenConservatory'
  root.visible = false

  // 1. Golden-Hour Botanical Sky Dome
  const skyUniforms = { uTime: { value: 0 } }
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vDir;
      float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vnoise(vec2 p){
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1,0)), f.x), mix(hash21(i + vec2(0,1)), hash21(i + vec2(1,1)), f.x), f.y);
      }
      float fbm(vec2 p){ float v = 0.0, a = 0.52; for(int i = 0; i < 4; i++){ v += a * vnoise(p); p = p * 2.05 + vec2(4.7, 2.3); a *= 0.48; } return v; }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.3, 1.0);
        vec3 col = mix(vec3(0.98, 0.80, 0.56), vec3(0.54, 0.72, 0.85), smoothstep(0.0, 0.28, max(h, 0.0)));
        col = mix(col, vec3(0.22, 0.45, 0.72), smoothstep(0.22, 0.85, max(h, 0.0)));
        vec3 sunDir = normalize(vec3(0.56, 0.24, 0.79));
        float sunDot = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.88, 0.62) * (pow(sunDot, 110.0) * 1.5 + pow(sunDot, 9.0) * 0.30);
        if (d.y > 0.03) {
          vec2 cuv = d.xz / (d.y + 0.22) * 1.15 + vec2(uTime * 0.008, uTime * 0.004);
          float c1 = fbm(cuv), c2 = fbm(cuv * 2.1 + vec2(c1 * 0.7, -uTime * 0.005));
          float cloud = smoothstep(0.46, 0.76, c1 * 0.68 + c2 * 0.32) * smoothstep(0.03, 0.18, d.y);
          vec3 cloudLit = mix(vec3(0.98, 0.93, 0.85), vec3(1.0, 0.90, 0.72), pow(sunDot, 2.0));
          col = mix(col, mix(vec3(0.60, 0.67, 0.76), cloudLit, smoothstep(0.35, 0.75, c2)), cloud * 0.84);
        }
        float az = atan(d.z, d.x);
        float hillFar = 0.075 + 0.045 * sin(az * 2.3 + 0.8) + 0.022 * sin(az * 6.1 - 1.2);
        float hillNear = 0.032 + 0.028 * sin(az * 3.7 - 0.5) + 0.014 * cos(az * 9.4 + 0.4);
        if (d.y < hillFar) col = mix(col, mix(vec3(0.34, 0.46, 0.40), vec3(0.60, 0.60, 0.48), pow(sunDot, 2.0) * 0.55), smoothstep(hillFar, hillFar - 0.018, d.y));
        if (d.y < hillNear) col = mix(col, mix(vec3(0.16, 0.30, 0.18), vec3(0.30, 0.42, 0.24), smoothstep(-0.18, hillNear, d.y)), smoothstep(hillNear, hillNear - 0.014, d.y));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const skyDome = new T.Mesh(new T.SphereGeometry(52, 40, 28), skyMat)
  skyDome.position.set(cx, cy, cz)
  skyDome.frustumCulled = false
  skyDome.renderOrder = -10
  root.add(skyDome)

  // 2. Textured Lush Turf & Flagstone Pathway Ground + Exterior Reflecting Pond
  const turfTex = makeGroundTexture(
    '#3c5c2f',
    ['#2f4d26', '#4a6e38', '#597c3e', '#35532a', '#637a42'],
    ['#27421f', '#72944c', '#88a85e', '#d6e39b'],
    true,
    404,
  )
  const groundMat = new T.MeshStandardMaterial({ map: turfTex, roughness: 0.92, metalness: 0.0 })
  const ground = buildExteriorGround(level, floorY, groundMat, 16)
  root.add(ground.group)

  // Enclosed Botanical Courtyard Walls (13.5 m tall ivy-draped limestone + arched colonnade + skylight ribs)
  // Completely eliminates any bare/empty horizon while keeping warm golden sky overhead!
  const wallTex = makeCourtyardWallTexture(408)
  const wallMat = new T.MeshStandardMaterial({ map: wallTex, roughness: 0.88, metalness: 0.02 })
  const encPad = 12.5
  const encH = 14.5
  const encY = floorY + encH * 0.5
  const encW = x1 - x0 + encPad * 2
  const encD = z1 - z0 + encPad * 2
  const encGeos: T.BufferGeometry[] = []
  const addWall = (w: number, h: number, x: number, z: number, ry: number) => {
    const g = new T.PlaneGeometry(w, h)
    encGeos.push(g)
    const m = new T.Mesh(g, wallMat)
    m.position.set(x, encY, z)
    m.rotation.y = ry
    root.add(m)
  }
  addWall(encW, encH, cx, z1 + encPad, Math.PI) // South courtyard wall
  addWall(encW, encH, cx, z0 - encPad, 0)       // North courtyard wall
  addWall(encD, encH, x1 + encPad, cz, -Math.PI / 2) // East courtyard wall
  addWall(encD, encH, x0 - encPad, cz, Math.PI / 2)  // West courtyard wall

  // Sunlit exterior garden reflecting pond outside the south-east glass
  const pondMat = new T.MeshPhysicalMaterial({
    color: 0x3b7a78,
    roughness: 0.08,
    metalness: 0.05,
    clearcoat: 1.0,
    reflectivity: 0.9,
  })
  const pondGeo = new T.PlaneGeometry(11.0, 4.4)
  const pond = new T.Mesh(pondGeo, pondMat)
  pond.rotation.x = -Math.PI / 2
  pond.position.set(cx + 2.0, floorY + 0.06, z1 + 5.2)
  root.add(pond)

  // 3. Instanced Limestone Terraces, Planter Walls, Pergola Arches, Trimmed Hedges & Boulders
  const stoneMat = new T.MeshStandardMaterial({ color: 0xa69d8e, roughness: 0.84, metalness: 0.03 })
  const hedgeMat = new T.MeshStandardMaterial({ color: 0x2f5a2b, roughness: 0.88, metalness: 0.0 })
  const boulderMat = new T.MeshStandardMaterial({ color: 0x7c7970, roughness: 0.92, metalness: 0.02 })
  const boxGeo = new T.BoxGeometry(1, 1, 1)
  const rockGeo = new T.DodecahedronGeometry(1.0, 1)
  const dummy = new T.Object3D()

  const stoneMats: T.Matrix4[] = []
  const hedgeMats: T.Matrix4[] = []
  const rockMats: T.Matrix4[] = []
  const pushBox = (arr: T.Matrix4[], x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0) => {
    dummy.position.set(x, y, z)
    dummy.rotation.set(0, ry, 0)
    dummy.scale.set(sx, sy, sz)
    dummy.updateMatrix()
    arr.push(dummy.matrix.clone())
  }

  // Limestone planter curbs + pond rim + garden pergola colonnade outside south & east glass
  pushBox(stoneMats, cx, floorY + 0.34, z1 + 1.5, x1 - x0 + 6.0, 0.68, 1.5)
  pushBox(stoneMats, cx, floorY + 0.34, z0 - 1.5, x1 - x0 + 6.0, 0.68, 1.5)
  pushBox(stoneMats, x1 + 1.5, floorY + 0.34, cz, 1.5, 0.68, z1 - z0 + 6.0)
  pushBox(stoneMats, x0 - 1.5, floorY + 0.34, cz, 1.5, 0.68, z1 - z0 + 6.0)
  // Pond coping rim
  pushBox(stoneMats, cx + 2.0, floorY + 0.14, z1 + 2.9, 11.6, 0.28, 0.42)
  pushBox(stoneMats, cx + 2.0, floorY + 0.14, z1 + 7.5, 11.6, 0.28, 0.42)
  pushBox(stoneMats, cx - 3.6, floorY + 0.14, z1 + 5.2, 0.42, 0.28, 4.8)
  pushBox(stoneMats, cx + 7.6, floorY + 0.14, z1 + 5.2, 0.42, 0.28, 4.8)
  // Decorative stone pergola pillars & beams along the east garden walk
  for (let p = 0; p < 5; p++) {
    const pz = z0 + 1.0 + p * 2.6
    pushBox(stoneMats, x1 + 4.4, floorY + 1.75, pz, 0.34, 3.5, 0.34)
    pushBox(stoneMats, x1 + 7.4, floorY + 1.75, pz, 0.34, 3.5, 0.34)
    pushBox(stoneMats, x1 + 5.9, floorY + 3.55, pz, 3.6, 0.22, 0.26)
  }
  pushBox(stoneMats, x1 + 4.4, floorY + 3.72, cz, 0.24, 0.24, 11.5)
  pushBox(stoneMats, x1 + 7.4, floorY + 3.72, cz, 0.24, 0.24, 11.5)

  // Trimmed architectural boxwood hedges framing the exterior beds
  for (const hx of [x0 + 3, x0 + 9, x0 + 15, x0 + 20]) {
    pushBox(hedgeMats, hx, floorY + 0.92, z1 + 1.65, 3.6, 0.72, 0.85)
    if (hx > x0 + 11) pushBox(hedgeMats, hx, floorY + 0.92, z0 - 1.65, 3.6, 0.72, 0.85)
  }
  for (const hz of [z0 + 2.5, z0 + 6.5, z0 + 10.0]) {
    pushBox(hedgeMats, x1 + 1.65, floorY + 0.92, hz, 0.85, 0.72, 2.8)
    pushBox(hedgeMats, x0 - 1.65, floorY + 0.92, hz, 0.85, 0.72, 2.8)
  }

  // Limestone pilasters, cornice coping & warm courtyard garden lanterns along the enclosing walls
  const lanternMat = new T.MeshBasicMaterial({ color: new T.Color(2.4, 1.75, 0.85) })
  const lanternMats: T.Matrix4[] = []
  for (let px = x0 - encPad + 3.5; px <= x1 + encPad - 3.5; px += 5.2) {
    pushBox(stoneMats, px, encY, z1 + encPad - 0.35, 0.85, encH, 0.7)
    pushBox(stoneMats, px, encY, z0 - encPad + 0.35, 0.85, encH, 0.7)
    pushBox(lanternMats, px, floorY + 3.6, z1 + encPad - 0.82, 0.28, 0.48, 0.28)
    pushBox(lanternMats, px, floorY + 3.6, z0 - encPad + 0.82, 0.28, 0.48, 0.28)
  }
  for (let pz = z0 - encPad + 3.5; pz <= z1 + encPad - 3.5; pz += 5.2) {
    pushBox(stoneMats, x1 + encPad - 0.35, encY, pz, 0.7, encH, 0.85)
    pushBox(stoneMats, x0 - encPad + 0.35, encY, pz, 0.7, encH, 0.85)
    pushBox(lanternMats, x1 + encPad - 0.82, floorY + 3.6, pz, 0.28, 0.48, 0.28)
    pushBox(lanternMats, x0 - encPad + 0.82, floorY + 3.6, pz, 0.28, 0.48, 0.28)
  }
  // Upper stone cornice + conservatory skylight beams spanning overhead across the courtyard
  pushBox(stoneMats, cx, floorY + encH - 0.3, z1 + encPad - 0.4, encW, 0.65, 0.9)
  pushBox(stoneMats, cx, floorY + encH - 0.3, z0 - encPad + 0.4, encW, 0.65, 0.9)
  pushBox(stoneMats, x1 + encPad - 0.4, floorY + encH - 0.3, cz, 0.9, 0.65, encD)
  pushBox(stoneMats, x0 - encPad + 0.4, floorY + encH - 0.3, cz, 0.9, 0.65, encD)

  // Sculpted garden boulders nestled into the beds
  const rockPts = exteriorRingPositions(level, 28, 2.2, 10.5, rng, true)
  for (const pt of rockPts) {
    const r = 0.45 + rng() * 0.85
    dummy.position.set(pt.x, floorY + r * 0.32, pt.z)
    dummy.rotation.set(rng() * 2, rng() * 6, rng() * 2)
    dummy.scale.set(r * 1.3, r * 0.65, r * 1.1)
    dummy.updateMatrix()
    rockMats.push(dummy.matrix.clone())
  }

  root.add(makeInstanced(boxGeo, stoneMat, stoneMats))
  root.add(makeInstanced(boxGeo, lanternMat, lanternMats))
  root.add(makeInstanced(boxGeo, hedgeMat, hedgeMats))
  root.add(makeInstanced(rockGeo, boulderMat, rockMats))

  // 4. GPU-Instanced Branching Trees, Cherry Blossoms, Shrubs & Arching Ferns (only 4 draw calls!)
  const windUniform = { value: 0 }
  const oliveTex = makeLeafClusterTexture(['#2f5c2b', '#417335', '#588c42', '#6ea04f', '#244a22'], undefined, 41)
  const blossomTex = makeLeafClusterTexture(['#3c6b34', '#508241', '#679950'], ['#fff3e6', '#f7c5b6', '#f9dce6'], 42)
  const fernTex = makePalmFrondTexture('#2f642c', '#74a84a', 43)

  const oliveMat = new T.MeshStandardMaterial({ map: oliveTex, alphaTest: 0.42, roughness: 0.78, side: T.DoubleSide })
  const blossomMat = new T.MeshStandardMaterial({ map: blossomTex, alphaTest: 0.42, roughness: 0.76, side: T.DoubleSide })
  const fernMat = new T.MeshStandardMaterial({ map: fernTex, alphaTest: 0.42, roughness: 0.76, side: T.DoubleSide })
  addWindSway(oliveMat, windUniform, 0.09)
  addWindSway(blossomMat, windUniform, 0.09)
  addWindSway(fernMat, windUniform, 0.11)

  const barkMat = new T.MeshStandardMaterial({ color: 0x574333, roughness: 0.94, metalness: 0.0 })
  const trunkGeo = new T.CylinderGeometry(0.11, 0.24, 1.0, 8)
  const cardGeo = new T.PlaneGeometry(1.6, 1.6)
  const fernGeo = makeCurvedFrondGeometry(0.9, 1.9, 0.48)

  const trunkMats: T.Matrix4[] = []
  const oliveCards: T.Matrix4[] = []
  const blossomCards: T.Matrix4[] = []
  const fernMats: T.Matrix4[] = []

  // Keep all trees inside the enclosed courtyard (pad 4.6..10.4 m) for lush, intimate botanical density
  const treeCoords = exteriorRingPositions(level, 36, 4.6, 10.4, rng, true)
  for (let i = 0; i < treeCoords.length; i++) {
    const { x, z } = treeCoords[i]
    // Skip right on top of the garden pond
    if (z > z1 + 2.4 && z < z1 + 8.0 && x > cx - 4.2 && x < cx + 8.2) continue
    const h = 4.4 + rng() * 4.8
    const crownR = 2.0 + rng() * 1.15
    const tr = 0.7 + h * 0.06
    dummy.position.set(x, floorY + h * 0.5, z)
    dummy.rotation.set(0, rng() * 6, 0)
    dummy.scale.set(tr, h, tr)
    dummy.updateMatrix()
    trunkMats.push(dummy.matrix.clone())

    for (let b = 0; b < 4; b++) {
      const ang = (b / 4) * Math.PI * 2 + rng() * 0.6
      const bLen = crownR * (0.75 + rng() * 0.35)
      dummy.position.set(x + Math.cos(ang) * bLen * 0.32, floorY + h * 0.78 + bLen * 0.25, z + Math.sin(ang) * bLen * 0.32)
      dummy.rotation.set(Math.sin(ang) * 0.72, 0, -Math.cos(ang) * 0.72)
      dummy.scale.set(tr * 0.45, bLen, tr * 0.45)
      dummy.updateMatrix()
      trunkMats.push(dummy.matrix.clone())
    }

    const targetCards = i % 3 === 1 ? blossomCards : oliveCards
    for (let c = 0; c < 14; c++) {
      const layer = c / 14
      const ang = c * 2.39996 + rng() * 0.4
      const rad = crownR * (0.15 + 0.62 * Math.sqrt(layer))
      const cyOff = h * 0.76 + (0.55 - Math.abs(layer - 0.5)) * crownR * 1.15 + (rng() - 0.5) * 0.8
      const sc = crownR * (0.75 + rng() * 0.48)
      dummy.position.set(x + Math.cos(ang) * rad, floorY + cyOff, z + Math.sin(ang) * rad)
      dummy.rotation.order = 'YXZ'
      dummy.rotation.set((rng() - 0.5) * 0.75, ang + (rng() - 0.5) * 1.2, (rng() - 0.5) * 0.55)
      dummy.scale.set(sc, sc, sc)
      dummy.updateMatrix()
      targetCards.push(dummy.matrix.clone())
    }
  }

  // Lush foreground flowerbeds & fern rosettes strictly outside the glass
  const bedCoords = exteriorRingPositions(level, 58, 1.75, 5.2, rng, true)
  for (let i = 0; i < bedCoords.length; i++) {
    const { x, z } = bedCoords[i]
    if (z > z1 + 2.6 && z < z1 + 7.8 && x > cx - 4.0 && x < cx + 8.0) continue
    if (i % 3 === 0) {
      for (let f = 0; f < 6; f++) {
        dummy.position.set(x, floorY + 0.42, z)
        dummy.rotation.order = 'YXZ'
        dummy.rotation.set(0.55 + rng() * 0.38, (f / 6) * Math.PI * 2 + rng() * 0.3, 0)
        const sc = 0.6 + rng() * 0.45
        dummy.scale.set(sc, sc, sc)
        dummy.updateMatrix()
        fernMats.push(dummy.matrix.clone())
      }
    } else {
      const targetCards = i % 2 === 0 ? blossomCards : oliveCards
      for (let c = 0; c < 4; c++) {
        const sc = 0.75 + rng() * 0.55
        dummy.position.set(x, floorY + 0.45 + sc * 0.55, z)
        dummy.rotation.order = 'YXZ'
        dummy.rotation.set((rng() - 0.5) * 0.35, (c / 4) * Math.PI + rng() * 0.4, 0)
        dummy.scale.set(sc, sc, sc)
        dummy.updateMatrix()
        targetCards.push(dummy.matrix.clone())
      }
    }
  }

  root.add(makeInstanced(trunkGeo, barkMat, trunkMats))
  root.add(makeInstanced(cardGeo, oliveMat, oliveCards))
  root.add(makeInstanced(cardGeo, blossomMat, blossomCards))
  root.add(makeInstanced(fernGeo, fernMat, fernMats))

  // 5. Drifting Golden Pollen Motes
  const moteCount = 240
  const motePos = new Float32Array(moteCount * 3)
  const motePhase = new Float32Array(moteCount)
  const moteCoords = exteriorRingPositions(level, moteCount, 0.9, 12.5, rng, true)
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = moteCoords[i].x
    motePos[i * 3 + 1] = y0 + 0.5 + rng() * (y1 - y0 + 2.0)
    motePos[i * 3 + 2] = moteCoords[i].z
    motePhase[i] = rng() * Math.PI * 2
  }
  const moteGeo = new T.BufferGeometry()
  moteGeo.setAttribute('position', new T.BufferAttribute(motePos, 3))
  moteGeo.setAttribute('aPhase', new T.BufferAttribute(motePhase, 1))
  const moteUniforms = { uTime: { value: 0 } }
  const moteMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: moteUniforms,
    vertexShader: `attribute float aPhase; uniform float uTime; varying float vAlpha;
      void main() {
        vec3 p = position + vec3(sin(uTime*0.35+aPhase)*0.35, sin(uTime*0.25+aPhase*1.7)*0.28, cos(uTime*0.30+aPhase*1.3)*0.35);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(28.0 / max(-mv.z, 1.0), 1.5, 5.5);
        vAlpha = 0.45 + 0.45 * sin(uTime * 0.9 + aPhase * 2.1);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vAlpha; void main(){ vec2 d = gl_PointCoord - 0.5; gl_FragColor = vec4(1.0, 0.88, 0.58, exp(-dot(d,d)*18.0) * vAlpha * 0.65); }`,
  })
  root.add(new T.Points(moteGeo, moteMat))

  // 6. Warm Golden-Hour Sunlight
  const sunLight = new T.DirectionalLight(0xffe0ad, 2.3)
  sunLight.position.set(cx + 28, cy + 16, cz + 36)
  root.add(sunLight)
  root.add(new T.HemisphereLight(0xa0c8ec, 0x3b5430, 1.25))

  const glass = createPerimeterGlass(level, shellRoot, {
    tintHex: 0xfff0d6,
    glassRgb: [0.08, 0.075, 0.055],
    fresnelRgb: [0.55, 0.46, 0.32],
    mullionRgb: [0.075, 0.065, 0.055],
    bevelRgb: [0.36, 0.30, 0.22],
    mullionPitch: 3.0,
    baseAlpha: 0.055,
  })

  scene.add(root)
  return {
    setPlayMode(playing: boolean) {
      root.visible = playing
      glass.apply(playing)
    },
    update(t: number) {
      skyUniforms.uTime.value = t
      moteUniforms.uTime.value = t
      windUniform.value = t
    },
    dispose() {
      glass.dispose()
      scene.remove(root)
      skyMat.dispose()
      skyDome.geometry.dispose()
      turfTex.dispose()
      groundMat.dispose()
      ground.geometries.forEach((g) => g.dispose())
      wallTex.dispose()
      wallMat.dispose()
      lanternMat.dispose()
      encGeos.forEach((g) => g.dispose())
      pondMat.dispose()
      pondGeo.dispose()
      stoneMat.dispose()
      hedgeMat.dispose()
      boulderMat.dispose()
      boxGeo.dispose()
      rockGeo.dispose()
      barkMat.dispose()
      oliveTex.dispose()
      blossomTex.dispose()
      fernTex.dispose()
      oliveMat.dispose()
      blossomMat.dispose()
      fernMat.dispose()
      trunkGeo.dispose()
      cardGeo.dispose()
      fernGeo.dispose()
      moteGeo.dispose()
      moteMat.dispose()
    },
  }
}

/**
 * Chamber 07 (Velocity Inversion) — High-Detail Misty Jungle Canopy Dome (GPU-Instanced).
 * Raised mossy rainforest floor, cliff boulders, grounded curved-trunk tropical palms (zero
 * floating fronds!), dense fern undergrowth carpets, towering buttressed canopy trees,
 * lush hanging lianas, and soft canopy mist shafts (~12 draw calls total for 120+ FPS).
 */
export function buildJungleCanopy(scene: T.Scene, level: Chamber, shellRoot: T.Object3D): BiomeHandle {
  const [x0, y0, z0] = level.room.min
  const [x1, y1, z1] = level.room.max
  const cx = (x0 + x1) * 0.5
  const cy = (y0 + y1) * 0.5
  const cz = (z0 + z1) * 0.5
  // Keep exterior jungle terrain lush and visible right outside the main glass walls (R-016)
  const floorY = Math.max(y0 - 0.5, -1.15)
  const rng = seededRandom(70793)

  const root = new T.Group()
  root.name = 'JungleCanopy'
  root.visible = false

  // 1. Humid Tropical Rainforest Sky Dome
  const skyUniforms = { uTime: { value: 0 } }
  const skyMat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vDir;
      float hash21(vec2 p){ p = fract(p * vec2(127.1, 311.7)); p += dot(p, p + 34.5); return fract(p.x * p.y); }
      float vnoise(vec2 p){
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1,0)), f.x), mix(hash21(i + vec2(0,1)), hash21(i + vec2(1,1)), f.x), f.y);
      }
      float fbm(vec2 p){ float v = 0.0, a = 0.52; for(int i = 0; i < 4; i++){ v += a * vnoise(p); p = p * 2.08 + vec2(3.1, 6.4); a *= 0.48; } return v; }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.35, 1.0);
        vec3 col = mix(vec3(0.12, 0.28, 0.23), vec3(0.56, 0.78, 0.68), smoothstep(-0.18, 0.22, h));
        col = mix(col, vec3(0.26, 0.54, 0.52), smoothstep(0.22, 0.85, h));
        vec3 sunDir = normalize(vec3(-0.46, 0.44, 0.77));
        float sunDot = max(dot(d, sunDir), 0.0);
        col += vec3(0.96, 1.0, 0.76) * (pow(sunDot, 45.0) * 0.95 + pow(sunDot, 6.0) * 0.26);
        if (d.y > 0.0) {
          vec2 muv = d.xz / (d.y + 0.3) * 1.3 + vec2(uTime * 0.012, -uTime * 0.006);
          col = mix(col, vec3(0.84, 0.94, 0.86), smoothstep(0.45, 0.82, fbm(muv)) * 0.42 * smoothstep(0.0, 0.25, d.y));
        }
        float az = atan(d.z, d.x);
        float ridgeFar = 0.16 + 0.08 * sin(az * 2.1 + 1.1) + 0.04 * sin(az * 5.7 - 0.8);
        float ridgeMid = 0.08 + 0.055 * sin(az * 3.4 - 0.6) + 0.025 * cos(az * 11.0 + 0.5);
        float mistBand = exp(-pow((d.y - 0.05) * 9.0, 2.0)) * 0.48;
        if (d.y < ridgeFar) col = mix(col, vec3(0.16, 0.32, 0.27), smoothstep(ridgeFar, ridgeFar - 0.025, d.y));
        if (d.y < ridgeMid) col = mix(col, mix(vec3(0.06, 0.16, 0.11), vec3(0.12, 0.26, 0.18), smoothstep(-0.25, ridgeMid, d.y)), smoothstep(ridgeMid, ridgeMid - 0.02, d.y));
        float mistNoise = fbm(vec2(az * 3.5 + uTime * 0.018, d.y * 8.0));
        col = mix(col, vec3(0.68, 0.86, 0.74), mistBand * (0.45 + 0.55 * mistNoise));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const skyDome = new T.Mesh(new T.SphereGeometry(52, 40, 28), skyMat)
  skyDome.position.set(cx, cy, cz)
  skyDome.frustumCulled = false
  skyDome.renderOrder = -10
  root.add(skyDome)

  // 2. Textured Mossy Rainforest Floor
  const mossTex = makeGroundTexture(
    '#1b331d',
    ['#142817', '#254524', '#2f5429', '#1e2b1b', '#385e2e'],
    ['#122113', '#497338', '#5c8c42', '#2b3d22'],
    false,
    707,
  )
  const floorMat = new T.MeshStandardMaterial({ map: mossTex, roughness: 0.95, metalness: 0.0 })
  const jungleFloor = buildExteriorGround(level, floorY, floorMat, 18)
  root.add(jungleFloor.group)

  // Enclosed Rainforest Gorge / Biodome Cliff Walls (24 m tall mossy volcanic cliffs + dark steel biodome ribs)
  // Completely eliminates any exposed bare horizon while keeping humid sunlit canopy sky overhead!
  const cliffTex = makeJungleCliffTexture(708)
  const cliffMat = new T.MeshStandardMaterial({ map: cliffTex, roughness: 0.94, metalness: 0.02 })
  const ribMat = new T.MeshStandardMaterial({ color: 0x1e2824, roughness: 0.55, metalness: 0.55 })
  const encPad = 14.5
  const encH = 24.0
  const encY = floorY + encH * 0.5
  const encW = x1 - x0 + encPad * 2
  const encD = z1 - z0 + encPad * 2
  const encGeos: T.BufferGeometry[] = []
  const addCliff = (w: number, h: number, x: number, z: number, ry: number) => {
    const g = new T.PlaneGeometry(w, h)
    encGeos.push(g)
    const m = new T.Mesh(g, cliffMat)
    m.position.set(x, encY, z)
    m.rotation.y = ry
    root.add(m)
  }
  addCliff(encW, encH, cx, z1 + encPad, Math.PI)
  addCliff(encW, encH, cx, z0 - encPad, 0)
  addCliff(encD, encH, x1 + encPad, cz, -Math.PI / 2)
  addCliff(encD, encH, x0 - encPad, cz, Math.PI / 2)

  // Dark Aperture biodome structural ribs rising up the cliff faces
  const ribGeo = new T.BoxGeometry(1, 1, 1)
  const ribMats: T.Matrix4[] = []
  const ribDummy = new T.Object3D()
  const pushRib = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    ribDummy.position.set(x, y, z)
    ribDummy.scale.set(sx, sy, sz)
    ribDummy.updateMatrix()
    ribMats.push(ribDummy.matrix.clone())
  }
  for (let rx = x0 - encPad + 4; rx <= x1 + encPad - 4; rx += 7.5) {
    pushRib(rx, encY, z1 + encPad - 0.35, 0.55, encH, 0.7)
    pushRib(rx, encY, z0 - encPad + 0.35, 0.55, encH, 0.7)
  }
  for (let rz = z0 - encPad + 4; rz <= z1 + encPad - 4; rz += 7.5) {
    pushRib(x1 + encPad - 0.35, encY, rz, 0.7, encH, 0.55)
    pushRib(x0 - encPad + 0.35, encY, rz, 0.7, encH, 0.55)
  }
  root.add(makeInstanced(ribGeo, ribMat, ribMats))

  // 3. GPU-Instanced Rainforest Trees, Grounded Curved Palms, Undergrowth Ferns, Mossy Cliffs & Vines
  const windUniform = { value: 0 }
  const canopyTex = makeLeafClusterTexture(['#173f20', '#215728', '#2d6e30', '#3f8438', '#123219'], undefined, 71)
  const palmTex = makePalmFrondTexture('#1b4f24', '#55963f', 72)
  const vineTex = makeVineTexture(73)

  const canopyMat = new T.MeshStandardMaterial({ map: canopyTex, alphaTest: 0.42, roughness: 0.78, side: T.DoubleSide })
  const palmMat = new T.MeshStandardMaterial({ map: palmTex, alphaTest: 0.42, roughness: 0.74, side: T.DoubleSide })
  const vineMat = new T.MeshStandardMaterial({ map: vineTex, alphaTest: 0.42, roughness: 0.80, side: T.DoubleSide })
  addWindSway(canopyMat, windUniform, 0.11)
  addWindSway(palmMat, windUniform, 0.14)
  addWindSway(vineMat, windUniform, 0.12)

  const barkMat = new T.MeshStandardMaterial({ color: 0x3c2e22, roughness: 0.95, metalness: 0.0 })
  const palmBarkMat = new T.MeshStandardMaterial({ color: 0x5c4a38, roughness: 0.92, metalness: 0.0 })
  const mossyRockMat = new T.MeshStandardMaterial({ color: 0x384d37, roughness: 0.94, metalness: 0.02 })

  const trunkGeo = new T.CylinderGeometry(0.18, 0.46, 1.0, 8)
  const palmTrunkGeo = makeCurvedPalmTrunkGeometry(0.24)
  const cardGeo = new T.PlaneGeometry(2.3, 2.3)
  const frondGeo = makeCurvedFrondGeometry(1.55, 3.6, 1.1)
  const vineGeo = new T.PlaneGeometry(1.35, 1.0)
  vineGeo.translate(0, -0.5, 0)
  const rockGeo = new T.DodecahedronGeometry(1.0, 1)

  const dummy = new T.Object3D()
  const trunkMats: T.Matrix4[] = []
  const palmTrunkMats: T.Matrix4[] = []
  const canopyCards: T.Matrix4[] = []
  const palmFrondMats: T.Matrix4[] = []
  const vineMats: T.Matrix4[] = []
  const rockMats: T.Matrix4[] = []

  // Towering buttressed rainforest canopy trees inside the enclosed gorge (pad 6.8..12.2 m)
  const treeCoords = exteriorRingPositions(level, 38, 6.8, 12.2, rng, true)
  for (let i = 0; i < treeCoords.length; i++) {
    const { x, z } = treeCoords[i]
    const h = 14.5 + rng() * 10.5
    const crownR = 2.9 + rng() * 1.4
    const tr = 0.8 + rng() * 0.55
    dummy.position.set(x, floorY + h * 0.5, z)
    dummy.rotation.set(0, rng() * 6, 0)
    dummy.scale.set(tr, h, tr)
    dummy.updateMatrix()
    trunkMats.push(dummy.matrix.clone())

    for (let b = 0; b < 4; b++) {
      const ang = (b / 4) * Math.PI * 2 + rng() * 0.5
      const bLen = crownR * 0.95
      dummy.position.set(x + Math.cos(ang) * bLen * 0.32, floorY + h * 0.8 + bLen * 0.25, z + Math.sin(ang) * bLen * 0.32)
      dummy.rotation.set(Math.sin(ang) * 0.72, 0, -Math.cos(ang) * 0.72)
      dummy.scale.set(tr * 0.45, bLen, tr * 0.45)
      dummy.updateMatrix()
      trunkMats.push(dummy.matrix.clone())
    }

    for (let c = 0; c < 15; c++) {
      const layer = c / 15
      const ang = c * 2.39996 + rng() * 0.4
      const rad = crownR * (0.15 + 0.65 * Math.sqrt(layer))
      const cyOff = h * 0.78 + (0.55 - Math.abs(layer - 0.5)) * crownR * 1.15 + (rng() - 0.5) * 0.9
      const sc = crownR * (0.78 + rng() * 0.48)
      dummy.position.set(x + Math.cos(ang) * rad, floorY + cyOff, z + Math.sin(ang) * rad)
      dummy.rotation.order = 'YXZ'
      dummy.rotation.set((rng() - 0.5) * 0.75, ang + (rng() - 0.5) * 1.2, (rng() - 0.5) * 0.55)
      dummy.scale.set(sc, sc, sc)
      dummy.updateMatrix()
      canopyCards.push(dummy.matrix.clone())
    }
  }

  // Grounded curved-trunk tropical palms (ZERO floating fronds! R-016)
  const palmCoords = exteriorRingPositions(level, 32, 3.8, 11.5, rng, true)
  for (let i = 0; i < palmCoords.length; i++) {
    const { x, z } = palmCoords[i]
    const h = 4.2 + rng() * 7.8
    const yaw = rng() * Math.PI * 2
    const tr = 0.85 + rng() * 0.4
    dummy.position.set(x, floorY - 0.35, z)
    dummy.rotation.set(0, yaw, 0)
    dummy.scale.set(tr, h, tr)
    dummy.updateMatrix()
    palmTrunkMats.push(dummy.matrix.clone())

    // Exact crown tip of curved trunk (bendX = 0.24 rotated by yaw)
    const tipOffset = 0.24 * tr
    const tipX = x + Math.cos(yaw) * tipOffset
    const tipZ = z - Math.sin(yaw) * tipOffset
    const tipY = floorY - 0.35 + h
    const frondCount = 7
    for (let f = 0; f < frondCount; f++) {
      dummy.position.set(tipX, tipY, tipZ)
      dummy.rotation.order = 'YXZ'
      dummy.rotation.set(0.55 + rng() * 0.42, (f / frondCount) * Math.PI * 2 + rng() * 0.28, 0)
      const sc = 0.72 + rng() * 0.48
      dummy.scale.set(sc, sc, sc)
      dummy.updateMatrix()
      palmFrondMats.push(dummy.matrix.clone())
    }
  }

  // Dense lush ground fern & broadleaf undergrowth carpets right outside the glass (pad 1.6..8.5 m)
  const fernCoords = exteriorRingPositions(level, 64, 1.8, 8.5, rng, true)
  for (let i = 0; i < fernCoords.length; i++) {
    const { x, z } = fernCoords[i]
    for (let f = 0; f < 5; f++) {
      dummy.position.set(x, floorY + 0.05, z)
      dummy.rotation.order = 'YXZ'
      dummy.rotation.set(0.62 + rng() * 0.38, (f / 5) * Math.PI * 2 + rng() * 0.35, 0)
      const sc = 0.48 + rng() * 0.42
      dummy.scale.set(sc, sc, sc)
      dummy.updateMatrix()
      palmFrondMats.push(dummy.matrix.clone())
    }
  }

  // Mossy cliff boulders & rainforest rock outcrops lining the gorge perimeter
  const rockCoords = exteriorRingPositions(level, 48, 2.2, 13.0, rng, true)
  for (const pt of rockCoords) {
    const r = 0.9 + rng() * 1.9
    dummy.position.set(pt.x, floorY + r * 0.35, pt.z)
    dummy.rotation.set(rng() * 2, rng() * 6, rng() * 2)
    dummy.scale.set(r * 1.35, r * 0.78, r * 1.15)
    dummy.updateMatrix()
    rockMats.push(dummy.matrix.clone())
  }

  // Lush leafy hanging lianas draped outside the glass mullions
  const vineCoords = exteriorRingPositions(level, 34, 1.35, 3.0, rng, true)
  for (let i = 0; i < vineCoords.length; i++) {
    const { x, z, nx, nz } = vineCoords[i]
    const len = 5.5 + rng() * 9.5
    const baseYaw = Math.atan2(nx, nz) + (rng() - 0.5) * 0.5
    dummy.position.set(x, y1 - 0.1, z)
    dummy.rotation.set(0, baseYaw, 0)
    dummy.scale.set(1, len, 1)
    dummy.updateMatrix()
    vineMats.push(dummy.matrix.clone())

    dummy.rotation.set(0, baseYaw + Math.PI * 0.42, 0)
    dummy.scale.set(0.85, len * 0.92, 1)
    dummy.updateMatrix()
    vineMats.push(dummy.matrix.clone())
  }

  root.add(makeInstanced(trunkGeo, barkMat, trunkMats))
  root.add(makeInstanced(palmTrunkGeo, palmBarkMat, palmTrunkMats))
  root.add(makeInstanced(cardGeo, canopyMat, canopyCards))
  root.add(makeInstanced(frondGeo, palmMat, palmFrondMats))
  root.add(makeInstanced(vineGeo, vineMat, vineMats))
  root.add(makeInstanced(rockGeo, mossyRockMat, rockMats))

  // 4. Floating Humid Mist & Emerald-Gold Canopy Firefly Motes
  const moteCount = 260
  const motePos = new Float32Array(moteCount * 3)
  const motePhase = new Float32Array(moteCount)
  const moteCoords = exteriorRingPositions(level, moteCount, 1.1, 13.5, rng, true)
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = moteCoords[i].x
    motePos[i * 3 + 1] = floorY + 1.0 + rng() * (y1 - floorY)
    motePos[i * 3 + 2] = moteCoords[i].z
    motePhase[i] = rng() * Math.PI * 2
  }
  const moteGeo = new T.BufferGeometry()
  moteGeo.setAttribute('position', new T.BufferAttribute(motePos, 3))
  moteGeo.setAttribute('aPhase', new T.BufferAttribute(motePhase, 1))
  const moteUniforms = { uTime: { value: 0 } }
  const moteMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: moteUniforms,
    vertexShader: `attribute float aPhase; uniform float uTime; varying float vAlpha;
      void main() {
        vec3 p = position + vec3(sin(uTime*0.42+aPhase)*0.45, cos(uTime*0.31+aPhase*1.5)*0.35, cos(uTime*0.38+aPhase*1.2)*0.45);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(32.0 / max(-mv.z, 1.0), 1.8, 6.0);
        vAlpha = 0.35 + 0.55 * sin(uTime * 1.3 + aPhase * 2.4);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vAlpha; void main(){ vec2 d = gl_PointCoord - 0.5; gl_FragColor = vec4(0.74, 1.0, 0.62, exp(-dot(d,d)*16.0) * vAlpha * 0.62); }`,
  })
  root.add(new T.Points(moteGeo, moteMat))

  // 5. Tropical Canopy Sunlight & Humid Emerald Fill
  const sunLight = new T.DirectionalLight(0xe4f7be, 2.2)
  sunLight.position.set(cx - 24, cy + 28, cz + 32)
  root.add(sunLight)
  root.add(new T.HemisphereLight(0x88c8b0, 0x18301c, 1.35))

  const glass = createPerimeterGlass(level, shellRoot, {
    tintHex: 0xb8e6d2,
    glassRgb: [0.04, 0.085, 0.072],
    fresnelRgb: [0.26, 0.48, 0.40],
    mullionRgb: [0.045, 0.062, 0.052],
    bevelRgb: [0.22, 0.34, 0.28],
    mullionPitch: 3.4,
    baseAlpha: 0.065,
    humidityBand: 0.28,
  })

  scene.add(root)
  return {
    setPlayMode(playing: boolean) {
      root.visible = playing
      glass.apply(playing)
    },
    update(t: number) {
      skyUniforms.uTime.value = t
      moteUniforms.uTime.value = t
      windUniform.value = t
    },
    dispose() {
      glass.dispose()
      scene.remove(root)
      skyMat.dispose()
      skyDome.geometry.dispose()
      mossTex.dispose()
      floorMat.dispose()
      jungleFloor.geometries.forEach((g) => g.dispose())
      cliffTex.dispose()
      cliffMat.dispose()
      ribMat.dispose()
      ribGeo.dispose()
      encGeos.forEach((g) => g.dispose())
      barkMat.dispose()
      palmBarkMat.dispose()
      mossyRockMat.dispose()
      canopyTex.dispose()
      palmTex.dispose()
      vineTex.dispose()
      canopyMat.dispose()
      palmMat.dispose()
      vineMat.dispose()
      trunkGeo.dispose()
      palmTrunkGeo.dispose()
      cardGeo.dispose()
      frondGeo.dispose()
      vineGeo.dispose()
      rockGeo.dispose()
      moteGeo.dispose()
      moteMat.dispose()
    },
  }
}

/** Dispatches exterior panoramic glass biomes for featured chambers. */
export function buildChamberBiome(scene: T.Scene, level: Chamber, shellRoot: T.Object3D): BiomeHandle | null {
  if (level.id === 'chamber08') return buildSpaceObservatory(scene, level, shellRoot)
  if (level.id === 'chamber04') return buildGardenConservatory(scene, level, shellRoot)
  if (level.id === 'chamber07') return buildJungleCanopy(scene, level, shellRoot)
  return null
}
